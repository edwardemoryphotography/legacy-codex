/** @vitest-environment jsdom */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

type Result = { data: unknown; error: unknown; count?: number }
const h = vi.hoisted(() => ({ reads: [] as { name: string; finish: (result: Result) => void }[] }))

// Each read is named by its table plus the filter that tells it apart, starts
// when awaited (as Supabase's do), and finishes only when the test says so.
vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      let name = table
      const query: Record<string, unknown> = {}
      for (const method of ['select', 'not', 'neq', 'order', 'limit', 'range']) query[method] = () => query
      query.eq = (column: string, value: string) => { if (column === 'status') name = `${table}:${value}`; return query }
      query.in = () => { name = `${table}:links`; return query }
      query.then = (resolve: (result: Result) => void) => { h.reads.push({ name, finish: resolve }) }
      return query
    },
  },
}))
vi.mock('@/lib/supabase/missionSession', () => ({
  connectMissionSession: async () => ({ id: 'u1' }),
  missionConnectionMessage: () => 'Could not connect',
}))
vi.mock('@/components/tabs/MissionTab', () => ({ rowToMission: (row: unknown) => row }))

import { useMissionTerritory } from './useMissionTerritory'

const finish = (name: string, result: Partial<Result> = {}) => act(async () => {
  h.reads.find(read => read.name === name)!.finish({ data: [], error: null, count: 0, ...result })
})

beforeEach(() => { h.reads = [] })
afterEach(cleanup)

it('starts every read at once instead of one after another', async () => {
  renderHook(() => useMissionTerritory({ withEvents: true, withDecisionHistory: true }))
  await waitFor(() => expect(h.reads.map(read => read.name).sort()).toEqual([
    'actions', 'actions:DONE', 'evidence_snapshots', 'mission_events', 'mission_events:links', 'missions',
  ]))
})

it('holds events and links back until completed actions are known, whatever arrives first', async () => {
  const { result } = renderHook(() => useMissionTerritory({ withEvents: true, withDecisionHistory: true }))
  await waitFor(() => expect(h.reads).toHaveLength(6))
  for (const name of ['mission_events', 'mission_events:links', 'evidence_snapshots', 'missions', 'actions']) await finish(name)
  expect(result.current).toMatchObject({ missions: [], actionsRead: 'ok', completedRead: 'pending', eventsRead: 'pending', linksRead: 'pending' })
  await finish('actions:DONE')
  expect(result.current).toMatchObject({ completedRead: 'ok', eventsRead: 'ok', linksRead: 'ok', evidenceRead: 'ok' })
})

it('reports a failed links read as failed and still applies the rest', async () => {
  const { result } = renderHook(() => useMissionTerritory({ withEvents: true }))
  await waitFor(() => expect(h.reads).toHaveLength(6))
  for (const read of [...h.reads]) await finish(read.name, read.name.endsWith('links') ? { data: null, error: { message: 'no' } } : {})
  expect(result.current).toMatchObject({ linksRead: 'failed', eventsRead: 'ok', evidenceRead: 'ok' })
})
