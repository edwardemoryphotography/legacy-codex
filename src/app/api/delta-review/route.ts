import { historicalReview } from '@/lib/reviewHistory'
import { NextRequest, NextResponse } from 'next/server'
import { PROJECT_REVIEW_OUTPUT, PROJECT_REVIEW_RULES } from '@/lib/projectReviewPrompt'
import { deltaReviewer } from '@/lib/supabase/deltaAuth'
import { parseAssistanceNote } from '@/lib/missionAssistance'
import { loadProjectContext, projectUserClient } from '@/lib/projectReviewServer'
import { ENGINEERING_EVIDENCE_SOURCE_ID, engineeringFreshnessWarning } from '@/lib/engineeringEvidence'
import { parseProjectReview, parseProjectReviewResult, type EconomyTrace, type ProjectReview, type ReviewProposal } from '@/lib/projectReview'
import { createHash, randomUUID } from 'node:crypto'
import { compactEvidenceSources, evidenceControl, inspectReviewPacket, NAMED_PR_SOURCE } from '@/lib/reviewPacket'
import { unsupportedReviewAssertions, unsupportedReviewFindings } from '@/lib/claimIntegrity'
import { measureTransfer } from '@/lib/structuralTransfer'
import { isConcreteMove } from '@/lib/strategicDelta'
import { cachedProjectReview, projectIsReviewable } from '@/lib/projectReviewStore'
import { failedAttempts, isModelChainConfigured, modelFor, providerFailureReason, runProviderChainReviewStep, type ModelProviderId, type ReviewAttempt } from '@/lib/modelProviderChain'

export const runtime = 'nodejs'
export const maxDuration = 120

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

// Rehydration reads the existing proposal only; opening/reloading the page
// never purchases another model call.
export async function GET(req: NextRequest) {
  const owner = await deltaReviewer(req)
  if ('response' in owner) return owner.response
  if (req.nextUrl.searchParams.get('capabilities') === '1') return NextResponse.json({ configured: isModelChainConfigured(), tester: owner.tester }, { headers: { 'Cache-Control': 'no-store' } })
  const tier: 'routine' | 'deep' = req.nextUrl.searchParams.get('tier') === 'deep' ? 'deep' : 'routine'
  const missionId = req.nextUrl.searchParams.get('missionId')
  if (!missionId || !UUID.test(missionId)) return NextResponse.json({ error: 'A saved mission is required.' }, { status: 400 })
  try {
    const client = projectUserClient(owner.url, req.headers.get('Authorization') ?? '')
    const context = await loadProjectContext(client, owner.userId, missionId)
    const history = await client.from('mission_events').select('detail').eq('user_id', owner.userId).eq('mission_id', missionId).eq('type', 'delta_reviewed').order('created_at', { ascending: false }).limit(1)
    if (history.error) throw new Error('Could not read review history.')
    const previousReview = history.data?.[0] ? historicalReview(history.data[0].detail, missionId) : null
    const packet = tier === 'routine' ? compactEvidenceSources(context.sources).sources : context.sources
    const evidence = inspectReviewPacket(context, packet)
    const canCompare = !owner.tester && tier === 'routine' && projectIsReviewable(context) && Boolean(evidenceControl(evidence, packet))
    return NextResponse.json({ previousReview, evidence, canCompare, contextKey: context.contextKey, review: projectIsReviewable(context) ? await cachedProjectReview(client, owner.userId, context, tier) : null, lessons: context.lessons }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Could not restore the project review. Your saved work is unchanged.' }, { status: 503 })
  }
}

export async function POST(req: NextRequest) {
  const owner = await deltaReviewer(req)
  if ('response' in owner) return owner.response
  if (!isModelChainConfigured()) return NextResponse.json({ error: 'Project review is unavailable: model access is not configured.' }, { status: 503 })
  const declaredLength = Number(req.headers.get('content-length') ?? '0')
  if (Number.isFinite(declaredLength) && declaredLength > 32_768) return NextResponse.json({ error: 'Request is too large.' }, { status: 413 })
  const text = await req.text()
  if (Buffer.byteLength(text) > 32_768) return NextResponse.json({ error: 'Request is too large.' }, { status: 413 })
  let body: { missionId?: unknown; finishLine?: unknown; contextNote?: unknown; requestId?: unknown; previousReviewKey?: unknown; tier?: unknown; compareEvidenceKey?: unknown }
  try { body = JSON.parse(text) } catch { return NextResponse.json({ error: 'Invalid review request.' }, { status: 400 }) }
  if (!body || typeof body.missionId !== 'string' || !UUID.test(body.missionId) || typeof body.finishLine !== 'string' || !body.finishLine.trim() || body.finishLine.length > 2_000) {
    return NextResponse.json({ error: 'A saved mission and finish line are required.' }, { status: 400 })
  }
  let stage = 'context'
  const note = parseAssistanceNote(body)
  if (note === null) return NextResponse.json({ error: 'Add an answer under 6,000 characters and try again.' }, { status: 400 })
  if (body.previousReviewKey !== undefined && (typeof body.previousReviewKey !== 'string' || !/^[a-f0-9]{64}$/.test(body.previousReviewKey))) return NextResponse.json({ error: 'The previous draft reference is invalid.' }, { status: 400 })
  // Economy is the default. Deep is an explicit investigation choice and gets
  // a longer, tier-appropriate budget; both keep the same validation gates.
  const tier: 'routine' | 'deep' = body.tier === 'deep' ? 'deep' : 'routine'
  const paired = body.compareEvidenceKey !== undefined
  if (paired && (owner.tester || tier !== 'routine' || note || typeof body.compareEvidenceKey !== 'string')) {
    return NextResponse.json({ error: 'A lesson comparison requires an owner Economy review of saved context.' }, { status: 400 })
  }
  // The client abort stops this screen; the platform may still let server work
  // finish. Persistence is skipped only when a disconnect is actually observable
  // before the write; this is best-effort, not a guarantee, and the provider call
  // is never described as cancelled.
  const cancelled = () => req.signal.aborted
  const cancelledResponse = () => {
    console.info('/api/delta-review cancelled', { stage, tier })
    return new NextResponse(null, { status: 499 })
  }
  // Saved reviews alone are survivorship-biased, and platform logs expire within
  // the hour. Best-effort: a failed write never changes the response.
  type Answered = { provider: ModelProviderId; model: string } | null
  let recordFailure: (reason: string, answered: Answered, tried?: ReviewAttempt[]) => Promise<void> = async () => {}
  try {
    const client = projectUserClient(owner.url, req.headers.get('Authorization') ?? '')
    let context = await loadProjectContext(client, owner.userId, body.missionId)
    if (cancelled()) return cancelledResponse()
    if (context.mission.finish_line !== body.finishLine) return NextResponse.json({ error: 'The finish line changed. Refresh your project before reviewing.' }, { status: 409 })
    if (!projectIsReviewable(context)) {
      return NextResponse.json({ operation: null, review: null, lessons: context.lessons })
    }
    if (note) {
      // The ownership read above precedes the write. Retries reuse the same
      // request ID, so a failed provider call cannot duplicate the answer.
      const key = `assistance:${owner.userId}:${body.missionId}:${note.requestId}`
      const existing = await client.from('mission_events').select('detail').eq('user_id', owner.userId).eq('mission_id', body.missionId).eq('idempotency_key', key).maybeSingle()
      if (existing.error) throw existing.error
      if (existing.data && existing.data.detail !== note.note) return NextResponse.json({ error: 'This answer changed. Submit it as a new request.' }, { status: 409 })
      if (!existing.data) {
        const previous = body.previousReviewKey ? await cachedProjectReview(client, owner.userId, context, tier) : null
        if (body.previousReviewKey && previous?.contextKey !== body.previousReviewKey) return NextResponse.json({ error: 'The draft context changed or expired. Refresh before revising it; keep your answer to paste back in.' }, { status: 409 })
        const rows = [{ user_id: owner.userId, mission_id: body.missionId, type: 'delta_context_added', detail: note.note, idempotency_key: key }]
        const previousText = previous?.workDraft || previous?.clarification
        if (previousText) rows.push({ user_id: owner.userId, mission_id: body.missionId, type: 'delta_draft_context', detail: previousText, idempotency_key: `${key}:draft` })
        const savedNote = await client.from('mission_events').insert(rows)
        if (savedNote.error && savedNote.error.code !== '23505') return NextResponse.json({ error: 'Your answer could not be saved. Keep it here and retry.' }, { status: 503 })
      }
      context = await loadProjectContext(client, owner.userId, body.missionId)
    }
    if (paired && body.compareEvidenceKey !== context.contextKey) {
      return NextResponse.json({ error: 'The evidence changed. Check the current packet again.' }, { status: 409 })
    }
    const cached = await cachedProjectReview(client, owner.userId, context, tier)
    if (cached && (!paired || cached.evidenceReceipt?.comparison)) {
      return NextResponse.json({ operation: cached.operation, review: cached, lessons: context.lessons })
    }
    if (owner.tester) {
      const reserved = await client.rpc('reserve_mission_review')
      if (reserved.error) return NextResponse.json({ error: 'Could not reserve an AI request. Your context is saved.' }, { status: 503 })
      if (reserved.data !== true) return NextResponse.json({ error: 'Please wait a minute before trying again. If your tester allowance is used up, contact the workspace owner to renew it. Your context is saved.' }, { status: 429 })
    }
    // Economy makes ONE compact structured pass; Deep keeps the independent
    // draft -> critique sequence. Both use the same sources, validation gates
    // and persistence. The packet is bounded in Economy, not the integrity.
    const compact = tier === 'routine'
    const packing = compact ? compactEvidenceSources(context.sources) : { sources: context.sources, droppedLessons: 0 }
    const packetSources = packing.sources
    const evidenceReceipt = inspectReviewPacket(context, packetSources)
    if (evidenceReceipt.blocked) {
      return NextResponse.json({ error: evidenceReceipt.blocked, evidence: evidenceReceipt }, { status: 409 })
    }
    const control = paired ? evidenceControl(evidenceReceipt, packetSources) : null
    if (paired && !control) {
      return NextResponse.json({ error: 'No confirmed rule recovered a missing PR in this review. Check the evidence first.' }, { status: 409 })
    }
    const baseWarnings = context.engineeringFreshness ? [...context.warnings, engineeringFreshnessWarning(context.engineeringFreshness)] : context.warnings
    const reviewWarnings = compact
      ? [...baseWarnings, 'Economy: bounded evidence packet and one structured pass; no independent critique was run. Switch to Deep for a two-pass review.',
        ...(context.sources.some(source => source.id === ENGINEERING_EVIDENCE_SOURCE_ID) && !packetSources.some(source => source.id === ENGINEERING_EVIDENCE_SOURCE_ID)
          ? ['GitHub engineering evidence was omitted from this Economy packet; do not infer engineering progress from its absence.'] : []),
        ...(packing.droppedLessons ? [`${packing.droppedLessons} confirmed lesson(s) were omitted rather than truncated so their conditions stayed intact.`] : [])]
      : baseWarnings
    const makePacket = (sources = packetSources) => JSON.stringify({ mission: { id: context.mission.id, title: context.mission.title.slice(0, 160),
      finishLine: body.finishLine, state: context.mission.state }, sources, warnings: reviewWarnings })
    const packet = makePacket()
    const kinds = packetSources.reduce<Record<string, number>>((count, source) => ({ ...count, [source.kind]: (count[source.kind] ?? 0) + 1 }), {})
    // Counts and presence only: no source text or private IDs reach the logs.
    console.info('/api/delta-review packet', { tier, stage: 'assembly', packetChars: packet.length, sources: packetSources.length, fullSources: context.sources.length,
      kinds, engineering: packetSources.some(source => source.id === ENGINEERING_EVIDENCE_SOURCE_ID), droppedLessons: packing.droppedLessons })
    const withheld = context.sources.filter(source => source.kind !== 'lesson' && source.id !== NAMED_PR_SOURCE)
    const comparingLessons = withheld.length !== context.sources.length
    let baseline: ReviewProposal | null = null
    let parsed: ReviewProposal | null = null
    let winningProvider: ModelProviderId | undefined
    let draftParticipant: { provider: ModelProviderId; model: string } | null = null
    let critiqueParticipant: { provider: ModelProviderId; model: string } | null = null
    let attempts: ReviewAttempt[] = []
    // A fixed code for why the final proposal was refused; never model text.
    let rejection: string | null = null
    const reviewStartedAt = Date.now()
    const missionId = body.missionId
    // `attempts` holds only providers that failed. A refused answer names its own
    // provider in `answeredBy`; null means that no provider answered.
    recordFailure = async (reason, answered, tried = []) => {
      try {
        const saved = await client.from('mission_events').insert({ user_id: owner.userId, mission_id: missionId, type: 'delta_review_failed',
          detail: JSON.stringify({ tier, stage, reason, answeredBy: answered, attempts: [...attempts, ...tried], elapsedMs: Date.now() - reviewStartedAt, contextKey: context.contextKey, selectionPolicy: 'static_measured_v1' }) })
        if (saved.error) console.warn('/api/delta-review could not record a failed review', { stage, reason })
      } catch { console.warn('/api/delta-review could not record a failed review', { stage, reason }) }
    }
    const reviewDeadlineAt = Date.now() + (tier === 'deep' ? 100_000 : 45_000)
    const draftDeadlineAt = Date.now() + (tier === 'deep' ? 55_000 : 40_000)
    if (compact) {
      stage = 'review'
      const runId = randomUUID()
      const run = async (input: string, arm: EconomyTrace['arm']) => {
        const trace: EconomyTrace = { runId, arm, build: process.env.VERCEL_GIT_COMMIT_SHA || null,
          packetHash: createHash('sha256').update(input).digest('hex'), packetChars: input.length, attempts: [] }
        // Only the owner ledger gets the packet fingerprint. Preserve dispatch
        // and terminal timing in sanitized logs even when no review can be saved.
        if (arm === 'control') evidenceReceipt.control = trace
        else evidenceReceipt.economy = trace
        const start = Date.now()
        const response = await runProviderChainReviewStep({
          observeAttempt(measurement) {
            if (measurement.result !== 'dispatch') trace.attempts.push(measurement)
            console.info('/api/delta-review timing', { runId, arm, build: trace.build, packetChars: input.length, ...measurement })
          },
          maxTokens: 2_600,
          system: `${PROJECT_REVIEW_RULES}\nThis request is a single pass. No draft and no critique have run. Compare and submit the reviewed decision directly; do not describe or claim a critique.`,
          requireToolOutput: true,
          tool: PROJECT_REVIEW_OUTPUT,
          deadlineAt: reviewDeadlineAt,
          tier,
          userContent: `Compare feasible moves and propose one reviewed decision from this context. Submit it through submit_project_review. Cite only supplied source IDs, state unknowns, and keep the operation concrete.\n${input}`,
        })
        return { response, trace, elapsed: Date.now() - start }
      }
      const controlPacket = control ? makePacket(control.sources) : null
      const [treatment, comparison] = await Promise.all([
        run(packet, controlPacket ? 'with-rule' : 'ordinary'), controlPacket ? run(controlPacket, 'control') : null,
      ])
      const single = treatment.response
      if (comparison && control && controlPacket) {
        const other = comparison.response
        const proposal = other.toolInput && (other.stopReason === 'tool_use' || other.stopReason === 'structured_text')
          ? parseProjectReview(JSON.stringify(other.toolInput), control.sources, body.missionId) : null
        if (!proposal || unsupportedReviewAssertions(proposal).length ||
            (proposal.operation && !isConcreteMove(proposal.operation, { title: context.mission.title, finishLine: context.mission.finish_line }))) {
          await recordFailure('control_invalid', { provider: other.provider, model: other.model ?? modelFor(other.provider, tier) },
            [...(single.attempts ?? []), ...(other.attempts ?? [])])
          return NextResponse.json({ error: 'The control review failed validation. This comparison is inconclusive.' }, { status: 502 })
        }
        comparison.trace.validatedAt = new Date().toISOString()
        evidenceReceipt.comparison = {
          baseline: proposal,
          withheld: control.withheld, baselineHash: comparison.trace.packetHash, reviewHash: treatment.trace.packetHash,
          baselineModel: other.model ?? modelFor(other.provider, tier), baselineProvider: other.provider,
          baselineMs: comparison.elapsed, reviewMs: treatment.elapsed,
          matched: Boolean(other.model && other.model === single.model && other.provider === single.provider &&
            !other.attempts?.length && !single.attempts?.length),
          contextAdded: Boolean(context.interventionEvidence?.eventCount || context.interventionEvidence?.objectiveUpdated),
        }
      }
      winningProvider = single.provider
      const result = (single.stopReason === 'tool_use' || single.stopReason === 'structured_text') && single.toolInput
        ? parseProjectReviewResult(JSON.stringify(single.toolInput), packetSources, body.missionId) : null
      parsed = result?.proposal ?? null
      rejection = result ? result.reason ?? null : single.validation ?? 'no_structured_output'
      draftParticipant = { provider: single.provider, model: single.model ?? modelFor(single.provider, tier) }
      attempts = single.attempts ?? []
      console.info('/api/delta-review economy pass', { tier, stage: 'review', provider: single.provider, model: draftParticipant.model, stopReason: single.stopReason, completion: single.completion ?? null, elapsedMs: Date.now() - reviewStartedAt, accepted: Boolean(parsed), rejection })
    } else {
      stage = 'draft'
      const draft = await runProviderChainReviewStep({
        maxTokens: comparingLessons ? 4_200 : 1_600,
        system: PROJECT_REVIEW_RULES,
        requireToolOutput: comparingLessons,
        tool: PROJECT_REVIEW_OUTPUT,
        deadlineAt: draftDeadlineAt,
        tier,
        userContent: `Compare feasible moves and propose one choice from this context.${comparingLessons ? ' Submit the provisional choice through submit_project_review.' : ''}\n${makePacket(comparingLessons ? withheld : context.sources)}`,
      })
      draftParticipant = draft.provider && draft.model ? { provider: draft.provider, model: draft.model } : null
      attempts = draft.attempts ?? []
      if (comparingLessons) {
        baseline = (draft.stopReason === 'tool_use' || draft.stopReason === 'structured_text') && draft.toolInput ? parseProjectReview(JSON.stringify(draft.toolInput), withheld, body.missionId) : null
        // Model-asserted verification cannot qualify as a lesson-withheld baseline.
        if (baseline && unsupportedReviewAssertions(baseline).length) baseline = null
        // A malformed baseline cannot become a measured comparison. Still allow
        // the normal final critique to help the person, with unavailable metrics.
      } else if (draft.stopReason !== 'end_turn') {
        await recordFailure('draft_incomplete', draftParticipant)
        return NextResponse.json({ error: 'The review draft did not complete. No recommendation was accepted.' }, { status: 502 })
      }
      const draftText = comparingLessons ? JSON.stringify(baseline) : draft.text
      stage = 'critique'
      const final = await runProviderChainReviewStep({
        maxTokens: 4_200,
        system: PROJECT_REVIEW_RULES,
        requireToolOutput: true,
        tool: PROJECT_REVIEW_OUTPUT,
        deadlineAt: reviewDeadlineAt,
        tier,
        userContent: `Critique the draft independently against the original context. Does the chosen move beat the alternatives on impact, urgency, dependencies, reported capacity and uncertainty? Is resuming a saved action better? Does the finish condition describe an observable result? Does a missing fact change the winner? Find unsupported facts, stale evidence, duplicates and paraphrases of corrected approaches. Revise once; submit through submit_project_review. A self-check is still a model proposal, not verification.\nOriginal context:\n${packet}\nDraft (untrusted proposal):\n${draftText.slice(0, 10_000)}`,
      })
      winningProvider = final.provider
      const result = (final.stopReason === 'tool_use' || final.stopReason === 'structured_text') && final.toolInput
        ? parseProjectReviewResult(JSON.stringify(final.toolInput), packetSources, body.missionId) : null
      parsed = result?.proposal ?? null
      rejection = result ? result.reason ?? null : final.validation ?? 'no_structured_output'
      critiqueParticipant = { provider: final.provider, model: final.model ?? modelFor(final.provider, tier) }
      attempts = [...attempts, ...(final.attempts ?? [])]
    }
    stage = 'validation'
    if (!parsed || (parsed.operation && !isConcreteMove(parsed.operation, { title: context.mission.title, finishLine: context.mission.finish_line }))) {
      const reason = parsed ? 'not_concrete' : rejection ?? 'not_parsed'
      console.warn('/api/delta-review rejected proposal', { tier, stage, provider: winningProvider ?? null, reason })
      await recordFailure(reason, critiqueParticipant ?? draftParticipant)
      return NextResponse.json({ error: `The review did not return a grounded choice with a finish condition (${reason}). No recommendation was accepted.`, stage, reason }, { status: 502 })
    }
    const unsupportedClaims = unsupportedReviewFindings(parsed)
    if (unsupportedClaims.length) {
      // Field names and fixed rule codes only; no private model output is
      // emitted. Fail closed; do not cache or present unverified completion
      // claims as a reviewed result.
      const fields = unsupportedClaims.map(finding => finding.field)
      const rules = [...new Set(unsupportedClaims.map(finding => finding.rule))]
      console.warn('/api/delta-review blocked unsupported outcome claims', { tier, provider: winningProvider ?? null, fields, rules })
      await recordFailure('unsupported_outcome_claim', critiqueParticipant ?? draftParticipant)
      return NextResponse.json({ error: `This review claimed a verified or completed result without independent evidence (${rules.join(', ')}). No recommendation was accepted.`, stage, reason: 'unsupported_outcome_claim', fields, rules }, { status: 502 })
    }
    // Do not apply a proposal if notes, corrections, commitments or sources
    // changed while the two model calls were running.
    if (cancelled()) return cancelledResponse()
    stage = 'context-recheck'
    const current = await loadProjectContext(client, owner.userId, body.missionId)
    if (current.contextKey !== context.contextKey) return NextResponse.json({ error: 'Your project changed during review. Review the updated context.' }, { status: 409 })
    const reviewedAt = new Date().toISOString()
    if (evidenceReceipt.economy) evidenceReceipt.economy.validatedAt = new Date().toISOString()
    const transferObservation = measureTransfer({ baseline, after: parsed, sources: packetSources, lessons: context.lessons, missionId: body.missionId, requestContextAdded: Boolean(note), reviewedAt, interventionEvidence: context.interventionEvidence })
    const winner = winningProvider ?? draftParticipant?.provider ?? 'anthropic'
    const winnerModel = (compact ? draftParticipant?.model : critiqueParticipant?.model) ?? modelFor(winner, tier)
    const review: ProjectReview = { ...parsed, evidenceReceipt, transferObservation, missionId: body.missionId, finishLine: body.finishLine, sources: packetSources, warnings: reviewWarnings, contextKey: context.contextKey, reviewedAt, cached: false,
      tier, critique: compact ? 'single_pass' : 'independent', elapsedMs: Date.now() - reviewStartedAt,
      provider: winner, model: winnerModel,
      execution: {
        tier, selectionPolicy: 'static_measured_v1', provider: winner, model: winnerModel,
        fallbacks: attempts.map(attempt => ({ provider: attempt.provider, model: attempt.model, reason: attempt.reason, ...(attempt.skipped ? { skipped: true } : {}) })),
        draft: draftParticipant, critique: critiqueParticipant,
        elapsedMs: Date.now() - reviewStartedAt, elapsedBasis: 'after_context_assembly_to_review_built',
      } }
    // A cached proposal is not an action or evidence. It lives in the existing
    // transitional Delta ledger and is invalidated by context/correction changes.
    if (cancelled()) return cancelledResponse()
    stage = 'persistence'
    const saved = await client.from('mission_events').insert({ user_id: owner.userId, mission_id: body.missionId, type: 'delta_reviewed', detail: JSON.stringify(review), idempotency_key: `review:${paired ? 'evidence-pair' : tier}:${context.contextKey}:${Math.floor(Date.parse(review.reviewedAt) / 3_600_000)}` })
    if (saved.error?.code === '23505') {
      const winner = await cachedProjectReview(client, owner.userId, context, tier)
      if (winner && (!paired || winner.evidenceReceipt?.comparison)) return NextResponse.json({ operation: winner.operation, review: winner, lessons: context.lessons })
    }
    if (saved.error) return NextResponse.json({ error: 'The review could not be saved. Your commitments are unchanged.' }, { status: 503 })
    return NextResponse.json({ operation: review.operation, review, lessons: context.lessons })
  } catch (error) {
    console.error('/api/delta-review failed', {
      stage, ...providerFailureReason(error),
      ...(error instanceof Error && error.name !== 'Error' ? { errorName: error.name } : {}),
    })
    if (stage === 'draft' || stage === 'critique' || stage === 'review') await recordFailure(providerFailureReason(error).reason, null, failedAttempts(error))
    const message = stage === 'draft' || stage === 'critique' || stage === 'review'
      ? 'The model service could not complete the review. Your context is saved; no action or lesson was created.'
      : stage === 'persistence' ? 'The model answered, but its review could not be saved. No action or lesson was created.'
        : 'Project context could not be reconstructed. Your saved work is unchanged.'
    return NextResponse.json({ error: message, stage }, { status: 503 })
  }
}
