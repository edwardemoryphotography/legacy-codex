/**
 * Pre-execution coordination check.
 *
 * Before a task becomes a handoff or a saved commitment, assemble what the
 * repository and the owner's records already establish about the intended work:
 * an existing open commitment, a merged/open/closed pull request for the same
 * stable reference, a mission blocker, or unavailable context. The result is an
 * advisory disposition plus stable references. It is not a task database, not a
 * second evidence store, and not proof that work was or was not done.
 *
 * Grounding rules:
 * - Only stable references (PR number, action id, mission id) influence a
 *   non-default disposition. Semantic similarity alone never proves duplication
 *   and never blocks legitimate parallel work.
 * - A merged PR is engineering progress, not mission completion.
 * - Ownership is explicit only when an action/PR identity is referenced; a
 *   guessed agent assignment is always reported as inferred/unknown.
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
  state: CoordinationPrState
  title?: string
  url?: string
  headSha?: string | null
  mergeCommitSha?: string | null
  mergedAt?: string | null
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
}

export type CoordinationDisposition =
  | 'proceed'
  | 'continue_existing'
  | 'coordinate_overlap'
  | 'reconcile_overlap'
  | 'wait_for_dependency'
  | 'request_approval'
  | 'already_completed'
  | 'insufficient_evidence'

export type CoordinationReference = {
  kind: 'pull_request' | 'action' | 'mission'
  id: string
  label: string
  url?: string
}

export type CoordinationReason = { code: string; text: string }

export type CoordinationAssessment = {
  disposition: CoordinationDisposition
  summary: string
  reasons: CoordinationReason[]
  references: CoordinationReference[]
  /** True only when the referenced PR is merged; still not proof of mission completion. */
  engineeringProgressOnly: boolean
  /** Legitimate parallel work remains possible when no stable identity overlaps. */
  parallelAllowed: boolean
  ownership: { state: 'explicit' | 'inferred' | 'unknown'; basis: string }
  missing: string[]
  completionCriteria: string | null
  verificationRequirement: string | null
}

const PR_REFERENCE = /(?:pr\s*#?|#)\s*(\d{1,6})\b/gi

/** Stable identities the person explicitly named. No topic inference. */
export function extractCoordinationReferences(intent: string): { prNumbers: number[]; actionIds: string[] } {
  const prNumbers: number[] = []
  for (const match of intent.matchAll(PR_REFERENCE)) {
    const value = Number(match[1])
    if (Number.isInteger(value) && value > 0 && !prNumbers.includes(value)) prNumbers.push(value)
  }
  const actionIds = [...new Set([...intent.matchAll(/action:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi)].map(match => match[1]))]
  return { prNumbers, actionIds: actionIds.map(id => id.toLowerCase()) }
}

function prLabel(pr: CoordinationPr): string {
  return `PR #${pr.number}${pr.state ? ` (${pr.state})` : ''}`
}

function handoffReferenceLine(reference: CoordinationReference): string {
  return `- ${reference.label}${reference.url ? ` · ${reference.url}` : ''}`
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

  const matchedPrs = refs.prNumbers
    .map(number => prs.find(pr => pr.number === number))
    .filter((pr): pr is CoordinationPr => Boolean(pr))
  const matchedActions = refs.actionIds
    .map(id => actions.find(action => action.id.toLowerCase() === id))
    .filter((action): action is CoordinationAction => Boolean(action))

  for (const pr of matchedPrs) {
    references.push({ kind: 'pull_request', id: `github-pr:${pr.number}`, label: prLabel(pr), ...(pr.url ? { url: pr.url } : {}) })
  }
  for (const action of matchedActions) {
    references.push({ kind: 'action', id: `action:${action.id}`, label: `${action.title.slice(0, 120)} (${action.status})` })
  }
  if (input.mission) references.push({ kind: 'mission', id: `mission:${input.mission.id}`, label: input.mission.title.slice(0, 120) })

  // Missing or failed reads stay explicit. They never become "nothing exists".
  if (input.actionsStatus === 'loading' || input.evidenceStatus === 'loading') missing.push('Existing work is still loading; the overlap check is incomplete.')
  if (input.actionsStatus === 'unavailable') missing.push('Saved actions could not be read; duplicate commitments may exist.')
  if (input.evidenceStatus === 'unavailable') missing.push('Evidence could not be read; this is not the same as no evidence.')
  if (input.prsStatus === 'loading') missing.push('Engineering PR evidence is still loading; overlap may be missed.')
  if (input.prsStatus === 'unavailable') missing.push('Engineering PR evidence could not be read; an existing implementation may be missed.')
  if (input.prsStatus === 'ready' && !input.prsGeneratedAt) missing.push('Engineering PR snapshot age is unrecorded; freshness cannot be established.')
  if (typeof input.prsAgeHours === 'number' && input.prsAgeHours > 24) missing.push(`Engineering PR snapshot is stale (${Math.round(input.prsAgeHours)} hours old); newer PRs may be missing.`)

  const unresolvedPrRefs = refs.prNumbers.filter(number => !matchedPrs.some(pr => pr.number === number))
  const unresolvedActionRefs = refs.actionIds.filter(id => !matchedActions.some(action => action.id.toLowerCase() === id))
  for (const number of unresolvedPrRefs) missing.push(`PR #${number} was named but is not present in the engineering evidence read.`)
  for (const id of unresolvedActionRefs) missing.push(`Action ${id} was named but is not in this mission's saved actions.`)

  let disposition: CoordinationDisposition = 'proceed'
  let summary = 'No overlapping stable reference was found. This authorises nothing and verifies nothing; the handoff below still needs the person to start the work.'
  let parallelAllowed = true
  let engineeringProgressOnly = false
  let ownership: CoordinationAssessment['ownership'] = { state: 'unknown', basis: 'No action identity or explicit assignee was supplied.' }

  const merged = matchedPrs.filter(pr => pr.state === 'merged')
  const active = matchedPrs.filter(pr => pr.state === 'open' || pr.state === 'draft' || pr.state === 'unmerged')
  const closed = matchedPrs.filter(pr => pr.state === 'closed')

  if (merged.length > 0) {
    disposition = 'already_completed'
    parallelAllowed = false
    engineeringProgressOnly = true
    summary = `The named change appears merged in engineering evidence (${merged.map(prLabel).join(', ')}). A merged PR is progress, not proof that the mission outcome was reached — verify the outcome before creating new work.`
    reasons.push({ code: 'merged_pull_request', text: `${merged.map(prLabel).join(', ')} recorded as merged; do not duplicate that change without a specific reason.` })
    ownership = { state: 'unknown', basis: 'Engineering evidence records PR state, not agent ownership of follow-up work.' }
  } else if (active.length > 0) {
    disposition = 'coordinate_overlap'
    parallelAllowed = false
    summary = `The named change already has active work (${active.map(prLabel).join(', ')}). Continue or coordinate with that work instead of starting a competing implementation.`
    reasons.push({ code: 'active_pull_request', text: `${active.map(prLabel).join(', ')} is not merged; the intended outcome may still be in progress.` })
    ownership = { state: 'inferred', basis: 'PR state is recorded; the acting intelligence is not recorded in this evidence.' }
  } else if (closed.length > 0) {
    disposition = 'reconcile_overlap'
    parallelAllowed = false
    summary = `The named change was closed without merging (${closed.map(prLabel).join(', ')}). Reconcile why it stopped before rebuilding the same work.`
    reasons.push({ code: 'closed_pull_request', text: `${closed.map(prLabel).join(', ')} is closed unmerged.` })
  } else if (input.mission?.blocker?.trim()) {
    disposition = 'wait_for_dependency'
    summary = 'The mission records a blocker. Clear or explicitly override it before starting implementation.'
    reasons.push({ code: 'mission_blocker', text: input.mission.blocker.trim().slice(0, 500) })
  } else if (input.mission && !['primary', 'secondary'].includes(input.mission.state ?? '')) {
    disposition = 'request_approval'
    summary = 'The mission is not active. Explicitly reactivate it before assigning new implementation work.'
    reasons.push({ code: 'inactive_mission', text: `Mission state is ${input.mission.state ?? 'unknown'}.` })
  } else if (missing.some(item => item.includes('could not be read'))) {
    disposition = 'insufficient_evidence'
    summary = 'A required read failed, so the absence of overlapping work cannot be established. Retry the read before treating this as new work.'
    reasons.push({ code: 'read_unavailable', text: missing.filter(item => item.includes('could not be read')).join(' ') })
  }

  const openAction = actions.find(action => action.status !== 'DONE')
  if (openAction) {
    const actionSaid = matchedActions.some(action => action.id === openAction.id)
    const noteMentionsPr = typeof openAction.resumeNote === 'string' && matchedPrs.some(pr => openAction.resumeNote!.includes(`#${pr.number}`))
    if (actionSaid || noteMentionsPr) {
      disposition = 'continue_existing'
      parallelAllowed = false
      summary = `An unfinished saved commitment already carries this work (${openAction.title.slice(0, 140)}). Continue it instead of opening a parallel task.`
      reasons.push({ code: 'unfinished_commitment', text: `Saved action ${openAction.id} is ${openAction.status}; its saved starting point already references this work.` })
      ownership = { state: 'explicit', basis: 'The owner saved this commitment and its handoff note.' }
      if (!references.some(reference => reference.kind === 'action' && reference.id === `action:${openAction.id}`)) {
        references.push({ kind: 'action', id: `action:${openAction.id}`, label: `${openAction.title.slice(0, 120)} (${openAction.status})` })
      }
    } else if (disposition === 'proceed') {
      reasons.push({ code: 'unrelated_open_commitment', text: `An unfinished commitment exists for this mission (${openAction.title.slice(0, 120)}), but it does not reference this task. Parallel work remains allowed; check it before saving another action.` })
    }
  }

  if (refs.prNumbers.length === 0 && refs.actionIds.length === 0) {
    reasons.push({ code: 'no_stable_reference', text: 'No PR number or action identity was named. Topic/file similarity is not proof of duplicate work, so this check did not block parallel work.' })
  }
  if (!completionCriteria) missing.push('No recorded finish condition; completion cannot be independently judged.')
  if (!verificationRequirement) missing.push('No recorded evidence requirement; verification expectations are unspecified.')

  return {
    disposition,
    summary,
    reasons,
    references,
    engineeringProgressOnly,
    parallelAllowed,
    ownership,
    missing: [...new Set(missing)],
    completionCriteria,
    verificationRequirement,
  }
}

/** The durable part of the handoff. Stable references only; no invented state. */
export function coordinationHandoffBlock(assessment: CoordinationAssessment): string {
  const lines = [
    'Coordination check (pre-execution, advisory):',
    `- Disposition: ${assessment.disposition.replaceAll('_', ' ')}`,
    `- ${assessment.summary}`,
    ...(assessment.reasons.length ? ['- Reasons:', ...assessment.reasons.map(reason => `  - ${reason.text}`)] : []),
    ...(assessment.references.length ? ['- References:', ...assessment.references.map(handoffReferenceLine)] : ['- References: none resolved.']),
    `- Ownership: ${assessment.ownership.state} — ${assessment.ownership.basis}`,
    `- Parallel work allowed: ${assessment.parallelAllowed ? 'yes' : 'no'}`,
    `- Completion criteria: ${assessment.completionCriteria ?? 'not recorded'}`,
    `- Verification requirement: ${assessment.verificationRequirement ?? 'not recorded'}`,
    ...(assessment.missing.length ? ['- Missing or unresolved:', ...assessment.missing.map(item => `  - ${item}`)] : []),
    '- Evidence freshness: engineering PR state is a snapshot, not live repository state; a stale read means newer work may be missing.',
    '- This check is advisory. It does not execute, assign, approve, save or verify work.',
  ]
  return lines.join('\n')
}
