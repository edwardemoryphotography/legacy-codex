import type { HomeContinueView } from '@/lib/homeContinue'
import styles from './HomeContinue.module.css'
import { savedActionDisplay } from '@/lib/savedActionDisplay'
import SafeMarkdown from '@/components/SafeMarkdown'

export interface StrategicDeltaDiscoveries {
  /** Real cross-source structural bridge hypothesis from a completed Project Review. */
  bridge?: {
    priorLabel?: string
    priorQuote?: string
    currentLabel?: string
    currentQuote?: string
    sharedStructure?: string
    application?: string
    proofRequired?: string
  } | null
  /** Real human-confirmed lessons on this account (null when read failed/pending). */
  activeLessonCount?: number | null
  /** Specific confirmed lessons cited as context by a completed Project Review. */
  citedLessons?: Array<{ id: string; label: string }>
  /** Real saved corrections on this mission (null when read failed/pending). */
  correctionCount?: number | null
}

export interface StrategicDeltaResumption {
  resumeNote?: string | null
  completedBefore?: string | null
  existingCommitment?: string | null
}

/** Home's Strategic Delta card — central focal zone of the Living Aurora
 *  3-Zone Focus Shell. Presents the governing 5-part hierarchy when supported
 *  by real account-scoped data:
 *    1. Strategic Delta — single most consequential next move (distinguishing
 *       an existing commitment from a newly recommended move).
 *    2. Why now — supporting reasoning and finish condition.
 *    3. Relevant discoveries, connections, or inherited lessons (real data only).
 *    4. Immediate execution or external handoff.
 *    5. Resumption context and unfinished work.
 *  Every line is a saved value or an explicit statement; status words never
 *  upgrade a suggestion into a commitment or a commitment into finished work. */
export default function HomeContinue({
  view,
  name,
  missionCount,
  onOpenMission,
  onRetry,
  children,
  handoff,
  why,
  finishWhen,
  provenance,
  discoveries,
  resumption,
  isProposal,
}: {
  why?: string
  finishWhen?: string | null
  provenance?: React.ReactNode
  handoff?: React.ReactNode
  discoveries?: StrategicDeltaDiscoveries
  resumption?: StrategicDeltaResumption
  isProposal?: boolean
  children?: React.ReactNode
  view: HomeContinueView
  name?: string
  missionCount: number
  onOpenMission: () => void
  onRetry?: () => void
}) {
  if (view.status === 'loading') {
    return (
      <section className={styles.card} data-open="true" aria-label="What matters now">
        <p className={styles.kicker}>Strategic Delta</p>
        <p className={styles.quiet} role="status">Reading your saved work…</p>
      </section>
    )
  }
  if (view.status === 'error') {
    return (
      <section className={styles.card} data-open="true" aria-label="What matters now">
        <p className={styles.kicker}>Strategic Delta</p>
        <p className={styles.quiet} role="alert">Your saved work could not be read. Nothing has been changed.</p>
        <div className={styles.actionRow}>
          {onRetry && <button type="button" className={`glass-continuity-button ${styles.primary}`} onClick={onRetry}>Try again</button>}
          <button type="button" className={styles.secondary} onClick={onOpenMission}>Open Mission</button>
        </div>
      </section>
    )
  }
  if (view.status === 'no_missions' || view.status === 'no_primary') {
    const first = view.status === 'no_missions'
    return (
      <section className={styles.card} data-open="true" aria-label="What matters now">
        <p className={styles.kicker}>{first ? (name ? `Hi ${name}` : 'Legacy Codex · start here') : 'Strategic Delta'}</p>
        <h2 className={styles.emptyTitle}>{first ? 'Name the one thing that matters.' : 'Nothing is marked as what matters now.'}</h2>
        <p className={styles.quiet}>
          {first
            ? 'Codex keeps your finish line and your next step, so you can come back and continue without rebuilding the context.'
            : `You have ${missionCount === 1 ? 'one saved mission' : `${missionCount} saved missions`}. Choose the one to focus on.`}
        </p>
        <button type="button" className={`glass-continuity-button ${styles.primary}`} onClick={onOpenMission}>{view.cta}</button>
      </section>
    )
  }

  const readableStep = view.stepTitle && view.missionTitle && (view.status === 'saved' || view.status === 'in_progress')
    ? savedActionDisplay(view.stepTitle, view.missionTitle)
    : null
  const isCommitment = !isProposal && (view.status === 'saved' || view.status === 'in_progress')
  const badgeTone = isProposal ? 'proposal' : view.status
  const distinctionTag = isCommitment
    ? 'Active commitment'
    : isProposal || view.status === 'suggested'
      ? 'Recommended move'
      : view.status === 'clarify'
        ? 'Clarify first'
        : view.status === 'accepted'
          ? 'Accepted · unsaved'
          : null

  const hasBridge = Boolean(discoveries?.bridge && (discoveries.bridge.sharedStructure || discoveries.bridge.application))
  const hasCitedLessons = Boolean(discoveries?.citedLessons && discoveries.citedLessons.length > 0)
  const hasActiveLessons = typeof discoveries?.activeLessonCount === 'number' && discoveries.activeLessonCount > 0
  const hasCorrections = typeof discoveries?.correctionCount === 'number' && discoveries.correctionCount > 0
  const hasDiscoveries = hasBridge || hasCitedLessons || hasActiveLessons || hasCorrections

  const cleanResumeNote = resumption?.resumeNote?.trim() || null
  const clippedResumeNote = cleanResumeNote && cleanResumeNote.length > 220
    ? `${cleanResumeNote.slice(0, 220).trimEnd()}…`
    : cleanResumeNote
  const hasResumption = Boolean(clippedResumeNote || resumption?.completedBefore || resumption?.existingCommitment)

  return (
    <section
      className={styles.card}
      aria-label="What matters now"
      data-step={view.status}
      data-commitment={isCommitment ? 'true' : undefined}
      data-proposal={isProposal ? 'true' : undefined}
    >
      {/* 1. Strategic Delta — single most consequential next move */}
      <header className={styles.missionBar}>
        <div className={styles.missionBarTop}>
          <p className={styles.kicker}>Strategic Delta</p>
          {distinctionTag && (
            <span className={styles.distinctionPill} data-tone={badgeTone}>
              {distinctionTag}
            </span>
          )}
        </div>
        <h2 className={styles.missionTitle}>{view.missionTitle}</h2>
      </header>

      <div className={styles.moveStage}>
        {(!distinctionTag || (view.stepLabel && view.stepLabel.toLowerCase() !== distinctionTag.toLowerCase())) && (
          <p className={styles.stepBadge} data-tone={badgeTone}>{view.stepLabel ?? 'Next step'}</p>
        )}
        <p className={styles.moveHeadline}>
          <SafeMarkdown inline>
            {readableStep?.heading ?? view.stepTitle ?? (view.status === 'step_unknown'
              ? 'No saved step was found. Whether you accepted a suggestion could not be checked.'
              : 'No next step is saved for this mission yet.')}
          </SafeMarkdown>
        </p>
        {readableStep?.fromNote && <p className={styles.stepNote}>From your note: <SafeMarkdown inline>{readableStep.fromNote}</SafeMarkdown></p>}
        {view.blocker && <p className={styles.blocker}><span>Blocked by</span> <SafeMarkdown inline>{view.blocker}</SafeMarkdown></p>}
      </div>

      {/* 2. Why now — supporting reasoning and finish condition */}
      {why && (
        <p className={styles.whyNow}>
          <span className={styles.whyNowLabel}>Why now</span> {why}
        </p>
      )}

      {finishWhen && (
        <p className={styles.finishCondition}>
          <span className={styles.finishLabel}>Finish when</span> {finishWhen}
        </p>
      )}

      {/* 3. Relevant discoveries, connections, or inherited lessons (real data only) */}
      {hasDiscoveries && (
        <div className={styles.signalsBlock} aria-label="Connections and inherited lessons">
          <p className={styles.signalsHeading}>Connections &amp; inherited lessons</p>
          {hasBridge && discoveries?.bridge && (
            <div className={styles.signalItem}>
              <span className={styles.signalLabel}>Possible connection · unverified hypothesis</span>
              {(discoveries.bridge.priorLabel || discoveries.bridge.currentLabel) && (
                <p className={styles.signalSub}>
                  {[discoveries.bridge.priorLabel, discoveries.bridge.currentLabel].filter(Boolean).join(' → ')}
                </p>
              )}
              {discoveries.bridge.sharedStructure && (
                <p className={styles.signalText}>{discoveries.bridge.sharedStructure}</p>
              )}
              {discoveries.bridge.application && (
                <p className={styles.signalSub}>{discoveries.bridge.application}</p>
              )}
              {discoveries.bridge.proofRequired && (
                <p className={styles.signalSub}>Proof needed: {discoveries.bridge.proofRequired}</p>
              )}
            </div>
          )}
          {(hasCitedLessons || hasActiveLessons) && (
            <div className={styles.signalItem}>
              <span className={styles.signalLabel}>
                Inherited lessons · context supplied (not proof of transfer)
              </span>
              {hasCitedLessons ? (
                <div className={styles.signalTagRow}>
                  {discoveries!.citedLessons!.map(lesson => (
                    <span key={lesson.id} className={`${styles.metaTag} ${styles.metaTagLesson}`}>
                      {lesson.label.length > 56 ? `${lesson.label.slice(0, 53).trimEnd()}…` : lesson.label}
                    </span>
                  ))}
                </div>
              ) : (
                <p className={styles.signalText}>
                  {discoveries!.activeLessonCount === 1
                    ? 'One lesson you confirmed is available to Codex as context within its scope — not proof it changed an answer.'
                    : `${discoveries!.activeLessonCount} lessons you confirmed are available to Codex as context within their scope — not proof they changed an answer.`}
                </p>
              )}
            </div>
          )}
          {hasCorrections && (
            <p className={styles.signalSub}>
              {discoveries!.correctionCount === 1
                ? '1 saved correction on this mission is keeping a rejected move off the table.'
                : `${discoveries!.correctionCount} saved corrections on this mission are keeping rejected moves off the table.`}
            </p>
          )}
        </div>
      )}

      {/* 4. Immediate execution or external handoff */}
      <div className={styles.ctaGroup}>
        <button type="button" className={`glass-continuity-button ${styles.primary}`} onClick={onOpenMission}>{view.cta}</button>
        {handoff && <div className={styles.handoffSlot}>{handoff}</div>}
        {children}
      </div>

      {/* 5. Resumption context and unfinished work */}
      {hasResumption && (
        <div className={styles.resumptionBlock} aria-label="Resumption context">
          <p className={styles.signalsHeading}>Resumption context</p>
          {resumption?.existingCommitment && (
            <p className={styles.resumptionLine}>
              <strong>Saved commitment:</strong> <SafeMarkdown inline>{resumption.existingCommitment}</SafeMarkdown>
            </p>
          )}
          {clippedResumeNote && (
            <p className={styles.resumptionLine}>
              <strong>Return note:</strong> <SafeMarkdown inline>{clippedResumeNote}</SafeMarkdown>
            </p>
          )}
          {resumption?.completedBefore && (
            <p className={styles.resumptionLine}>
              <strong>Completed before:</strong> {resumption.completedBefore}
            </p>
          )}
        </div>
      )}

      {(() => {
        const surfacedLabels = new Set<string>()
        if (finishWhen) surfacedLabels.add('Finish this move when')
        if (hasBridge) surfacedLabels.add('Possible connection')
        if (hasCitedLessons || hasActiveLessons) surfacedLabels.add('Lessons carried forward')
        if (hasCorrections) surfacedLabels.add('Your corrections')
        if (clippedResumeNote) surfacedLabels.add('Your return note')
        if (resumption?.completedBefore) surfacedLabels.add('Completed before')
        if (resumption?.existingCommitment) surfacedLabels.add('Your existing commitment')
        const remainingReasons = view.reasons.filter(reason => !surfacedLabels.has(reason.label))
        if (remainingReasons.length === 0 && !provenance && !readableStep?.original) return null
        return (
          <details className={styles.why}>
            <summary>{why ? 'Evidence and alternatives' : 'What Codex has from you'}</summary>
            <div className={styles.disclosureBody}>
              {provenance}
              {(remainingReasons.length > 0 || readableStep?.original) && (
                <dl>
                  {readableStep?.original && <div><dt>Original saved wording</dt><dd><SafeMarkdown className={styles.reasonMarkdown}>{readableStep.original}</SafeMarkdown></dd></div>}
                  {remainingReasons.map((reason, index) => (
                    <div key={`${index}-${reason.label}`}><dt>{reason.label}</dt><dd><SafeMarkdown className={styles.reasonMarkdown}>{reason.text}</SafeMarkdown></dd></div>
                  ))}
                </dl>
              )}
            </div>
          </details>
        )
      })()}
    </section>
  )
}
