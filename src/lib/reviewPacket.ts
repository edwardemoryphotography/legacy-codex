import type { EvidenceReceipt, ProjectSource } from './projectReview'
import { ENGINEERING_EVIDENCE_SOURCE_ID } from './engineeringEvidence'

// A whole confirmed lesson record (rule, conditions, exceptions, mechanism and
// source references) must fit, or a default review can never apply any real
// lesson: at 900, every confirmed lesson in production was dropped (Nov 2026).
export const ECONOMY_LESSON_CHARS = 3_000
export const NAMED_PR_SOURCE = 'evidence:requested-pull-requests'

/**
 * Economy packet compaction. Keeps every source kind but bounds how many and
 * how much text each contributes. It never invents, rewrites or reorders
 * evidence: the same downstream validation runs against exactly these sources.
 */
export function compactEvidenceSources(sources: ProjectSource[], budget = 12_000): { sources: ProjectSource[]; droppedLessons: number } {
  const limits: Partial<Record<ProjectSource['kind'], { count: number; chars: number }>> = {
    mission: { count: 1, chars: 2_600 }, commitment: { count: 2, chars: 1_200 },
    correction: { count: 3, chars: 1_400 }, evidence: { count: 3, chars: 1_200 },
    lesson: { count: 2, chars: ECONOMY_LESSON_CHARS }, human_note: { count: 2, chars: 1_200 },
    repository: { count: 1, chars: 800 },
  }
  const used: Record<string, number> = {}
  const out: ProjectSource[] = []
  let total = 0
  let droppedLessons = 0
  for (const source of sources) {
    const limit = limits[source.kind]
    if (!limit) continue
    const seen = used[source.kind] ?? 0
    if (seen >= limit.count) continue
    const remaining = budget - total
    if (remaining <= 200) break
    // A lesson's JSON carries its conditions, exceptions and provenance as one
    // unit. Truncating it detaches the rule from what makes it safe, so it is
    // omitted whole (and reported) instead of cut.
    if (source.kind === 'lesson' && source.text.length > Math.min(limit.chars, remaining)) {
      droppedLessons += 1
      continue
    }
    // The engineering digest is one disclosure (header, PR states, SHAs, limits).
    // A cut-off digest would read as complete, so it is omitted whole; the
    // route reports the omission when its ID is absent from the packet.
    if ((source.id === ENGINEERING_EVIDENCE_SOURCE_ID || source.id === NAMED_PR_SOURCE) && source.text.length > Math.min(limit.chars, remaining)) continue
    const text = source.text.slice(0, Math.min(limit.chars, remaining))
    used[source.kind] = seen + 1
    total += text.length
    out.push({ ...source, text, truncated: Boolean(source.truncated || text.length < source.text.length) })
  }
  return { sources: out, droppedLessons }
}

// Only identities and disposition are retained for omitted material. Never
// copy private source contents into the receipt or operational logs.
export function inspectReviewPacket(context: {
  sources: ProjectSource[]
  inventory?: Pick<ProjectSource, 'id' | 'kind'>[]
  summary?: EvidenceReceipt['summary']
  ruleId?: string
}, packet: ProjectSource[]): EvidenceReceipt {
  const supplied = new Map(packet.map(source => [source.id, source]))
  const loaded = new Set(context.sources.map(source => source.id))
  const sources = (context.inventory ?? context.sources).map(({ id, kind }) => {
    const sent = supplied.get(id)
    const state = sent ? (sent.truncated ? 'excerpt' : 'included')
      : loaded.has(id) ? 'Economy limit' : 'context limit'
    return { id, kind, state }
  })
  const receipt: EvidenceReceipt = { sources, ruleId: context.ruleId }
  if (!context.summary) return receipt
  const digest = supplied.get(ENGINEERING_EVIDENCE_SOURCE_ID)
  const supplement = supplied.get(NAMED_PR_SOURCE)
  const requested = context.summary.requested.map(({ key, state }) => {
    if (state === 'included' && (!digest || digest.truncated)) return { key, state: 'digest omitted' }
    if (['omitted by summary limit', 'outside recent window'].includes(state) && supplement && !supplement.truncated) return { key, state: 'recovered' }
    return { key, state }
  })
  receipt.summary = { ...context.summary, requested }
  if (context.ruleId) {
    const missing = requested.filter(item => !['included', 'recovered'].includes(item.state))
    if (missing.length) {
      receipt.blocked = 'Check current GitHub evidence before comparing moves. ' +
        missing.map(item => item.key + ' (' + item.state + ')').join(', ') +
        '. Refresh the snapshot or narrow the current task to the relevant PRs.'
    } else if (!supplied.has('lesson:' + context.ruleId)) {
      receipt.blocked = 'The confirmed evidence rule did not fit intact. Check the lesson and its source limits.'
    }
  }
  return receipt
}

// Keep the exact same other excerpts, even if removing this one intervention
// would free space. No prompt, response or cache entry from the other arm.
export function evidenceControl(receipt: EvidenceReceipt, packet: ProjectSource[]) {
  if (receipt.blocked || !receipt.ruleId || !receipt.summary?.requested.some(item => item.state === 'recovered')) return null
  const withheld = ['lesson:' + receipt.ruleId, NAMED_PR_SOURCE]
  if (!withheld.every(id => packet.some(source => source.id === id && !source.truncated))) return null
  return { withheld, sources: packet.filter(source => !withheld.includes(source.id)) }
}
