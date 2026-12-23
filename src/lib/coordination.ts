/**
 * Pre-execution coordination check.
 *
 * Before a task becomes a handoff or a saved commitment, assemble what the
 * repository and the owner's records establish about the intended work:
 * explicitly named pull requests or saved commitments, other unfinished
 * commitments, recorded blockers, and unavailable or stale reads. The result
 * is an advisory disposition plus stable, repository-qualified references.
 *
 * It is not a task database, not a second evidence store, not an assignment
 * system, and not proof that work was or was not done. It never overrides the
 * current user's explicit request, and it never promotes a proof gate.
 *
 * Grounding rules:
 * - Only canonical references (repository-qualified PR number, action UUID)
 *   influence a non-default disposition. Text similarity alone never proves
 *   duplication and never blocks legitimate parallel work.
 * - A referenced merged PR or DONE commitment is history, not completion.
 * - Positive overlap, "no overlap in the available records", and "cannot
 *   establish whether overlap exists" are distinct results.
 * - Ownership is never inferred as an active agent: a saved action means the
 *   human recorded a commitment; PR state does not identify who acted.
 */

export type CoordinationActionStatus = 'TODO' | 'IN_PROGRESS' | 'DONE'
export type CoordinationAction = {
  id: string
  title: string
  status: CoordinationActionStatus
  resumeNote?: string | null
}

export type CoordinationPrState = 'open' | 'draft' | 'closed' | 'merged' | 'unmerged'
export type CoordinationPr = {
  number: number
  /** Canonical repository (owner/name) when the evidence read carries it. */
  repository?: string | null
  state: CoordinationPrState
  title?: string
  url?: string
  headSha?: string | null
  mergeCommitSha?: string | null
  mergedAt?: string | null
  /** Per-record observation provenance. Absence means the record's conditions are unstated. */
  observation?: {
    source: 'fresh' | 'cached' | 'snapshot'
    status: 'current' | 'stale' | 'unavailable'
    retrievedAt: string | null
    cacheAgeMs: number | null
    observedAt: string | null
  }
}

export type CoordinationAvailability = 'loading' | 'ready' | 'unavailable'

export type CoordinationInput = {
  intent: string
  mission?: { id: string; title: string; state?: string; blocker?: string | null; finishLine?: string | null; evidenceRequirement?: string | null } | null
  actions?: CoordinationAction[]
  prs?: CoordinationPr[]
  /** Read availability for the records above; a failed read is not an empty set. */
  actionsStatus?: CoordinationAvailability
  evidenceStatus?: CoordinationAvailability
  /** Availability of the engineering PR read model (public snapshot). */
  prsStatus?: CoordinationAvailability
  /** When the PR snapshot was generated; null when not observed. */
  prsGeneratedAt?: string | null
  /** Age of the PR snapshot in hours at assessment time. */
  prsAgeHours?: number | null
  /** Where PR state came from: fresh server read, cache, snapshot, or unavailable. */
  evidenceSource?: 'fresh-authoritative' | 'cached' | 'snapshot' | 'unavailable' | 'mixed'
  /** Request-time note about the evidence read (no private data). */
  freshnessNote?: string
  /** Named snapshot records retained from a failed poll; never treated as current. */
  staleSnapshotRecords?: { repository: string | null; number: number }[]
  /** Repositories the bridge could not poll in the snapshot under review. */
  snapshotUnavailableSources?: string[]
  /** False when the unfinished-action read may be incomplete. */
  actionsComplete?: boolean
}

export type CoordinationDisposition =
  | 'proceed'
  | 'continue_existing'
  | 'coordinate_overlap'
  | 'reconcile_overlap'
  | 'insufficient_evidence'

export type CoordinationReference = {
  kind: 'pull_request' | 'action' | 'mission'
  /** Canonical identity: repository-qualified PR id, action UUID, mission id. */
  id: string
  label: string
  url?: string
}

export type CoordinationReason = { code: string; text: string }

export type CoordinationOwnership = {
  owner: 'human' | 'explicit-intelligence' | 'inferred-intelligence' | 'unknown'
  assignee: string | null
  executionState: 'not-started' | 'in-progress' | 'done' | 'unknown'
  historical: boolean
  basis: string
}

export type CoordinationCompleteness = 'complete' | 'incomplete'

/** Age at which a snapshot can no longer support a "no overlap" conclusion. */
export const SNAPSHOT_MAX_AGE_HOURS = 12

export type CoordinationPrReference = { number: number; repository: string | null }

export type CoordinationAssessment = {
  disposition: CoordinationDisposition
  summary: string
  reasons: CoordinationReason[]
  references: CoordinationReference[]
  /** True only when referenced engineering work is merged; still not completion. */
  engineeringProgressOnly: boolean
  /** Legitimate parallel work remains possible when no canonical identity overlaps. */
  parallelAllowed: boolean
  ownership: CoordinationOwnership
  missing: string[]
  completeness: CoordinationCompleteness
  /** This version resolves explicit identities only; it does not discover overlap. */
  discovery: 'exact-identity'
  evidenceSource: 'fresh-authoritative' | 'cached' | 'snapshot' | 'unavailable' | 'mixed'
  /** Per-record observation conditions for matched PR identities. */
  observations: Array<{ id: string; source: 'fresh' | 'cached' | 'snapshot'; status: 'current' | 'stale' | 'unavailable'; retrievedAt: string | null; cacheAgeMs: number | null }>
  freshness: { generatedAt: string | null; ageHours: number | null; state: 'fresh' | 'aging' | 'stale' | 'unknown' }
  completionCriteria: string | null
  verificationRequirement: string | null
}

const REPO_PR = /\b([a-z0-9_.-]+\/[a-z0-9_.-]+)#(\d{1,6})\b/gi
const PLAIN_PR = /(?:^|[^\w/])(?:pr\s*#?|#)\s*(\d{1,6})(?!\d)/gi
const ACTION_ID = /action:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi

function normaliseRepository(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const clean = value.trim().replace(/^github:/i, '').replace(/^\/+/, '').toLowerCase()
  return /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/.test(clean) ? clean : null
}

/** Canonical repository for a PR record, derived only from explicit fields. */
export function prRepository(pr: Pick<CoordinationPr, 'repository' | 'url'>): string | null {
  return normaliseRepository(pr.repository) ?? normaliseRepository(/github\.com\/([^/]+\/[^/]+)\//i.exec(pr.url ?? '')?.[1] ?? null)
}

/**
 * Canonical identities the person explicitly named. Repository-qualified PRs
 * win over plain `#n`; plain numbers are matched only when unambiguous.
 * Numeric boundaries prevent `#229` matching `1229` or a longer number.
 */
export function extractCoordinationReferences(text: string): { prRefs: CoordinationPrReference[]; actionIds: string[] } {
  const withoutRepoRefs = text.replace(REPO_PR, ' ')
  const prRefs: CoordinationPrReference[] = []
  const seen = new Set<string>()
  for (const match of text.matchAll(REPO_PR)) {
    const repository = normaliseRepository(match[1])
    const number = Number(match[2])
    if (!repository || !Number.isInteger(number) || number <= 0) continue
    const key = `${repository}#${number}`
    if (seen.has(key)) continue
    seen.add(key)
    prRefs.push({ number, repository })
  }
  for (const match of withoutRepoRefs.matchAll(PLAIN_PR)) {
    const number = Number(match[1])
    if (!Number.isInteger(number) || number <= 0) continue
    if (prRefs.some(reference => reference.number === number)) continue
    prRefs.push({ number, repository: null })
  }
  const actionIds = [...new Set([...text.matchAll(ACTION_ID)].map(match => match[1].toLowerCase()))]
  return { prRefs, actionIds }
}

function prLabel(pr: CoordinationPr): string {
  const repository = prRepository(pr)
  return `${repository ? `${repository} ` : ''}PR #${pr.number} (${pr.state})`
}

function prReferenceId(pr: CoordinationPr): string {
  return `github-pr:${prRepository(pr) ?? 'unknown'}#${pr.number}`
}

function handoffReferenceLine(reference: CoordinationReference): string {
  return `- [${reference.id}] ${reference.label}${reference.url ? ` · ${reference.url}` : ''}`
}

function observationLine(observation: CoordinationAssessment['observations'][number]): string {
  return `  - [${observation.id}] source=${observation.source} status=${observation.status} retrieved=${observation.retrievedAt ?? 'unrecorded'}${observation.cacheAgeMs === null ? '' : ` age=${Math.round(observation.cacheAgeMs / 1000)}s`}`
}

function matchPr(reference: CoordinationPrReference, prs: CoordinationPr[]): { matched: CoordinationPr | null; ambiguous: boolean } {
  const candidates = prs.filter(pr => pr.number === reference.number)
  if (candidates.length === 0) return { matched: null, ambiguous: false }
  if (reference.repository) {
    const repositoryMatches = candidates.filter(pr => prRepository(pr) === reference.repository)
    return { matched: repositoryMatches.length === 1 ? repositoryMatches[0] : null, ambiguous: repositoryMatches.length > 1 }
  }
  // An unqualified number is usable only when the available read names exactly
  // one repository for it; otherwise the reference stays unresolved.
  const repositories = new Set(candidates.map(pr => prRepository(pr) ?? 'unknown'))
  return { matched: candidates.length === 1 && repositories.size === 1 ? candidates[0] : null, ambiguous: candidates.length > 1 }
}

/** Does a saved note canonically reference this PR? No display-string substring matching. */
function noteReferencesPr(note: string | null | undefined, pr: CoordinationPr, allPrs: CoordinationPr[]): boolean {
  if (typeof note !== 'string' || !note.trim()) return false
  const { prRefs } = extractCoordinationReferences(note)
  return prRefs.some(reference => {
    if (reference.number !== pr.number) return false
    if (!reference.repository) {
      // A plain number in the note is legitimate only when the number maps to a
      // single PR in the available read; otherwise it is ambiguous, not a match.
      return allPrs.filter(candidate => candidate.number === pr.number).length === 1
    }
    return reference.repository === prRepository(pr)
  })
}

export function assessCoordination(input: CoordinationInput): CoordinationAssessment {
  const intent = input.intent.trim()
  const refs = extractCoordinationReferences(intent)
  const actions = input.actions ?? []
  const prs = input.prs ?? []
  const reasons: CoordinationReason[] = []
  const references: CoordinationReference[] = []
  const missing: string[] = []
  const completionCriteria = input.mission?.finishLine?.trim() || null
  const verificationRequirement = input.mission?.evidenceRequirement?.trim() || null

  const matchedPrs: CoordinationPr[] = []
  for (const reference of refs.prRefs) {
    const result = matchPr(reference, prs)
    if (result.matched) matchedPrs.push(result.matched)
    else missing.push(result.ambiguous
      ? `PR #${reference.number} matches more than one repository in the available read; name it as owner/repo#${reference.number}.`
      : `PR #${reference.number}${reference.repository ? ` in ${reference.repository}` : ''} was named but is not present in the engineering evidence read.`)
  }
  for (const record of input.staleSnapshotRecords ?? []) {
    const qualified = `${record.repository ?? 'unknown'}#${record.number}`
    if (refs.prRefs.some(reference => reference.number === record.number && (!reference.repository || reference.repository === record.repository))) {
      missing.push(`The snapshot retained ${qualified} from a failed poll; it is stale and is not treated as a current observation.`)
    }
  }
  for (const source of input.snapshotUnavailableSources ?? []) {
    missing.push(`The evidence bridge could not poll ${source} when this snapshot was generated; retained records from it are not fresh observations.`)
  }
  const matchedActions = refs.actionIds
    .map(id => actions.find(action => action.id.toLowerCase() === id))
    .filter((action): action is CoordinationAction => Boolean(action))
  for (const id of refs.actionIds.filter(id => !matchedActions.some(action => action.id.toLowerCase() === id))) {
    missing.push(`Action ${id} was named but is not in this mission's saved actions.`)
  }

  for (const pr of matchedPrs) {
    references.push({ kind: 'pull_request', id: prReferenceId(pr), label: prLabel(pr), ...(pr.url ? { url: pr.url } : {}) })
  }
  for (const action of matchedActions) {
    references.push({ kind: 'action', id: `action:${action.id}`, label: `${action.title.slice(0, 120)} (${action.status})` })
  }
  if (input.mission) references.push({ kind: 'mission', id: `mission:${input.mission.id}`, label: input.mission.title.slice(0, 120) })

  const evidenceSource = input.evidenceSource ?? 'snapshot'
  const evidenceUnavailable = evidenceSource === 'unavailable'
  const pendingRead = input.actionsStatus === 'loading' || input.prsStatus === 'loading' || input.evidenceStatus === 'loading'
  const failedRead = input.actionsStatus === 'unavailable' || input.prsStatus === 'unavailable' || input.evidenceStatus === 'unavailable'
  const unresolvedReference = missing.some(item => item.startsWith('PR #') || item.startsWith('Action ') || item.includes('more than one repository'))
  const age = typeof input.prsAgeHours === 'number' ? input.prsAgeHours : null
  const freshness: CoordinationAssessment['freshness'] = !input.prsGeneratedAt || age === null
    ? { generatedAt: input.prsGeneratedAt ?? null, ageHours: age, state: 'unknown' }
    : { generatedAt: input.prsGeneratedAt, ageHours: age, state: age > SNAPSHOT_MAX_AGE_HOURS ? 'stale' : age > 6 ? 'aging' : 'fresh' }

  // Reads and references that could hide overlap. These are the only reasons a
  // complete "no overlap" conclusion is impossible.
  if (pendingRead) missing.push('Saved commitments, mission evidence or engineering PR evidence is still loading; overlap cannot be ruled out.')
  if (evidenceUnavailable) missing.push('Fresh engineering evidence is unavailable and no snapshot covers a named reference; the read did not establish absence.')
  if (input.freshnessNote) missing.push(input.freshnessNote)
  if (input.actionsStatus === 'unavailable') missing.push('Saved actions could not be read; duplicate commitments may exist.')
  if (input.evidenceStatus === 'unavailable') missing.push('Mission evidence could not be read; this is not the same as no evidence.')
  if (input.prsStatus === 'unavailable') missing.push('Engineering PR evidence could not be read; an existing implementation may be missed.')
  if (input.prsStatus === 'ready' && !input.prsGeneratedAt) missing.push('Engineering PR snapshot time is unrecorded; freshness cannot be established.')
  if (freshness.state === 'stale') missing.push(`Engineering PR snapshot is stale (${Math.round(age ?? 0)} hours old; coordination requires ≤ ${SNAPSHOT_MAX_AGE_HOURS} h); newer work may be missing.`)
  if (freshness.state === 'aging') missing.push(`Engineering PR snapshot is aging (${Math.round(age ?? 0)} hours old); the bridge refreshes it periodically.`)

  const currentPrs = matchedPrs.filter(pr => pr.observation?.status !== 'stale' && pr.observation?.status !== 'unavailable')
  const staleMatched = matchedPrs.length - currentPrs.length
  const incomplete = pendingRead || failedRead || evidenceUnavailable || unresolvedReference || staleMatched > 0 || input.actionsComplete === false || (evidenceSource === 'snapshot' && (freshness.state === 'stale' || freshness.state === 'unknown'))
  const completeness: CoordinationCompleteness = incomplete ? 'incomplete' : 'complete'

  // Relevant existing commitments: every unfinished action whose note names a
  // referenced PR, plus explicitly named unfinished actions. Never assume the
  // first unfinished row is the relevant one.
  const namedOpenActions = matchedActions.filter(action => action.status !== 'DONE')
  const noteLinkedOpenActions = actions.filter(action => action.status !== 'DONE' && matchedPrs.some(pr => noteReferencesPr(action.resumeNote, pr, prs)))
  const relevantOpenActions = [...namedOpenActions, ...noteLinkedOpenActions.filter(action => !namedOpenActions.some(named => named.id === action.id))]
  const otherOpenActions = actions.filter(action => action.status !== 'DONE' && !relevantOpenActions.some(relevant => relevant.id === action.id))
  const historicalActions = matchedActions.filter(action => action.status === 'DONE')

  let disposition: CoordinationDisposition = 'proceed'
  let summary = 'No canonical overlap was found in the available records. This completes nothing and authorises nothing; the handoff still needs a person to start the work.'
  let parallelAllowed = true
  let engineeringProgressOnly = false
  let ownership: CoordinationOwnership = {
    owner: 'unknown', assignee: null, executionState: 'unknown', historical: false,
    basis: 'No saved commitment or explicit assignee was supplied.',
  }

  const active = currentPrs.filter(pr => pr.state === 'open' || pr.state === 'draft' || pr.state === 'unmerged')
  const closed = currentPrs.filter(pr => pr.state === 'closed')
  const merged = currentPrs.filter(pr => pr.state === 'merged')

  if (active.length > 0) {
    disposition = 'coordinate_overlap'
    parallelAllowed = false
    summary = `The named change already has active work (${active.map(prLabel).join(', ')}). Continue or coordinate with that work instead of starting a competing implementation.`
    reasons.push({ code: 'active_pull_request', text: `${active.map(prLabel).join(', ')} is not merged; the intended outcome may still be in progress.` })
    ownership = {
      owner: 'unknown', assignee: null, executionState: 'in-progress', historical: false,
      basis: 'PR state is recorded; the acting intelligence and current assignee are not recorded in this evidence.',
    }
    if (relevantOpenActions.length > 0) {
      reasons.push({ code: 'existing_commitments_with_active_work', text: `Existing unfinished commitments also reference this work; continue or reconcile them with the PR: ${relevantOpenActions.map(action => action.id).join(', ')}.` })
    }
  } else if (closed.length > 0) {
    disposition = 'reconcile_overlap'
    parallelAllowed = false
    summary = `The named change was closed without merging (${closed.map(prLabel).join(', ')}). Reconcile why it stopped before rebuilding the same work.`
    reasons.push({ code: 'closed_pull_request', text: `${closed.map(prLabel).join(', ')} is closed unmerged.` })
    ownership = { owner: 'unknown', assignee: null, executionState: 'done', historical: true, basis: 'Closed unmerged; the acting intelligence is not recorded.' }
    if (relevantOpenActions.length > 0) {
      reasons.push({ code: 'existing_commitments_with_closed_work', text: `Existing unfinished commitments also reference this work: ${relevantOpenActions.map(action => action.id).join(', ')}. Reconcile them together.` })
    }
  } else if (relevantOpenActions.length > 0) {
    disposition = 'continue_existing'
    parallelAllowed = false
    const named = relevantOpenActions[0]
    summary = `An unfinished saved commitment already carries this work (${named.title.slice(0, 140)}). Continue it instead of opening a parallel task.`
    reasons.push({ code: 'unfinished_commitment', text: `Saved action ${named.id} is ${named.status}; its saved starting point or the request names this work.` })
    ownership = {
      owner: 'human', assignee: null,
      executionState: named.status === 'IN_PROGRESS' ? 'in-progress' : 'not-started',
      historical: false, basis: 'The owner recorded this commitment; no intelligence assignment is recorded.',
    }
    for (const action of relevantOpenActions) {
      references.push({ kind: 'action', id: `action:${action.id}`, label: `${action.title.slice(0, 120)} (${action.status})` })
    }
    if (relevantOpenActions.length > 1) {
      reasons.push({ code: 'multiple_relevant_commitments', text: `${relevantOpenActions.length} unfinished commitments reference this work; resolve which continues it.` })
    }
  } else if (historicalActions.length > 0) {
    const done = historicalActions[0]
    summary = `The task references a saved commitment marked DONE (${done.title.slice(0, 140)}). Use it as history; a DONE report does not make the requested work complete.`
    reasons.push({ code: 'done_commitment_reference', text: `Action ${done.id} is DONE. Naming it as a reference does not complete this request.` })
    ownership = { owner: 'human', assignee: null, executionState: 'done', historical: true, basis: 'The owner recorded this commitment; its DONE status is a report.' }
  } else if (merged.length > 0) {
    engineeringProgressOnly = true
    summary = `The task references merged engineering work (${merged.map(prLabel).join(', ')}). Treat it as an available reference, not as proof that the requested outcome is already completed.`
    reasons.push({ code: 'merged_reference', text: `${merged.map(prLabel).join(', ')} is merged. Naming it does not make the requested work complete.` })
    ownership = { owner: 'unknown', assignee: null, executionState: 'done', historical: true, basis: 'Merged state only; the acting intelligence is not recorded.' }
  } else if (incomplete) {
    disposition = 'insufficient_evidence'
    summary = 'Overlap cannot be established from the available records: a required read is pending, failed, stale or unresolved. This is not evidence that no overlap exists.'
    if (pendingRead) reasons.push({ code: 'coordination_read_pending', text: 'At least one required coordination read is still pending.' })
    if (failedRead) reasons.push({ code: 'read_unavailable', text: 'At least one required coordination read failed.' })
    if (freshness.state === 'stale') reasons.push({ code: 'evidence_stale', text: `Engineering PR snapshot is ${Math.round(age ?? 0)} hours old.` })
    if (freshness.state === 'unknown') reasons.push({ code: 'evidence_freshness_unknown', text: 'Engineering PR snapshot time is unavailable.' })
    if (unresolvedReference) reasons.push({ code: 'unresolved_reference', text: 'A named PR or action is absent or ambiguous in the available read.' })
  } else if (input.mission?.blocker?.trim()) {
    reasons.push({ code: 'recorded_blocker', text: `Mission records a blocker: ${input.mission.blocker.trim().slice(0, 400)}. Resolve or confirm it inside the requested work; this check does not grant or require approval.` })
  } else if (input.mission && !['primary', 'secondary'].includes(input.mission.state ?? '')) {
    reasons.push({ code: 'inactive_mission_context', text: `Mission state is ${input.mission.state ?? 'unknown'}; the current request remains the authority for whether to proceed.` })
  }

  for (const action of relevantOpenActions) {
    if (!references.some(reference => reference.kind === 'action' && reference.id === `action:${action.id}`)) {
      references.push({ kind: 'action', id: `action:${action.id}`, label: `${action.title.slice(0, 120)} (${action.status})` })
    }
  }
  if (relevantOpenActions.length > 1 && !reasons.some(reason => reason.code === 'multiple_relevant_commitments')) {
    reasons.push({ code: 'multiple_relevant_commitments', text: `${relevantOpenActions.length} unfinished commitments reference this work; resolve which continues it.` })
  }

  for (const action of otherOpenActions) {
    reasons.push({ code: 'other_open_commitment', text: `Another unfinished commitment exists for this mission (${action.title.slice(0, 120)}); it does not reference this task, so parallel work remains allowed. Check it before saving another action.` })
  }
  if (refs.prRefs.length === 0 && refs.actionIds.length === 0) {
    reasons.push({ code: 'no_stable_reference', text: 'No PR number or action identity was named. Topic/file similarity is not proof of duplicate work, so this check cannot discover overlap and does not block parallel work.' })
  }
  if (!completionCriteria) missing.push('No recorded finish condition; completion cannot be independently judged.')
  if (!verificationRequirement) missing.push('No recorded evidence requirement; verification expectations are unspecified.')

  const observations = matchedPrs.map(pr => ({
    id: prReferenceId(pr),
    source: pr.observation?.source ?? 'snapshot' as const,
    status: pr.observation?.status ?? 'current' as const,
    retrievedAt: pr.observation?.retrievedAt ?? null,
    cacheAgeMs: pr.observation?.cacheAgeMs ?? null,
  }))
  const observedSources = new Set(observations.map(observation => observation.source))
  const derivedEvidenceSource = observations.length > 0 && observedSources.size > 1
    ? 'mixed'
    : observedSources.has('fresh') ? 'fresh-authoritative'
      : observedSources.has('cached') ? 'cached'
        : observations.length > 0 ? 'snapshot' : evidenceSource
  return {
    disposition,
    summary,
    reasons,
    references,
    engineeringProgressOnly,
    parallelAllowed,
    ownership,
    missing: [...new Set(missing)],
    completeness,
    discovery: 'exact-identity',
    evidenceSource: derivedEvidenceSource,
    observations,
    freshness,
    completionCriteria,
    verificationRequirement,
  }
}

/**
 * The durable part of the handoff. Stable references only. The block is bounded
 * by budgeting optional entries, never by slicing assembled text: required
 * fields (disposition, completeness, freshness, completion/verification and the
 * advisory boundary) are always retained, and any omitted entries are counted.
 */
export function coordinationHandoffBlock(assessment: CoordinationAssessment): string {
  const MAX = 4_000
  const ownershipLine = `- Ownership: ${assessment.ownership.owner}${assessment.ownership.assignee ? ` (${assessment.ownership.assignee})` : ''} · execution: ${assessment.ownership.executionState}${assessment.ownership.historical ? ' · historical' : ''}`
  const requiredHead = [
    'Coordination check (pre-execution, advisory):',
    `- Disposition: ${assessment.disposition.replaceAll('_', ' ')}`,
    `- Discovery: ${assessment.discovery} (explicit identities only; no candidate overlap discovery)`,
    `- Evidence source: ${assessment.evidenceSource}`,
    ...(assessment.observations.length ? ['- Observations:', ...assessment.observations.slice(0, 8).map(observationLine)] : []),
    `- Completeness: ${assessment.completeness}${assessment.completeness === 'incomplete' ? ' — absence of overlap is not established' : ''}`,
    `- ${assessment.summary.slice(0, 500)}`,
  ]
  const requiredTail = [
    ownershipLine,
    `  Basis: ${assessment.ownership.basis.slice(0, 300)}`,
    `- Parallel work allowed: ${assessment.parallelAllowed ? 'yes' : 'no'}`,
    `- Completion criteria: ${(assessment.completionCriteria ?? 'not recorded').slice(0, 300)}`,
    `- Verification requirement: ${(assessment.verificationRequirement ?? 'not recorded').slice(0, 300)}`,
    `- Evidence freshness: engineering PR snapshot ${assessment.freshness.generatedAt ?? 'unrecorded'}${assessment.freshness.ageHours === null ? '' : ` (${assessment.freshness.ageHours} h old)`} · ${assessment.freshness.state}. This is a periodic snapshot, not live repository state; revalidate before execution.`,
    '- This check is advisory. It does not execute, assign, approve, save or verify work.',
  ]
  const lines: string[] = [...requiredHead]
  // The tail is appended last; reserve its length explicitly instead of counting
  // it twice. This keeps room for references before optional reasons.
  let used = requiredHead.join('\n').length + 1

  function fillSection(title: string, items: string[], reserve = 100): void {
    if (!items.length) return
    const header = `- ${title}:`
    // Reserve the notice that may be needed when only some entries fit.
    const noticeReserve = items.length > 1 ? 120 : 0
    const room = MAX - used - reserve - noticeReserve
    if (room < header.length + 8) {
      // A whole section can fail to fit; say so instead of disappearing.
      const notice = `- ${title}: ${items.length} entr${items.length === 1 ? 'y' : 'ies'} omitted to respect the handoff size bound; nothing was silently reclassified.`
      const clipped = notice.slice(0, Math.max(0, room - 1))
      if (clipped.length > 4) { lines.push(clipped); used += clipped.length + 1 }
      return
    }
    const section: string[] = [header]
    let sectionUsed = header.length + 1
    let shown = 0
    for (const item of items) {
      const line = `  - ${item}`
      if (sectionUsed + line.length + 1 > room) break
      section.push(line)
      sectionUsed += line.length + 1
      shown += 1
    }
    if (shown === 0) {
      section.push(`  - (${items.length} entr${items.length === 1 ? 'y' : 'ies'} omitted to respect the handoff size bound; nothing was silently reclassified)`)
      sectionUsed += section[section.length - 1].length + 1
    } else if (shown < items.length) {
      const notice = `  - (${items.length - shown} more omitted to respect the handoff size bound; nothing was silently reclassified)`
      section.push(notice)
      sectionUsed += notice.length + 1
    }
    lines.push(...section)
    used += sectionUsed + 1
  }

  // Optional context first, then required missing-input disclosure with its own
  // reserved room, then the fixed tail. Order is chosen so information needed to
  // interpret the assessment can never be displaced by optional reasons.
  const tailLength = requiredTail.join('\n').length + 1
  const missingReserve = 480
  // References (stable identities) are reserved before optional narrative.
  fillSection('References', assessment.references.slice(0, 12).map(handoffReferenceLine), tailLength + missingReserve)
  fillSection('Reasons', assessment.reasons.slice(0, 12).map(reason => reason.text.slice(0, 400)), tailLength + missingReserve)
  if (assessment.missing.length === 0) {
    lines.push('- Missing or unresolved: none recorded.')
  } else {
    fillSection('Missing or unresolved', assessment.missing.slice(0, 12).map(item => item.slice(0, 400)), tailLength)
    if (!lines.some(line => line.startsWith('- Missing or unresolved:'))) {
      // Even with no room for entries, the disclosure must exist.
      lines.push(`- Missing or unresolved: ${assessment.missing.length} item(s) omitted from this bounded handoff.`)
    }
  }
  lines.push(...requiredTail)
  return lines.join('\n')
}
