import type { ProjectSource } from './projectReview'
import { ENGINEERING_EVIDENCE_SOURCE_ID } from './engineeringEvidence'

// A whole confirmed lesson record (rule, conditions, exceptions, mechanism and
// source references) must fit, or a default review can never apply any real
// lesson: at 900, every confirmed lesson in production was dropped (Nov 2026).
export const ECONOMY_LESSON_CHARS = 3_000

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
    if (source.id === ENGINEERING_EVIDENCE_SOURCE_ID && source.text.length > Math.min(limit.chars, remaining)) continue
    const text = source.text.slice(0, Math.min(limit.chars, remaining))
    used[source.kind] = seen + 1
    total += text.length
    out.push({ ...source, text, truncated: Boolean(source.truncated || text.length < source.text.length) })
  }
  return { sources: out, droppedLessons }
}
