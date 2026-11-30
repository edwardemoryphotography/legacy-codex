import { describe, expect, it } from 'vitest'
import type { ProjectSource } from './projectReview'
import { compactEvidenceSources, ECONOMY_LESSON_CHARS } from './reviewPacket'
import { HISTORICAL_LESSON_CANDIDATES, reviewCandidateSources } from './historicalLessonCandidates'
import { INCIDENT_CANDIDATES } from './incidentCandidates'

function source(kind: ProjectSource['kind'], id: string, length: number): ProjectSource {
  return { id, kind, label: id, status: 'supplied', text: 'x'.repeat(length), truncated: false }
}

describe('compactEvidenceSources', () => {
  it('bounds counts and total size, and drops an oversized lesson whole', () => {
    const sources: ProjectSource[] = [
      source('mission', 'm', 5_000),
      source('commitment', 'c1', 3_000), source('commitment', 'c2', 3_000), source('commitment', 'c3', 3_000),
      source('correction', 'k', 3_000), source('evidence', 'e', 3_000), source('lesson', 'l', ECONOMY_LESSON_CHARS + 1),
      source('human_note', 'n', 3_000), source('repository', 'r', 3_000),
    ]
    const { sources: out, droppedLessons } = compactEvidenceSources(sources, 12_000)
    expect(droppedLessons).toBe(1)
    const kinds = new Set(out.map(item => item.kind))
    expect(kinds).toEqual(new Set(['mission', 'commitment', 'correction', 'evidence', 'human_note', 'repository']))
    expect(out.filter(item => item.kind === 'commitment').length).toBe(2)
    expect(out.reduce((sum, item) => sum + item.text.length, 0)).toBeLessThanOrEqual(12_000)
    expect(out[0]?.text.length).toBeLessThan(5_000)
  })

  // Inputs are the repository's actual reviewable candidates, stored in the
  // shape /api/delta-lessons writes and wrapped as projectReviewServer does.
  // Software-correctness check only: it says nothing about any review's quality.
  it('delivers every real confirmable lesson whole behind a full target packet', () => {
    const records = [...HISTORICAL_LESSON_CANDIDATES.map(c => ({ c, mechanism: c.record.sharedStructure, rule: c.proposedRule })),
      ...INCIDENT_CANDIDATES.map(c => ({ c, mechanism: c.mechanism, rule: c.proposedRule }))]
    expect(records.length).toBeGreaterThan(0)
    for (const { c, mechanism, rule } of records) {
      const sourceRefs = reviewCandidateSources(c)
      const text = JSON.stringify({ rule, whenToApply: c.whenToApply, exceptions: c.exceptions, sourceIds: sourceRefs.map(ref => ref.id),
        origin: 'record' in c ? 'casebook' : 'incident', candidateId: c.id, mechanism,
        id: '00000000-0000-4000-8000-000000000000', scope: 'account', reviewedAt: '2026-11-16T21:23:21.348Z',
        confirmedAt: '2026-11-16T21:23:21.609Z', sourceRefs, originMissionId: null })
      expect(text.length, c.id).toBeLessThanOrEqual(ECONOMY_LESSON_CHARS)
      const lesson: ProjectSource = { id: `lesson:${c.id}`, kind: 'lesson', label: rule, status: 'Human-confirmed operating rule', text, truncated: false }
      const packet = [source('mission', 'm', 5_000), source('commitment', 'a', 3_000),
        source('correction', 'k1', 3_000), source('correction', 'k2', 3_000), source('correction', 'k3', 3_000), lesson]
      const { sources: out, droppedLessons } = compactEvidenceSources(packet)
      expect(droppedLessons, c.id).toBe(0)
      expect(out.find(item => item.id === lesson.id)?.text, c.id).toBe(text)
    }
  })

  it('does not reorder or invent ids', () => {
    const sources = [source('mission', 'a', 100), source('mission', 'b', 100)]
    const { sources: out } = compactEvidenceSources(sources)
    expect(out.map(item => item.id)).toEqual(['a'])
  })
})
