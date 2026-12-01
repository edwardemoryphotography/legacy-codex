import { describe, expect, it } from 'vitest'
import { priorCompletionNotice, priorCompletions, suppliedStepConsumed, type CompletedAction } from './suppliedStepConsumption'

// Protocol fixtures for the consumption rule only: dates and titles shaped
// like a real ledger, not real rows or evidence of any outcome.
const step = { missionId: 'm1', move: 'Outline the first work block based on your note: add uploads', suggestedAt: '2026-10-27T21:07:03Z' }
const done = (id: string, createdAt: string, updatedAt: string, title = step.move, missionId = 'm1'): CompletedAction =>
  ({ id, missionId, title, createdAt, updatedAt })

describe('suggested step consumption', () => {
  it('is consumed once an action saved from it after the suggestion is done', () => {
    expect(suppliedStepConsumed(step, [done('a1', '2026-10-27T21:08:24Z', '2026-11-01T05:37:32Z')])).toBe(true)
    // Whitespace differences in a saved title do not hide the match.
    expect(suppliedStepConsumed(step, [done('a1', '2026-10-27T21:08:24Z', '2026-11-01T05:37:32Z', step.move.replace(' based', '\nbased'))])).toBe(true)
  })
  it('is not consumed by an open action, another mission, other work, or a completion that predates it', () => {
    expect(suppliedStepConsumed(step, [])).toBe(false)
    expect(suppliedStepConsumed(step, [done('a1', '2026-10-27T21:08:24Z', '2026-11-01T05:37:32Z', step.move, 'm2')])).toBe(false)
    expect(suppliedStepConsumed(step, [done('a1', '2026-10-27T21:08:24Z', '2026-11-01T05:37:32Z', 'Email the print lab')])).toBe(false)
    // Supplied again after an earlier completion: a new request, offered again.
    expect(suppliedStepConsumed({ ...step, suggestedAt: '2026-11-05T00:00:00Z' }, [done('a1', '2026-10-27T21:08:24Z', '2026-11-01T05:37:32Z')])).toBe(false)
  })
  it('is consumed when the suggestion replaced an older action row in place and that row is done', () => {
    // replaceSavedActionAtomic retitles an existing TODO row and keeps its created_at.
    expect(suppliedStepConsumed(step, [done('a0', '2026-10-20T00:00:00Z', '2026-11-01T05:37:32Z')])).toBe(true)
  })
  it('discloses earlier completions of the step that is open again, without completing it', () => {
    const open = { id: 'a3', missionId: 'm1', title: step.move }
    const prior = priorCompletions(open, [
      done('a1', '2026-10-27T21:08:24Z', '2026-11-01T05:37:32Z'),
      done('a2', '2026-11-01T05:37:40Z', '2026-11-02T09:31:19Z'),
      done('a3', '2026-11-02T16:05:51Z', '2026-12-01T01:21:29Z'),
    ])
    expect(prior.map(action => action.id)).toEqual(['a2', 'a1'])
    expect(priorCompletionNotice(prior)).toContain('2 times before (latest Nov 2)')
    expect(priorCompletionNotice([])).toBeNull()
  })
})
