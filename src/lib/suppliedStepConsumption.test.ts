import { describe, expect, it } from 'vitest'
import { priorCompletionNotice, priorCompletions, readCompletedActions, suppliedStepConsumed, type CompletedAction } from './suppliedStepConsumption'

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
    // A matching title does not show where the step came from.
    expect(priorCompletionNotice(prior)).not.toContain('note')
    expect(priorCompletionNotice([])).toBeNull()
  })
})

describe('reading completed actions', () => {
  // A minimal stand-in for the Supabase query chain: pages of real-shaped rows.
  const client = (pages: unknown[][], error: unknown = null) => {
    const ranges: number[][] = []
    const chain = { not: () => chain, eq: () => chain, order: () => chain,
      range: (from: number, to: number) => { ranges.push([from, to]); return Promise.resolve({ data: pages[ranges.length - 1] ?? [], error }) } }
    return { ranges, from: () => ({ select: () => chain }) }
  }
  const row = (id: string, title = 'Unrelated work') =>
    ({ id, mission_id: 'm1', action_title: title, created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z' })

  it('pages past newer unrelated completions, so an older consuming one still counts', async () => {
    const newer = Array.from({ length: 1000 }, (_, index) => row(`n${index}`))
    const reader = client([newer, [row('old', step.move)]])
    const completed = await readCompletedActions(reader)
    expect(reader.ranges).toEqual([[0, 999], [1000, 1999]])
    expect(suppliedStepConsumed(step, completed!)).toBe(true)
  })
  it('reports a failed read as unknown, never as no completions', async () => {
    expect(await readCompletedActions(client([[]], new Error('denied')))).toBeNull()
  })
})
