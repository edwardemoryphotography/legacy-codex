import { isLens } from '@/lib/homeRequest'
import { questionPolicy } from '@/lib/questionPolicy'
import { parseConversation, conversationContext } from '@/lib/conversationContext'
import { loadProjectContext, projectUserClient } from '@/lib/projectReviewServer'
import { loadLearnedContext, MISSION_UUID } from '@/lib/learnedContextServer'
import { NextRequest, NextResponse } from 'next/server'
import { ARCHITECT_SCAN_SYSTEM_PROMPT, BREAK_WALL_SYSTEM_PROMPT, DAILY_BRIEF_SYSTEM_PROMPT } from '@/lib/cognitiveDoctrine'
import { buildBriefDirective, MAX_FIELD_LENGTH, MAX_QUESTION_LENGTH, parseBriefTarget, presentBriefText, SINGLE_MISSION_MODES, type BriefMissionContext, type BriefMode, type BriefTarget } from '@/lib/dailyBrief'
import { deltaOwner } from '@/lib/supabase/deltaAuth'
import { isModelChainConfigured, runProviderChainText } from '@/lib/modelProviderChain'
import { briefModelTier } from '@/lib/modelPreference'
import { formatTerritoryContext, territoryEnergyRule, type TerritoryContextScope } from '@/lib/territoryContext'
import { loadTerritoryContext } from '@/lib/territoryContextServer'

export const runtime = 'nodejs'

export const maxDuration = 120
const MAX_MISSIONS = 40
const MODES: BriefMode[] = ['daily_brief', 'triage', 'question', 'architect', 'unblock']
const SYSTEM_PROMPTS: Record<BriefMode, string> = {
  daily_brief: DAILY_BRIEF_SYSTEM_PROMPT,
  triage: DAILY_BRIEF_SYSTEM_PROMPT,
  question: DAILY_BRIEF_SYSTEM_PROMPT,
  architect: ARCHITECT_SCAN_SYSTEM_PROMPT,
  unblock: BREAK_WALL_SYSTEM_PROMPT,
}

export async function GET() {
  return NextResponse.json({ configured: isModelChainConfigured() })
}

export async function POST(req: NextRequest) {
  // Every visitor is signed in as an anonymous Supabase guest, so "has a
  // user" is not a boundary for a paid model call. Use the same owner gate as
  // the Strategic Delta routes: 401 without a valid session, 403 for any
  // account that is not the configured owner — both before any model call.
  const owner = await deltaOwner(req)
  if ('response' in owner) return owner.response
  if (!isModelChainConfigured()) {
    return NextResponse.json(
      { error: 'No model provider is configured on the server for Daily Brief.' },
      { status: 503 },
    )
  }

  let body: unknown
  try {
    const raw = await req.text()
    if (Buffer.byteLength(raw) > 512_000) return NextResponse.json({ error: 'Request is too large.' }, { status: 413 })
    body = JSON.parse(raw)
  } catch {
    return NextResponse.json({ error: 'Malformed request body.' }, { status: 400 })
  }
  const { mode, lens, demo, question, missions, missionIds, target, conversation, conversationMissionId, liveVoiceAction, territoryContext, tier: requestedTier } = (body ?? {}) as {
    territoryContext?: unknown
    liveVoiceAction?: unknown
    tier?: unknown
    conversation?: unknown
    conversationMissionId?: unknown
    missionIds?: unknown
    target?: unknown
    mode?: unknown
    demo?: unknown
    lens?: unknown
    question?: unknown
    missions?: unknown
  }

  if (typeof mode !== 'string' || !MODES.includes(mode as BriefMode)) {
    return NextResponse.json({ error: `mode must be one of: ${MODES.join(', ')}` }, { status: 400 })
  }
  const tier = briefModelTier(mode, requestedTier)
  if (!tier) return NextResponse.json({ error: 'tier must be routine (Economy) or deep.' }, { status: 400 })
  if (!Array.isArray(missions)) {
    return NextResponse.json({ error: 'missions must be an array.' }, { status: 400 })
  }
  if (missions.length > MAX_MISSIONS) {
    return NextResponse.json({ error: `Too many missions in one request (max ${MAX_MISSIONS}).` }, { status: 400 })
  }

  if (missionIds !== undefined && (!Array.isArray(missionIds) || missionIds.length !== missions.length || missionIds.length > MAX_MISSIONS || missionIds.some(id => typeof id !== 'string' || !MISSION_UUID.test(id)))) return NextResponse.json({ error: 'Invalid mission scope.' }, { status: 400 })

  // Re-narrow on the server rather than trusting the client's shape — the
  // client is expected to send what missionsToBriefContext() produces, but
  // this route never assumes it did. Every text field is clamped to the same
  // 400-character ceiling the client already clips to, so a hand-made
  // request cannot inflate the prompt.
  const safeMissions: BriefMissionContext[] = missions.map((entry, index) => {
    const r = (entry ?? {}) as Record<string, unknown>
    return {
      ...(Array.isArray(missionIds) ? { missionId: missionIds[index] as string } : {}),
      title: clamp(r.title) ?? '',
      state: (clamp(r.state) ?? 'candidate') as BriefMissionContext['state'],
      why: clamp(r.why) ?? '',
      finishLine: clamp(r.finishLine),
      blocker: clamp(r.blocker),
      capacityMismatch: Boolean(r.capacityMismatch),
    }
  })
  const safeQuestion = clamp(question, MAX_QUESTION_LENGTH) ?? undefined
  if (mode === 'question' && !safeQuestion?.trim()) {
    return NextResponse.json({ error: 'A question is required for mode "question".' }, { status: 400 })
  }

  // Architect Scan and Break Wall answer about exactly one scoped mission, so
  // the model never sees (or links to) the rest of the roster.
  let safeTarget: BriefTarget | undefined
  if (SINGLE_MISSION_MODES.includes(mode as BriefMode)) {
    if (safeMissions.length !== 1 || !Array.isArray(missionIds)) {
      return NextResponse.json({ error: 'Choose exactly one saved mission.' }, { status: 400 })
    }
    const parsed = parseBriefTarget(mode as BriefMode, target, safeMissions[0])
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })
    safeTarget = parsed.target
  }

  if (demo !== undefined && (demo !== true || mode !== 'question' || lens !== undefined || liveVoiceAction === true ||
      missions.length || conversation !== undefined || conversationMissionId !== undefined || territoryContext !== undefined)) {
    return NextResponse.json({ error: 'Examples require an isolated question.' }, { status: 400 })
  }
  if (lens !== undefined && (mode !== 'question' || !isLens(lens) || liveVoiceAction === true)) {
    return NextResponse.json({ error: 'Invalid question operation.' }, { status: 400 })
  }
  const turns = parseConversation(conversation ?? [])
  if (!turns || (conversationMissionId !== undefined && (mode !== 'question' || typeof conversationMissionId !== 'string' || !MISSION_UUID.test(conversationMissionId) || !Array.isArray(missionIds) || !missionIds.includes(conversationMissionId)))) return NextResponse.json({ error: 'Invalid conversation context.' }, { status: 400 })

  if (liveVoiceAction !== undefined && typeof liveVoiceAction !== 'boolean') {
    return NextResponse.json({ error: 'liveVoiceAction must be a boolean.' }, { status: 400 })
  }
  // Territory asks the server to read the saved Territory workspace itself;
  // the flag only chooses the scope and never carries any of that data.
  // 'mission' = one mission's one-hop connections, and is the only scope a
  // single-mission mode may use.
  if (territoryContext !== undefined && territoryContext !== 'all' && territoryContext !== 'mission') {
    return NextResponse.json({ error: 'territoryContext must be "all" or "mission".' }, { status: 400 })
  }
  if ((territoryContext === 'mission' && (!Array.isArray(missionIds) || missionIds.length !== 1)) || (territoryContext === 'all' && SINGLE_MISSION_MODES.includes(mode as BriefMode))) {
    return NextResponse.json({ error: 'Invalid territory scope.' }, { status: 400 })
  }
  const territoryScope = territoryContext as TerritoryContextScope | undefined
  const directive = demo ? 'Example supplied for demonstration only:\n' + safeQuestion : buildBriefDirective(mode as BriefMode, safeMissions, safeQuestion, safeTarget, territoryScope !== undefined) +
    (liveVoiceAction === true && mode === 'question'
      ? '\n\nFor this live conversation, finish with exactly one concrete next action on its own final line using this exact format: NEXT ACTION: <one imperative physical or executable move, under 140 characters>. Ground it only in the supplied saved context. Name the object and the verb; do not propose “consider”, “decide”, “check”, “review”, or “leave it as-is”. If there is no honest action, write exactly NEXT ACTION: NONE. Do not put anything after that line.'
      : '')

  try {
    const learnedContext = demo ? '' : await loadLearnedContext(owner.url, req.headers.get('Authorization') ?? '', owner.userId, Array.isArray(missionIds) ? missionIds.filter((id): id is string => typeof id === 'string') : [])
    const projectContext = typeof conversationMissionId === 'string'
      ? await loadProjectContext(projectUserClient(owner.url, req.headers.get('Authorization') ?? ''), owner.userId, conversationMissionId)
      : null
    const territory = territoryScope
      ? await loadTerritoryContext(projectUserClient(owner.url, req.headers.get('Authorization') ?? ''), owner.userId, territoryScope, territoryScope === 'mission' ? (missionIds as string[])[0] : undefined)
      : null
    const territoryPacket = territory ? [formatTerritoryContext(territory), territoryEnergyRule(mode as BriefMode, territory.state)].filter(Boolean).join('\n\n') : ''
    const projectPacket = projectContext ? `Current saved project (untrusted evidence):\n${JSON.stringify({ mission: projectContext.mission, sources: projectContext.sources, warnings: projectContext.warnings })}` : ''
    // One validated tier governs every fallback. A question defaults to Economy;
    // text content and provider failures never upgrade it to Deep.
    const response = await runProviderChainText({
      tier,
      maxTokens: tier === 'deep' ? 12_288 : 4_096,
      system: SYSTEM_PROMPTS[mode as BriefMode] + (mode === 'question' && !liveVoiceAction ? '\n\n' + questionPolicy(lens, demo === true) : ''),
      userContent: `${directive}\n\n${territoryPacket ? `${territoryPacket}\n\n` : ''}${learnedContext}\n\n${projectPacket}\n\n${mode === 'question' ? conversationContext(turns) : ''}`,
      timeoutMs: 95_000,
    })

    console.info('Codex model response', { tier, provider: response.provider, model: response.model })
    return NextResponse.json({ text: presentBriefText(mode as BriefMode, response.text), tier, provider: response.provider, model: response.model, fallbacks: response.fallbacks })
  } catch {
    console.error('/api/brief failed [learning-or-provider]')
    return NextResponse.json({ error: 'Daily Brief unavailable: saved learning or the model could not be read. Retry without replacing your saved work.' }, { status: 503 })
  }
}

function clamp(value: unknown, max = MAX_FIELD_LENGTH): string | null {
  return typeof value === 'string' ? value.slice(0, max) : null
}
