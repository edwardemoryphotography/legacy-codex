import { describe, it, expect, vi } from 'vitest'
import { EMPTY_BOARD } from '@/lib/missionLoop'
import {
  createPrimaryMission,
  parkIdeaAsMission,
  commitNextAction,
  updateSavedAction,
  type SavedActionRecord,
} from './missionMutations'

function createMockSupabase(overrides: {
  missionInsertError?: unknown
  eventInsertErrors?: Array<unknown>
  missionDeleteError?: unknown
  actionInsertResult?: { data: unknown; error: unknown }
  actionUpdateResult?: { data: unknown; error: unknown }
} = {}) {
  const insertedMissions: unknown[] = []
  const insertedEvents: unknown[] = []
  const deletedMissionIds: string[] = []
  const updatedEqCalls: Array<[string, unknown]> = []
  const updatedPayloads: unknown[] = []
  const insertedActions: unknown[] = []
  let eventCallIndex = 0

  const client = {
    from(table: string) {
      if (table === 'missions') {
        return {
          insert: vi.fn(async (row: unknown) => {
            insertedMissions.push(row)
            return { error: overrides.missionInsertError ?? null }
          }),
          delete: vi.fn(() => ({
            eq: vi.fn(async (_col: string, value: string) => {
              deletedMissionIds.push(value)
              return { error: overrides.missionDeleteError ?? null }
            }),
          })),
        }
      }
      if (table === 'mission_events') {
        return {
          insert: vi.fn(async (row: unknown) => {
            insertedEvents.push(row)
            const err = overrides.eventInsertErrors?.[eventCallIndex] ?? null
            eventCallIndex += 1
            return { error: err }
          }),
        }
      }
      if (table === 'actions') {
        return {
          insert: vi.fn((payload: unknown) => {
            insertedActions.push(payload)
            return {
              select: vi.fn(() => ({
                single: vi.fn(async () =>
                  overrides.actionInsertResult ?? {
                    data: {
                      id: 'action-1',
                      mission_id: (payload as { mission_id: string }).mission_id,
                      action_title: (payload as { action_title: string }).action_title,
                      status: 'TODO',
                      resume_note: (payload as { resume_note: string | null }).resume_note,
                      updated_at: '2026-12-27T00:00:00.000Z',
                      mission: { title: 'Ship M1', state: 'primary' },
                    },
                    error: null,
                  },
                ),
              })),
            }
          }),
          update: vi.fn((payload: unknown) => {
            updatedPayloads.push(payload)
            const chain = {
              eq: vi.fn((col: string, val: unknown) => {
                updatedEqCalls.push([col, val])
                return chain
              }),
              select: vi.fn(() => ({
                single: vi.fn(async () =>
                  overrides.actionUpdateResult ?? {
                    data: {
                      id: 'action-1',
                      mission_id: 'mission-1',
                      action_title: 'Verify tests',
                      status: (payload as { status: SavedActionRecord['status'] }).status,
                      resume_note: (payload as { resume_note: string | null }).resume_note,
                      updated_at: '2026-12-27T01:00:00.000Z',
                      mission: { title: 'Ship M1', state: 'primary' },
                    },
                    error: null,
                  },
                ),
              })),
            }
            return chain
          }),
        }
      }
      throw new Error(`Unexpected table: ${table}`)
    },
  }

  return {
    client: client as unknown as Parameters<typeof createPrimaryMission>[0]['client'],
    insertedMissions,
    insertedEvents,
    deletedMissionIds,
    updatedEqCalls,
    updatedPayloads,
    insertedActions,
  }
}

describe('missionMutations', () => {
  it('createPrimaryMission inserts 1 primary mission and 3 founding events', async () => {
    const mock = createMockSupabase()
    const res = await createPrimaryMission({
      userId: 'user-1',
      board: EMPTY_BOARD,
      id: 'mission-1',
      title: 'Ship Living Aurora',
      finishLine: 'All verification checks pass',
      evidenceRequirement: 'CI green',
      now: '2026-12-27T00:00:00.000Z',
      client: mock.client,
    })

    expect(res.ok).toBe(true)
    expect(res.partialSave).toBe(false)
    expect(res.mission?.state).toBe('primary')
    expect(res.board.missions['mission-1']?.finishLine).toBe('All verification checks pass')
    expect(mock.insertedMissions).toHaveLength(1)
    expect(mock.insertedEvents.map(e => (e as { type: string }).type)).toEqual([
      'captured',
      'finish_line_set',
      'promoted_primary',
    ])
    expect(mock.deletedMissionIds).toHaveLength(0)
  })

  it('createPrimaryMission runs compensating DELETE on mission_events failure', async () => {
    const mock = createMockSupabase({
      eventInsertErrors: [null, new Error('event write failed')],
    })
    const res = await createPrimaryMission({
      userId: 'user-1',
      board: EMPTY_BOARD,
      id: 'mission-rollback',
      title: 'Ship Living Aurora',
      finishLine: 'All checks pass',
      client: mock.client,
    })

    expect(res.ok).toBe(false)
    expect(res.partialSave).toBe(false)
    expect(res.board).toBe(EMPTY_BOARD)
    expect(mock.deletedMissionIds).toEqual(['mission-rollback'])
  })

  it('createPrimaryMission reports partialSave=true when compensating DELETE also fails', async () => {
    const mock = createMockSupabase({
      eventInsertErrors: [new Error('event write failed')],
      missionDeleteError: new Error('delete failed'),
    })
    const res = await createPrimaryMission({
      userId: 'user-1',
      board: EMPTY_BOARD,
      id: 'mission-partial',
      title: 'Ship Living Aurora',
      finishLine: 'All checks pass',
      client: mock.client,
    })

    expect(res.ok).toBe(false)
    expect(res.partialSave).toBe(true)
    expect(res.error).toMatch(/partially saved/i)
    expect(mock.deletedMissionIds).toEqual(['mission-partial'])
  })

  it('parkIdeaAsMission inserts parked mission + captured event and compensates on event failure', async () => {
    const okMock = createMockSupabase()
    const okRes = await parkIdeaAsMission({
      userId: 'user-1',
      board: EMPTY_BOARD,
      id: 'park-1',
      title: 'Explore WebGL2 plumes',
      why: 'Visual polish',
      client: okMock.client,
    })
    expect(okRes.ok).toBe(true)
    expect(okRes.mission?.state).toBe('parked')
    expect(okMock.insertedEvents).toHaveLength(1)

    const failMock = createMockSupabase({
      eventInsertErrors: [new Error('event failed')],
    })
    const failRes = await parkIdeaAsMission({
      userId: 'user-1',
      board: EMPTY_BOARD,
      id: 'park-fail',
      title: 'Explore WebGL2 plumes',
      client: failMock.client,
    })
    expect(failRes.ok).toBe(false)
    expect(failMock.deletedMissionIds).toEqual(['park-fail'])
  })

  it('commitNextAction inserts TODO action and dispatches legacy-codex-action-changed', async () => {
    const mock = createMockSupabase()
    const listener = vi.fn()
    window.addEventListener('legacy-codex-action-changed', listener)

    try {
      const res = await commitNextAction({
        missionId: 'mission-1',
        title: '  Run unit suite  ',
        resumeNote: 'Start with ui.test.tsx',
        client: mock.client,
      })

      expect(res.ok).toBe(true)
      expect(res.action?.action_title).toBe('Run unit suite')
      expect(mock.insertedActions).toEqual([
        {
          mission_id: 'mission-1',
          action_title: 'Run unit suite',
          status: 'TODO',
          is_next_action: true,
          resume_note: 'Start with ui.test.tsx',
        },
      ])
      expect(listener).toHaveBeenCalledTimes(1)
    } finally {
      window.removeEventListener('legacy-codex-action-changed', listener)
    }
  })

  it('updateSavedAction enforces optimistic lock on id + updated_at and dispatches event', async () => {
    const mock = createMockSupabase()
    const listener = vi.fn()
    window.addEventListener('legacy-codex-action-changed', listener)
    const existing: SavedActionRecord = {
      id: 'action-1',
      mission_id: 'mission-1',
      action_title: 'Verify tests',
      status: 'IN_PROGRESS',
      resume_note: 'Draft note',
      updated_at: '2026-12-27T00:00:00.000Z',
      mission: { title: 'Ship M1', state: 'primary' },
    }

    try {
      const res = await updateSavedAction({
        action: existing,
        status: 'DONE',
        note: '  All checks green  ',
        client: mock.client,
      })

      expect(res.ok).toBe(true)
      expect(mock.updatedPayloads).toEqual([
        {
          status: 'DONE',
          resume_note: 'All checks green',
          is_next_action: false,
        },
      ])
      expect(mock.updatedEqCalls).toEqual([
        ['id', 'action-1'],
        ['updated_at', '2026-12-27T00:00:00.000Z'],
      ])
      expect(listener).toHaveBeenCalledTimes(1)
    } finally {
      window.removeEventListener('legacy-codex-action-changed', listener)
    }
  })

  it('updateSavedAction returns conflict error without dispatching event when optimistic lock fails', async () => {
    const mock = createMockSupabase({
      actionUpdateResult: { data: null, error: { code: 'PGRST116' } },
    })
    const listener = vi.fn()
    window.addEventListener('legacy-codex-action-changed', listener)
    const existing: SavedActionRecord = {
      id: 'action-1',
      mission_id: 'mission-1',
      action_title: 'Verify tests',
      status: 'TODO',
      resume_note: null,
      updated_at: '2026-12-27T00:00:00.000Z',
      mission: { title: 'Ship M1', state: 'primary' },
    }

    try {
      const res = await updateSavedAction({
        action: existing,
        status: 'IN_PROGRESS',
        note: 'Keep my note',
        client: mock.client,
      })

      expect(res.ok).toBe(false)
      expect(res.error).toMatch(/Your note is still here/i)
      expect(listener).not.toHaveBeenCalled()
    } finally {
      window.removeEventListener('legacy-codex-action-changed', listener)
    }
  })
})
