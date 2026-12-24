import { describe, expect, it } from 'vitest'
import { acceptanceLedger, latestAcceptance } from './nextActionLedger'
import type { CompletedAction } from './suppliedStepConsumption'

// Protocol fixtures for the ledger rule only; dates are shaped like a real
// ledger where an accepted step was finished but still shown as not saved.
const MOVE = 'Outline the first work block'
const accepted = { id: 'e1', mission_id: 'm1', type: 'delta_accepted', detail: JSON.stringify({ move: MOVE }), created_at: '2026-10-28T01:01:41Z' }
const done = (updatedAt: string, over: Partial<CompletedAction> = {}): CompletedAction =>
  ({ id: 'a1', missionId: 'm1', title: MOVE, createdAt: '2026-10-27T21:08:24Z', updatedAt, ...over })
const mission = { id: 'm1', finishLine: 'goal' }

describe('accepted steps that have been finished', () => {
  it('stop standing once the same step is marked done after it was accepted', () => {
    expect(latestAcceptance([accepted], mission)?.move).toBe(MOVE)
    expect(latestAcceptance([accepted], mission, [done('2026-12-22T20:07:45Z')])).toBeNull()
    expect(acceptanceLedger([accepted], [done('2026-12-22T20:07:45Z')])).toEqual({})
  })
  it('still stand when the completion is older, for other work, or for another mission', () => {
    for (const other of [done('2026-10-01T00:00:00Z'), done('2026-12-22T20:07:45Z', { title: 'Something else' }), done('2026-12-22T20:07:45Z', { missionId: 'm2' })]) {
      expect(latestAcceptance([accepted], mission, [other])?.move).toBe(MOVE)
    }
  })
  it('stand again when accepted again after the completion', () => {
    const again = { ...accepted, id: 'e2', created_at: '2026-12-23T00:00:00Z' }
    expect(latestAcceptance([accepted, again], mission, [done('2026-12-22T20:07:45Z')])?.eventId).toBe('e2')
  })
})
