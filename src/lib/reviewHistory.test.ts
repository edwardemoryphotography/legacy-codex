import { describe, expect, it } from 'vitest'
import { historicalOutcome, historicalReview } from './reviewHistory'

describe('historical review', () => {
  it('retains a saved proposal after expiry without making it actionable', () => {
    const result = historicalReview(JSON.stringify({ missionId: 'm', reviewedAt: '2020-01-01T00:00:00Z', finishLine: 'goal', operation: 'next step', sourceIds: ['s'], sources: [{ id: 's', label: 'note' }] }), 'm')
    expect(result).toEqual({ reviewedAt: '2020-01-01T00:00:00Z', finishLine: 'goal', operation: 'next step', sources: [{ id: 's', label: 'note' }] })
  })
  it('shows the question a clarify review asked, never "No move proposed"', () => {
    const saved = { missionId: 'm', reviewedAt: '2026-12-22T19:14:40Z', finishLine: 'goal', operation: null, decision: 'clarify', clarification: 'Is this step finished?', tier: 'routine', sourceIds: [], sources: [] }
    const result = historicalReview(JSON.stringify(saved), 'm')!
    expect(result).toMatchObject({ decision: 'clarify', clarification: 'Is this step finished?', tier: 'routine' })
    expect(historicalOutcome(result)).toBe('It asked a question instead of proposing a move: Is this step finished?')
  })
  it('names a resume, and keeps "No move proposed" for older rows that say nothing more', () => {
    const base = { reviewedAt: '2020-01-01T00:00:00Z', finishLine: 'goal', operation: null, sources: [] }
    expect(historicalOutcome({ ...base, decision: 'resume', operation: 'Draft the page' })).toBe('It recommended resuming a step you had saved: Draft the page')
    expect(historicalOutcome({ ...base, decision: 'resume' })).toBe('It recommended resuming a step you had saved.')
    expect(historicalOutcome(base)).toBe('Proposed next move: No move proposed')
    expect(historicalOutcome({ ...base, decision: 'clarify' })).toBe('Proposed next move: No move proposed')
  })
  it('rejects another mission or malformed data', () => {
    expect(historicalReview('{', 'm')).toBeNull()
    expect(historicalReview(JSON.stringify({ missionId: 'other' }), 'm')).toBeNull()
  })
})
