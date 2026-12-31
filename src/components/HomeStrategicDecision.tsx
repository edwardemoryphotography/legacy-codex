'use client'

import { useAppData } from './AppDataContext'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import type { Mission } from '@/types'
import type { MissionTerritory } from '@/hooks/useMissionTerritory'
import { rowToCorrection, rowToEvidence, rowToSuppliedStep } from './tabs/MissionTab'
import { supabase } from '@/lib/supabase/client'
import { latestAcceptance } from '@/lib/nextActionLedger'
import { homeDecision } from '@/lib/homeDecision'
import { priorCompletionNotice, priorCompletions, suppliedStepConsumed, type CompletedAction } from '@/lib/suppliedStepConsumption'
import { activeLessonCount, type HomeContinueView } from '@/lib/homeContinue'
import { deriveNextAction, stableHash, type SavedActionSnapshot } from '@/lib/nextAction'
import ReviewEvidence from './ReviewEvidence'
import type { EvidenceReceipt, ProjectReview } from '@/lib/projectReview'
import { humanizeSourceText, reviewProvenanceSummary, sourceKindLabel } from '@/lib/readableProvenance'
import { reviewCandidate, selectReviewedDelta } from '@/lib/reviewedDelta'
import HomeContinue, { type StrategicDeltaDiscoveries, type StrategicDeltaResumption } from './HomeContinue'
import styles from './HomeContinue.module.css'
import { stripMarkdownInline } from './SafeMarkdown'

const NO_COMPLETED: CompletedAction[] = []

export interface HomeRouteMove {
  task: string
  mission: Mission
  status: string
  why: string
  finishWhen: string | null
}

interface Props {
  renderDecision?: (view: HomeContinueView, details: ReactNode, move?: HomeRouteMove) => ReactNode
  renderHandoff?: (move: HomeRouteMove) => ReactNode
  territory: MissionTerritory
  mission: Mission
  view: HomeContinueView
  saved: SavedActionSnapshot | null
  allowReview: boolean
  tier?: 'routine' | 'deep'
  onOpen: (focusSaved: boolean) => void
  onReviewActivity: (active: boolean) => void
  onChange: () => void
}

export default function HomeStrategicDecision({ renderDecision, renderHandoff, territory, mission, view, saved, allowReview, tier = 'routine', onOpen, onChange, onReviewActivity }: Props) {
  const appData = useAppData()
  const { accountId, missions, evidence, links, events, completed = NO_COMPLETED } = territory
  const [review, setReview] = useState<ProjectReview | null>(null)
  const [phase, setPhase] = useState<'idle' | 'restoring' | 'reviewing' | 'saving'>('idle')
  const [comparingEvidence, setComparingEvidence] = useState(false)
  const [inspection, setInspection] = useState<{
    receipt: EvidenceReceipt; key: string; mission: string; account: string; tier: string; canCompare: boolean
  } | null>(null)
  const [notice, setNotice] = useState('')
  // Which operation failed, so Try again repeats that one and never a different, paid one.
  const [failed, setFailed] = useState<'compare' | 'step' | 'correction' | null>(null)
  const [correctionTarget, setCorrectionTarget] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const pending = useRef(false)
  const request = useRef<AbortController | null>(null)
  const activeReviewAbort = useRef<AbortController | null>(null)
  const restoring = useRef(false)
  const finishLine = mission.finishLine
  const missionId = mission.id
  const reviewDate = events.find(event => event.mission_id === missionId && event.type === 'delta_reviewed')?.created_at
  const eligible = allowReview && Boolean(finishLine) && !mission.blocker && !mission.capacityMismatch &&
    !evidence.some(row => row.mission_id === missionId && row.status === 'conflict')

  // The ledger event is only a hint to check the cache. Only the server's
  // current, context-keyed review may be rendered. GET never runs a model.
  useEffect(() => {
    const controller = new AbortController()
    request.current = controller
    async function restore() {
      setPhase('restoring')
      try {
        const { data: { session } } = await supabase.auth.getSession()
        if (!session || session.user.id !== accountId) throw new Error()
        const res = await fetch(`/api/delta-review?missionId=${encodeURIComponent(missionId)}&tier=${tier}`, {
          headers: { Authorization: 'Bearer ' + session.access_token }, cache: 'no-store', signal: controller.signal,
        })
        if (!res.ok) throw new Error()
        const result = await res.json()
        if (!controller.signal.aborted) setReview(result.review ?? null)
      } catch {
        if (!controller.signal.aborted) {
          setNotice('The previous comparison could not be checked.')
          setFailed(null)
        }
      } finally {
        if (!controller.signal.aborted) {
          restoring.current = false
          setPhase('idle')
        }
      }
    }
    restoring.current = Boolean(eligible && reviewDate && Date.parse(reviewDate) >= Date.now() - 3_600_000)
    if (restoring.current) void restore()
    else queueMicrotask(() => { if (!controller.signal.aborted && !pending.current) setPhase('idle') })
    return () => {
      controller.abort()
      activeReviewAbort.current?.abort()
    }
  }, [accountId, missionId, eligible, reviewDate, tier])

  useEffect(() => {
    if (phase !== 'reviewing') return
    onReviewActivity(true)
    return () => onReviewActivity(false)
  }, [phase, onReviewActivity])

  useEffect(() => {
    if (!review) return
    const timeout = setTimeout(() => setReview(null), Math.max(0, Date.parse(review.reviewedAt) + 3_600_000 - Date.now()))
    return () => clearTimeout(timeout)
  }, [review])

  const decision = useMemo(() => {
    const history = [...links].reverse()
    const corrections = history.filter(row => row.type === 'delta_corrected').map(rowToCorrection).filter(value => value !== null)
    const supplied = history.filter(row => ['delta_step_supplied', 'delta_assistance_generated'].includes(row.type))
      .flatMap(row => {
        const step = rowToSuppliedStep(row)
        return step && !suppliedStepConsumed({ missionId: row.mission_id, move: step.move, suggestedAt: row.created_at }, completed) ? [step] : []
      })
    const current = eligible && review?.missionId === missionId && review.finishLine === finishLine &&
      (review.decision !== 'resume' || review.resumeActionId === saved?.id && review.operation === saved.title.trim()) ? review : null
    const candidate = reviewCandidate(current)
    const delta = selectReviewedDelta(missions ?? [], evidence.map(rowToEvidence), corrections, new Date().toISOString(),
      candidate ? [...supplied, candidate] : supplied, current)
    const nextAction = deriveNextAction({ mission, delta, savedAction: saved, acceptance: latestAcceptance(links, mission, completed) })
    const repeated = saved ? priorCompletionNotice(priorCompletions(saved, completed)) : null
    return homeDecision(view, mission, saved, delta, current, corrections, nextAction.staleReason, repeated)
  }, [links, eligible, review, missionId, finishLine, saved, missions, evidence, view, mission, completed])

  const correctionKey = decision.correction ? JSON.stringify(decision.correction) : null
  const correcting = Boolean(correctionKey && correctionKey === correctionTarget)

  function cancelComparison() {
    // Truthful semantics: this stops waiting on this screen. The server may
    // already be in a provider call, and a cancelled request is not persisted.
    activeReviewAbort.current?.abort()
    setNotice('Stopped waiting. A model request already in flight may still finish on the server; a cancelled result is not shown, and it may still be saved if the disconnect is not observed.')
    setFailed(null)
    // pending/phase are cleared by the owning request's finally block only.
  }

  const preview = inspection?.mission === missionId && inspection.account === accountId && inspection.tier === tier
    ? inspection : null

  // A tier or mission change can interrupt an operation after the effect above has
  // skipped its own reset. The operation still frees the controls when it ends,
  // unless a newer cache check now owns them.
  function release() {
    pending.current = false
    if (!restoring.current) setPhase('idle')
  }

  async function inspectEvidence() {
    if (!accountId || !eligible || phase !== 'idle' || pending.current) return
    const signal = request.current?.signal
    pending.current = true
    setPhase('restoring')
    setInspection(null)
    setNotice('')
    setFailed(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session || session.user.id !== accountId) throw new Error('Reopen Home to check your account.')
      const response = await fetch(`/api/delta-review?missionId=${encodeURIComponent(missionId)}&tier=${tier}`, {
        headers: { Authorization: 'Bearer ' + session.access_token }, cache: 'no-store', signal,
      })
      const data = await response.json()
      if (!response.ok || !data.evidence) throw new Error(data.error || 'Evidence could not be read.')
      if (!signal?.aborted) {
        setInspection({ receipt: data.evidence, key: data.contextKey, canCompare: data.canCompare,
          account: accountId, mission: missionId, tier })
        setReview(data.review ?? null)
      }
    } catch (error) {
      if (!signal?.aborted) setNotice(error instanceof Error ? error.message : 'Evidence could not be read.')
    } finally {
      release()
    }
  }

  async function compare(compareEvidenceKey?: string) {
    if (!eligible || phase !== 'idle' || pending.current) return
    const unmountSignal = request.current?.signal
    const cancelController = new AbortController()
    activeReviewAbort.current = cancelController
    pending.current = true
    setComparingEvidence(Boolean(compareEvidenceKey))
    setPhase('reviewing')
    setNotice('')
    setFailed(null)
    setReview(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session || session.user.id !== accountId) throw new Error('Reopen Home to check your account.')
      const deadline = AbortSignal.timeout(tier === 'deep' ? 125_000 : 60_000)
      const signals = [cancelController.signal, deadline, ...(unmountSignal ? [unmountSignal] : [])]
      const res = await fetch('/api/delta-review', { method: 'POST', signal: AbortSignal.any(signals), headers: {
        Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json',
      }, body: JSON.stringify({ missionId, finishLine, tier, compareEvidenceKey }) })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || 'Could not compare these moves.')
      if (cancelController.signal.aborted || unmountSignal?.aborted) return
      setReview(result.review ?? null)
      setInspection(null)
      setNotice(result.review ? '' : 'The current mission constraints prevent a review. Reopen Mission to check what changed.')
      setFailed(null)
    } catch (err) {
      if (cancelController.signal.aborted || unmountSignal?.aborted) return
      setNotice(err instanceof Error && err.name === 'TimeoutError'
        ? 'The comparison timed out. Your saved step is still available.'
        : err instanceof Error ? err.message : 'Could not compare these moves.')
      // A failed pair must be rechecked and explicitly purchased again.
      if (compareEvidenceKey) setInspection(null)
      setFailed(compareEvidenceKey ? null : 'compare')
    } finally {
      // Only the request that still owns the slot may clear its state. A
      // superseded request finishing late must not reset the newer one.
      if (activeReviewAbort.current === cancelController) {
        activeReviewAbort.current = null
        release()
      }
    }
  }

  async function saveRecommendedStep() {
    // Save the step exactly as shown. The database refuses titles over 2,000
    // characters, and that failure is reported instead of cutting the step.
    const title = decision.view.stepTitle?.trim()
    const targetMission = missions?.find(item => item.id === (decision.correction?.missionId ?? missionId))
    if (!title || !targetMission || saved || pending.current || phase !== 'idle') return
    const signal = request.current?.signal
    pending.current = true
    setPhase('saving')
    setNotice('')
    setFailed(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session || session.user.id !== accountId || signal?.aborted) throw new Error()
      const { error } = await supabase.from('actions').insert({
        mission_id: targetMission.id,
        action_title: title,
        status: 'TODO',
        is_next_action: true,
      })
      if (error) throw error
      if (!signal?.aborted) {
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('legacy-codex-action-changed'))
        appData?.stepSaved()
        onChange()
      }
    } catch {
      if (!signal?.aborted) {
        setNotice('Could not save this step as your next action. Open Mission or try again.')
        setFailed('step')
      }
    } finally {
      release()
    }
  }

  async function saveCorrection() {
    if (!reason.trim() || !decision.correction || pending.current) return
    const target = decision.correction
    const signal = request.current?.signal
    pending.current = true
    setPhase('saving')
    setNotice('')
    setFailed(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session || session.user.id !== accountId || signal?.aborted) throw new Error()
      const { error } = await supabase.from('mission_events').insert({
        user_id: accountId, mission_id: target.missionId, type: 'delta_corrected',
        idempotency_key: 'home-correction:' + stableHash(JSON.stringify([target, reason.trim(), saved?.id, links[0]?.id])),
        detail: JSON.stringify({ move: target.move, candidateId: target.candidateId, reason: reason.trim() }),
      })
      if (error && error.code !== '23505') throw error
      if (!signal?.aborted) onChange()
    } catch {
      if (!signal?.aborted) {
        setNotice('Could not confirm your correction was saved. Your reason is still here.')
        setFailed('correction')
      }
    } finally {
      release()
    }
  }

  // Focused Processing Experience: while a real model comparison is in flight,
  // remove competing buttons and technical clutter so the active objective and
  // orb own the stage. Never fabricates progress percentages or fake stages.
  if (phase === 'reviewing') {
    return (
      <section className={styles.processing} aria-label="Comparing moves" role="status">
        <p className={styles.processingMission}>{mission.title}</p>
        <h2 className={styles.processingTitle}>
          {tier === 'deep' ? 'Running deep project review' : 'Comparing next moves'}
        </h2>
        <p className={styles.processingDetail}>
          {tier === 'deep'
            ? 'Deep · draft and independent critique over your saved mission context.'
            : comparingEvidence ? 'Economy · comparing two reviews with and without BR-045 and the recovered evidence.'
              : 'Economy · single structured pass over your saved mission context.'}
        </p>
        <p className={styles.processingDetail}>Stopping closes this screen. A request already underway may still finish, incur charges and be saved.</p>
        <button type="button" className={styles.secondary} onClick={cancelComparison}>
          Stop waiting
        </button>
      </section>
    )
  }

  const reviewInfo = decision.reviewed ? reviewProvenanceSummary(decision.reviewed) : null

  const provenance = reviewInfo ? (
    <div className={styles.provenanceBlock} aria-label="Review provenance">
      <div className={styles.provenanceMeta}>
        {reviewInfo.tierLabel && <span className={styles.metaTag}>{reviewInfo.tierLabel}</span>}
        {reviewInfo.passLabel && <span className={styles.metaTag}>{reviewInfo.passLabel}</span>}
        {reviewInfo.selectionBasis && <span className={styles.metaTag}>{reviewInfo.selectionBasis}</span>}
        {reviewInfo.policyLabel && <span className={styles.metaTag}>{reviewInfo.policyLabel}</span>}
        {reviewInfo.intelligenceLabel && <span className={styles.metaTag}>{reviewInfo.intelligenceLabel}</span>}
        {reviewInfo.fallbackLabel && <span className={styles.metaTag}>{reviewInfo.fallbackLabel}</span>}
        {reviewInfo.participantsLabel && <span className={styles.metaTag}>{reviewInfo.participantsLabel}</span>}
        {reviewInfo.elapsedLabel && <span className={styles.metaTag}>{reviewInfo.elapsedLabel}{reviewInfo.elapsedBasisLabel ? ` · ${reviewInfo.elapsedBasisLabel}` : ''}</span>}
        {reviewInfo.executionUnknown && <span className={styles.metaTag}>Execution provenance not recorded</span>}
        <span className={styles.metaTag}>{reviewInfo.sourcesSummary}</span>
        {reviewInfo.cached && <span className={styles.metaTag}>Cached review</span>}
        {reviewInfo.citedLessons.map(lesson => (
          <span key={lesson.id} className={`${styles.metaTag} ${styles.metaTagLesson}`}>
            Lesson cited (context only) · {lesson.label.length > 40 ? `${lesson.label.slice(0, 37).trimEnd()}…` : lesson.label}
          </span>
        ))}
        {reviewInfo.citedLessonNote && <span className={styles.metaTag}>{reviewInfo.citedLessonNote}</span>}
      </div>
      {reviewInfo.citedSources.length > 0 && (
        <div className={styles.sourceChipList}>
          {reviewInfo.citedSources.map(source => (
            <details key={source.id} className={styles.sourceChip}>
              <summary>
                <span className={styles.sourceKind}>{sourceKindLabel(source.kind)}</span>
                <span>{source.label}</span>
              </summary>
              <div className={styles.sourceChipBody}>
                <span>{source.status}</span>
                {source.url && (
                  <a href={source.url} target="_blank" rel="noreferrer">Open source link &#8599;&#xFE0E;</a>
                )}
                <span className={styles.sourceChipId}>ID: {source.id}</span>
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  ) : null

  // Real, account-scoped discoveries, lessons, and corrections only — never fabricated.
  const reviewedBridge = decision.reviewed?.structuralBridge
    ? {
        priorLabel: decision.reviewed.sources.find(s => s.id === decision.reviewed!.structuralBridge!.priorSourceId)?.label,
        priorQuote: decision.reviewed.structuralBridge.priorQuote,
        currentLabel: decision.reviewed.sources.find(s => s.id === decision.reviewed!.structuralBridge!.currentSourceId)?.label,
        currentQuote: decision.reviewed.structuralBridge.currentQuote,
        sharedStructure: humanizeSourceText(decision.reviewed.structuralBridge.sharedStructure, decision.reviewed.sources),
        application: humanizeSourceText(decision.reviewed.structuralBridge.application, decision.reviewed.sources),
        proofRequired: humanizeSourceText(decision.reviewed.structuralBridge.proofRequired, decision.reviewed.sources),
      }
    : null
  const missionCorrectionCount = links.filter(row => row.type === 'delta_corrected' && row.mission_id === missionId).length
  const confirmedLessonsCount = activeLessonCount(links)
  const discoveries: StrategicDeltaDiscoveries = {
    bridge: reviewedBridge,
    citedLessons: reviewInfo?.citedLessons ?? [],
    activeLessonCount: confirmedLessonsCount,
    correctionCount: missionCorrectionCount,
  }

  const repeatedNotice = saved ? priorCompletionNotice(priorCompletions(saved, completed)) : null
  const resumption: StrategicDeltaResumption = {
    resumeNote: saved?.resumeNote ?? null,
    completedBefore: repeatedNotice,
    existingCommitment: saved && !decision.followsSaved ? saved.title : null,
  }

  // Use the winning move's mission, including when capacity shifts work to
  // the Secondary. Never reconstruct a different move from the saved title.
  const target = missions?.find(item => item.id === decision.correction?.missionId)
  const move: HomeRouteMove | undefined = phase === 'idle' && !correcting && target && decision.view.stepTitle?.trim() &&
    !target.blocker && !target.capacityMismatch && territory.completedRead === 'ok' &&
    !evidence.some(row => row.mission_id === target.id && row.status === 'conflict')
    ? { task: decision.view.stepTitle, mission: target, status: decision.view.stepLabel ?? decision.view.status,
        why: decision.why, finishWhen: decision.finishWhen }
    : undefined

  const canSaveStep = !saved && (decision.view.status === 'suggested' || decision.view.status === 'accepted') && Boolean(decision.view.stepTitle?.trim())
  const retry = failed === 'compare' && eligible ? () => void compare()
    : failed === 'step' && canSaveStep ? () => void saveRecommendedStep()
      : failed === 'correction' && correcting ? () => void saveCorrection()
        : null

  const details = (
    <HomeContinue
      view={decision.view}
      missionCount={missions?.length ?? 0}
      why={decision.why}
      finishWhen={decision.finishWhen}
      provenance={provenance}
      discoveries={discoveries}
      resumption={resumption}
      handoff={move && renderHandoff ? renderHandoff(move) : undefined}
      isProposal={Boolean(decision.reviewed && !decision.followsSaved)}
      onOpenMission={() => onOpen(decision.followsSaved)}
    >
      <div className={styles.actionRow}>
        {canSaveStep && (
          <button
            type="button"
            className={`${styles.secondary} ${styles.resumePill}`}
            disabled={phase !== 'idle' || correcting}
            onClick={() => void saveRecommendedStep()}
          >
            Save as my next step
          </button>
        )}
        {/* The recommendation and the commitment are complementary. When the
            proposal differs from an existing unfinished saved action, keep a
            direct, one-tap Resume beside it instead of burying it in reasons or
            the collapsed alternative. */}
        {saved && !decision.followsSaved && (() => {
          const cleanSavedTitle = stripMarkdownInline(saved.title) || saved.title
          return (
            <button
              type="button"
              className={`${styles.secondary} ${styles.resumePill}`}
              onClick={() => onOpen(true)}
              aria-label={`Resume your saved step: ${cleanSavedTitle}`}
            >
              Resume: {cleanSavedTitle.length > 52 ? `${cleanSavedTitle.slice(0, 49)}…` : cleanSavedTitle}
            </button>
          )
        })()}
        {eligible && (
          <button
            type="button"
            className={styles.secondary}
            disabled={phase !== 'idle' || correcting}
            onClick={() => void compare()}
          >
            Compare moves with AI
          </button>
        )}
        {decision.correction && (
          <button
            type="button"
            className={styles.secondary}
            disabled={phase !== 'idle'}
            aria-expanded={correcting}
            onClick={() => { setCorrectionTarget(correcting ? null : correctionKey); setReason('') }}
          >
            Correct this move
          </button>
        )}
      </div>

      {eligible && <details className={styles.provenanceBlock}>
        <summary>Review evidence</summary>
        {review?.tier === tier && review.missionId === missionId && review.evidenceReceipt && <ReviewEvidence receipt={review.evidenceReceipt} review={review} />}
        <button type="button" className={styles.secondary} disabled={phase !== 'idle' || correcting}
          onClick={() => void inspectEvidence()}>Check current sources</button>
        {preview && <>
          <p>Current evidence before a model call</p>
          <ReviewEvidence receipt={preview.receipt} />
          {preview.canCompare && !review?.evidenceReceipt?.comparison &&
            <button type="button" className={styles.secondary} disabled={phase !== 'idle' || correcting}
              onClick={() => void compare(preview.key)}>Compare with and without BR-045 · two paid reviews</button>}
        </>}
      </details>}

      {correcting && (
        <form className={styles.correctionForm} onSubmit={event => { event.preventDefault(); void saveCorrection() }}>
          <label>
            What makes this move wrong now?
            <textarea className={styles.reason} value={reason} maxLength={2000} onChange={event => setReason(event.target.value)} />
          </label>
          <button type="submit" className={styles.secondary} disabled={!reason.trim() || phase !== 'idle'}>
            Save correction
          </button>
        </form>
      )}

      {(phase !== 'idle' || notice) && (
        failed ? (
          <div className={styles.interruptedBanner} role="alert">
            <span>{notice}</span>
            {retry && (
              <button type="button" className={styles.secondary} onClick={retry}>
                Try again
              </button>
            )}
          </div>
        ) : (
          <p role="status" className={styles.quiet}>
            {phase === 'restoring' ? 'Checking review sources…' : phase === 'saving' ? 'Saving…' : notice}
          </p>
        )
      )}
    </HomeContinue>
  )
  return renderDecision ? renderDecision(decision.view, details, move) : details
}
