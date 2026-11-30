import { parseStructuralBridge, type StructuralBridge, type TransferObservation } from './structuralTransfer'

// Shared transport and validation; all conclusions remain model proposals.
export interface ProjectSource {
  id: string
  label: string
  kind: 'mission' | 'evidence' | 'commitment' | 'human_note' | 'correction' | 'repository' | 'lesson' | 'model_draft'
  status: string
  text: string
  url?: string
  truncated?: boolean
  missionId?: string
  recordedAt?: string
  // originMissionId is the project a rule was learned in, when that is known.
  // Absent or null means unknown; it is never the ledger mission by default.
  lesson?: { scope: 'mission' | 'account'; confirmedAt: string; originMissionId?: string | null }
  // Set from an authenticated canonical action row, never from model text.
  commitment?: { id: string; missionId: string; status: string; actionTitle?: string }
}

export interface ReviewAlternative {
  operation: string
  whyNot: string
  sourceIds: string[]
}

export interface LessonProposal {
  rule: string
  whenToApply: string
  sourceIds: string[]
}

export interface ConfirmedLesson extends LessonProposal {
  id: string
  // Ledger association only: the mission whose mission_events row holds this
  // confirmation. It decides ownership, mission scope and retirement. It is
  // NOT where the rule was learned.
  missionId: string
  // The project this rule was learned in, or null when that is unknown.
  // Set only for a proven Project Review confirmation (workflow key).
  // Casebook, incident, Relay and records without that provenance are null. Never derive
  // this from missionId.
  originMissionId: string | null
  scope: 'mission' | 'account'
  confirmedAt: string
  reviewedAt: string
  sourceRefs: Pick<ProjectSource, 'id' | 'label' | 'status' | 'url'>[]
  // Workflow marker when available; historical sources remain in sourceRefs.
  origin?: 'incident' | 'casebook' | 'project_review'
  candidateId?: string
  mechanism?: string
  exceptions?: string
}

export interface LessonConfirmation {
  missionId: string
  contextKey: string
  rule: string
  whenToApply: string
  scope: 'mission' | 'account'
}

export interface ProjectReview {
  /** Generation provenance: an Economy review must never look like Deep. */
  tier?: 'routine' | 'deep'
  critique?: 'single_pass' | 'independent'
  /** Only facts observed during this execution; absent means unknown. */
  execution?: {
    tier: 'routine' | 'deep'
    /** Static measured policy; deliberately not described as learned routing. */
    selectionPolicy: 'static_measured_v1'
    provider: 'anthropic' | 'gemini' | 'openai'
    model: string
    fallbacks: Array<{ provider: 'anthropic' | 'gemini' | 'openai'; model: string | null; reason: string; skipped?: boolean }>
    draft: { provider: 'anthropic' | 'gemini' | 'openai'; model: string } | null
    critique: { provider: 'anthropic' | 'gemini' | 'openai'; model: string } | null
    elapsedMs: number
    /** The measured interval, stated explicitly so it is never over-read. */
    elapsedBasis: 'after_context_assembly_to_review_built'
  }
  /** Provider/model and execution duration recorded on completion (read-only metadata). */
  provider?: 'anthropic' | 'gemini' | 'openai'
  model?: string
  elapsedMs?: number
  structuralBridge?: StructuralBridge | null
  transferObservation?: TransferObservation
  workDraft?: string | null
  missionId: string
  finishLine: string
  operation: string | null
  decision: 'act' | 'resume' | 'clarify'
  finishWhen: string | null
  clarification: string | null
  resumeActionId: string | null
  alternatives: ReviewAlternative[]
  biggerPicture: string
  why: string
  overlooked: string
  selfCheck: string
  unknowns: string[]
  sourceIds: string[]
  sources: ProjectSource[]
  contextKey: string
  reviewedAt: string
  cached: boolean
  warnings: string[]
  lesson: LessonProposal | null
}

export interface ProjectReviewRequest {
  missionId: string
  finishLine: string
  contextNote?: string
  requestId?: string
  previousReviewKey?: string
  /** Omitted means Deep: an explicit review is a deliberate investigation. */
  tier?: 'routine' | 'deep'
}

export function boundSourceText(text: string, maxChars = 6_000): { text: string; truncated: boolean } {
  return { text: text.slice(0, maxChars), truncated: text.length > maxChars }
}

export function githubFileReference(value: string): { owner: string; repository: string; ref: string; path: string } | null {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.port || url.username || url.password || url.search) return null
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
    const [owner, repository, mode, ref, ...file] = parts
    if (mode !== 'blob' || !/^[\w.-]+$/.test(owner ?? '') || !/^[\w.-]+$/.test(repository ?? '') || !/^[\w.-]+$/.test(ref ?? '') || [owner, repository, ref].some(p => p === '.' || p === '..')) return null
    if (!file.length || file.some(p => !p || p === '.' || p === '..' || p.includes('/') || p.includes('\\'))) return null
    const path = file.join('/')
    if (!/\.(md|txt|json|csv|ts|tsx|js|jsx|py|sql|yml|yaml|html|css)$/i.test(path)) return null
    return { owner, repository, ref, path }
  } catch { return null }
}

export function sourceLinks(text: string): string[] {
  const links = text.match(/https:\/\/github\.com\/[^\s<>"']+/g) ?? []
  return [...new Set(links.map(link => link.replace(/[),.;]+$/, '').replace(/#.*$/, '')).filter(link => githubFileReference(link)))].slice(0, 2)
}

export function parseLessonProposal(value: unknown, sources: Pick<ProjectSource, 'id'>[]): LessonProposal | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const row = value as Record<string, unknown>
  if (typeof row.rule !== 'string' || !row.rule.trim() || row.rule.length > 1_000 ||
      typeof row.whenToApply !== 'string' || !row.whenToApply.trim() || row.whenToApply.length > 500) return null
  const available = new Set(sources.map(s => s.id))
  if (!Array.isArray(row.sourceIds) || !row.sourceIds.length || row.sourceIds.length > 12 ||
      !row.sourceIds.every(id => typeof id === 'string' && available.has(id))) return null
  return { rule: row.rule.trim(), whenToApply: row.whenToApply.trim(), sourceIds: [...new Set(row.sourceIds as string[])] }
}

const COMMON_WORDS = new Set('about after again also before could current done every from have into just legacy codex mission more next other project review same should still system that their them then there these they this through using want what when where which with work would your'.split(' '))

export function contextTerms(text: string): string[] {
  return [...new Set((text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter(term => !COMMON_WORDS.has(term)))].slice(0, 120)
}

export function relatedProjectSignal(targetText: string, candidate: { id: string; title: string; why?: string; finish_line?: string | null }): { score: number; reason: string } {
  if (targetText.includes(candidate.id)) return { score: 100, reason: 'Explicit project reference in the saved context.' }
  const terms = new Set(contextTerms(targetText))
  const shared = contextTerms(`${candidate.title} ${candidate.why ?? ''} ${candidate.finish_line ?? ''}`).filter(term => terms.has(term))
  return { score: shared.length, reason: shared.length ? `Shared context terms: ${shared.slice(0, 8).join(', ')}. Relationship is a hypothesis to check.` : 'No supported relationship signal.' }
}

export type ReviewProposal = Pick<ProjectReview, 'structuralBridge' | 'workDraft' | 'operation' | 'decision' | 'finishWhen' | 'clarification' | 'resumeActionId' | 'alternatives' | 'biggerPicture' | 'why' | 'overlooked' | 'selfCheck' | 'unknowns' | 'sourceIds' | 'lesson'>

export function parseProjectReview(raw: string, sources: ProjectSource[], missionId: string, onReject?: (reason: string) => void): ReviewProposal | null {
  // Emit only fixed reason codes; never provider output, source IDs, or private titles.
  const reject = (reason: string): null => { onReject?.(reason); return null }
  try {
    const value: unknown = JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim())
    if (!value || typeof value !== 'object' || Array.isArray(value)) return reject('response_shape')
    const row = value as Record<string, unknown>
    if (row.workDraft != null && (typeof row.workDraft !== 'string' || !row.workDraft.trim() || row.workDraft.length > 6_000)) return reject('work_draft')
    const text = (key: string) => typeof row[key] === 'string' && (row[key] as string).trim() && (row[key] as string).length <= 1_000
    if (!['biggerPicture', 'why', 'overlooked', 'selfCheck'].every(text) || (row.why as string).length > 500) return reject('explanation_fields')
    if (!Array.isArray(row.unknowns) || row.unknowns.length > 6 || !row.unknowns.every(x => typeof x === 'string' && x.length <= 500)) return reject('unknowns')
    const available = new Set(sources.map(s => s.id))
    if (!Array.isArray(row.sourceIds) || !row.sourceIds.length || row.sourceIds.length > 12 || !row.sourceIds.every(id => typeof id === 'string' && available.has(id))) return reject('source_ids')
    if (!row.sourceIds.includes(`mission:${missionId}`)) return reject('target_source')
    const shortText = (value: unknown, limit: number) => typeof value === 'string' && Boolean(value.trim()) && value.length <= limit
    if (!['act', 'resume', 'clarify'].includes(row.decision as string)) return reject('decision')
    let operation: string | null = null
    if (row.decision === 'clarify') {
      if (row.operation !== null || row.finishWhen !== null || row.resumeActionId !== null || !shortText(row.clarification, 300)) return reject('clarification_contract')
    } else {
      if (!shortText(row.finishWhen, 300) || row.clarification !== null) return reject('finish_condition')
      if (row.decision === 'act') {
        if (!shortText(row.operation, 240) || row.resumeActionId !== null) return reject('new_operation_contract')
        operation = (row.operation as string).trim()
      } else {
        const action = sources.find(source => source.kind === 'commitment' && source.id === `action:${row.resumeActionId}`)
        if (!action?.commitment || action.commitment.id !== row.resumeActionId || action.commitment.missionId !== missionId ||
            !['TODO', 'IN_PROGRESS'].includes(action.commitment.status) || !row.sourceIds.includes(action.id)) return reject('resume_identity')
        // Resolve the display title from the authenticated action, not model text.
        // An exact legacy operation is accepted for compatibility, but a different
        // operation cannot relabel the saved work. New proposals send null.
        const title = action.commitment.actionTitle
        if (typeof title !== 'string' || !shortText(title, 2_000)) return reject('resume_title_unavailable')
        operation = title.trim()
        if (row.operation !== null && (typeof row.operation !== 'string' || row.operation.trim() !== operation)) return reject('resume_title_mismatch')
      }
    }
    if (!Array.isArray(row.alternatives) || row.alternatives.length > 2) return reject('alternatives_count')
    const canonicalOperation = operation
    const alternatives: ReviewAlternative[] = []
    for (const item of row.alternatives) {
      if (!item || typeof item !== 'object' || !shortText(item.operation, 240) || !shortText(item.whyNot, 500) ||
          !Array.isArray(item.sourceIds) || !item.sourceIds.length || item.sourceIds.length > 12 ||
          !item.sourceIds.every((id: unknown) => typeof id === 'string' && available.has(id))) return reject('alternative_fields')
      const operation = item.operation.trim()
      if (operation.toLowerCase() === canonicalOperation?.toLowerCase() ||
          alternatives.some(alternative => alternative.operation.toLowerCase() === operation.toLowerCase())) return reject('duplicate_alternative')
      alternatives.push({ operation, whyNot: item.whyNot.trim(), sourceIds: [...new Set(item.sourceIds as string[])] })
    }
    const lesson = row.lesson == null ? null : parseLessonProposal(row.lesson, sources)
    if (row.lesson != null && !lesson) return reject('lesson_proposal')
    const structuralBridge = row.structuralBridge == null ? null : parseStructuralBridge(row.structuralBridge, sources, missionId)
    if (row.structuralBridge != null && (!structuralBridge ||
        ![structuralBridge.priorSourceId, structuralBridge.currentSourceId, ...(structuralBridge.lessonSourceId ? [structuralBridge.lessonSourceId] : [])].every(id => (row.sourceIds as string[]).includes(id)))) return reject('structural_bridge')
    return {
      structuralBridge,
      workDraft: typeof row.workDraft === 'string' ? row.workDraft.trim() : null,
      operation: canonicalOperation,
      decision: row.decision as ReviewProposal['decision'],
      finishWhen: row.finishWhen === null ? null : (row.finishWhen as string).trim(),
      clarification: row.clarification === null ? null : (row.clarification as string).trim(),
      resumeActionId: row.resumeActionId as string | null, alternatives,
      biggerPicture: (row.biggerPicture as string).trim(), why: (row.why as string).trim(),
      overlooked: (row.overlooked as string).trim(), selfCheck: (row.selfCheck as string).trim(),
      unknowns: row.unknowns as string[], sourceIds: [...new Set(row.sourceIds as string[])],
      lesson,
    }
  } catch { return reject('invalid_json') }
}
