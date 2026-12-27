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
      expect(res.errorCode).toBe('PGRST116')
      expect(listener).not.toHaveBeenCalled()
    } finally {
      window.removeEventListener('legacy-codex-action-changed', listener)
    }
  })

  it('createPrimaryMission runs compensating DELETE with user_id when mission_events.insert rejects', async () => {
    const deleteEqCalls: Array<[string, string]> = []
    const client = {
      from(table: string) {
        if (table === 'missions') {
          return {
            insert: vi.fn(async () => ({ error: null })),
            delete: vi.fn(() => {
              const chain = {
                eq: vi.fn((col: string, val: string) => {
                  deleteEqCalls.push([col, val])
                  if (col === 'id') return chain
                  return Promise.resolve({ error: null })
                }),
              }
              return chain
            }),
          }
        }
        if (table === 'mission_events') {
          return {
            insert: vi.fn(async () => {
              throw { code: '42501', message: 'Network / RLS failure' }
            }),
          }
        }
        throw new Error(`Unexpected table: ${table}`)
      },
    } as unknown as Parameters<typeof createPrimaryMission>[0]['client']

    const res = await createPrimaryMission({
      userId: 'user-42',
      board: EMPTY_BOARD,
      id: 'mission-throw-ev',
      title: 'Ship Living Aurora',
      finishLine: 'All checks pass',
      client,
    })

    expect(res.ok).toBe(false)
    expect(res.partialSave).toBe(false)
    expect(res.errorCode).toBe('42501')
    expect(res.error).not.toMatch(/Network \/ RLS failure/)
    expect(deleteEqCalls).toEqual([
      ['id', 'mission-throw-ev'],
      ['user_id', 'user-42'],
    ])
  })

  it('createPrimaryMission and parkIdeaAsMission report partialSave=true when rollback throws or resolves malformed', async () => {
    const throwingDeleteClient = {
      from(table: string) {
        if (table === 'missions') {
          return {
            insert: vi.fn(async () => ({ error: null })),
            delete: vi.fn(() => ({
              eq: vi.fn(async () => {
                throw new Error('delete crashed')
              }),
            })),
          }
        }
        if (table === 'mission_events') {
          return {
            insert: vi.fn(async () => {
              throw new Error('event crashed')
            }),
          }
        }
        throw new Error(`Unexpected table: ${table}`)
      },
    } as unknown as Parameters<typeof createPrimaryMission>[0]['client']

    const primaryRes = await createPrimaryMission({
      userId: 'user-1',
      board: EMPTY_BOARD,
      id: 'mission-rollback-throw',
      title: 'Ship Living Aurora',
      finishLine: 'All checks pass',
      client: throwingDeleteClient,
    })
    expect(primaryRes.ok).toBe(false)
    expect(primaryRes.partialSave).toBe(true)
    expect(primaryRes.error).toMatch(/partially saved/i)

    const undefinedDeleteClient = {
      from(table: string) {
        if (table === 'missions') {
          return {
            insert: vi.fn(async () => ({ error: null })),
            delete: vi.fn(() => ({
              eq: vi.fn(async () => undefined),
            })),
          }
        }
        if (table === 'mission_events') {
          return {
            insert: vi.fn(async () => ({ error: { code: '42501', message: 'RLS denied' } })),
          }
        }
        throw new Error(`Unexpected table: ${table}`)
      },
    } as unknown as Parameters<typeof parkIdeaAsMission>[0]['client']

    const parkRes = await parkIdeaAsMission({
      userId: 'user-1',
      board: EMPTY_BOARD,
      id: 'park-undefined-del',
      title: 'Investigate rollback',
      client: undefinedDeleteClient,
    })
    expect(parkRes.ok).toBe(false)
    expect(parkRes.partialSave).toBe(true)
    expect(parkRes.errorCode).toBe('42501')
    expect(parkRes.error).toMatch(/partially saved/i)
    expect(parkRes.error).not.toMatch(/RLS denied/)

    const missingErrorKeyClient = {
      from(table: string) {
        if (table === 'missions') {
          return {
            insert: vi.fn(async () => ({ error: null })),
            delete: vi.fn(() => ({
              eq: vi.fn(async () => ({})),
            })),
          }
        }
        if (table === 'mission_events') {
          return {
            insert: vi.fn(async () => ({ error: { code: '42501', message: 'RLS denied' } })),
          }
        }
        throw new Error(`Unexpected table: ${table}`)
      },
    } as unknown as Parameters<typeof createPrimaryMission>[0]['client']

    const malformedRes = await createPrimaryMission({
      userId: 'user-1',
      board: EMPTY_BOARD,
      id: 'mission-missing-error-key',
      title: 'Ship Living Aurora',
      finishLine: 'All checks pass',
      client: missingErrorKeyClient,
    })
    expect(malformedRes.ok).toBe(false)
    expect(malformedRes.partialSave).toBe(true)
    expect(malformedRes.error).toMatch(/partially saved/i)
  })

  it('passes through errorCode 23505 on mission insert conflict without leaking raw DB message', async () => {
    const mock = createMockSupabase({
      missionInsertError: { code: '23505', message: 'duplicate key value violates unique constraint' },
    })
    const res = await createPrimaryMission({
      userId: 'user-1',
      board: EMPTY_BOARD,
      id: 'mission-dup',
      title: 'Ship Living Aurora',
      finishLine: 'All checks pass',
      client: mock.client,
    })

    expect(res.ok).toBe(false)
    expect(res.partialSave).toBe(false)
    expect(res.errorCode).toBe('23505')
    expect(res.error).not.toMatch(/duplicate key/i)
    expect(mock.deletedMissionIds).toHaveLength(0)
  })

  it('commitNextAction rejects whitespace missionId and titles longer than 2000 chars before calling Supabase', async () => {
    const fromSpy = vi.fn()
    const client = { from: fromSpy } as unknown as Parameters<typeof commitNextAction>[0]['client']

    const badMission = await commitNextAction({
      missionId: '   ',
      title: 'Valid title',
      client,
    })
    expect(badMission.ok).toBe(false)
    expect(badMission.error).toMatch(/mission/i)
    expect(fromSpy).not.toHaveBeenCalled()

    const tooLong = await commitNextAction({
      missionId: 'mission-1',
      title: 'a'.repeat(2001),
      client,
    })
    expect(tooLong.ok).toBe(false)
    expect(tooLong.error).toMatch(/2000/)
    expect(fromSpy).not.toHaveBeenCalled()
  })

  it('updateSavedAction handles runtime null note safely without throwing TypeError', async () => {
    const mock = createMockSupabase()
    const existing: SavedActionRecord = {
      id: 'action-1',
      mission_id: 'mission-1',
      action_title: 'Verify tests',
      status: 'TODO',
      resume_note: null,
      updated_at: '2026-12-27T00:00:00.000Z',
      mission: { title: 'Ship M1', state: 'primary' },
    }

    const res = await updateSavedAction({
      action: existing,
      status: 'IN_PROGRESS',
      note: null as unknown as string,
      client: mock.client,
    })

    expect(res.ok).toBe(true)
    expect(mock.updatedPayloads).toEqual([
      {
        status: 'IN_PROGRESS',
        resume_note: null,
        is_next_action: true,
      },
    ])
  })

  it('updateSavedAction returns CONFLICT and does not dispatch event when non-.select() fallback reports count=0', async () => {
    const listener = vi.fn()
    window.addEventListener('legacy-codex-action-changed', listener)
    const client = {
      from: () => ({
        update: () => {
          const thenable = {
            eq: () => thenable,
            then: (resolve: (val: { error: null; count: number }) => unknown) =>
              Promise.resolve({ error: null, count: 0 }).then(resolve),
          }
          return thenable
        },
      }),
    } as unknown as Parameters<typeof updateSavedAction>[0]['client']

    const existing: SavedActionRecord = {
      id: 'action-1',
      mission_id: 'mission-1',
      action_title: 'Verify tests',
      status: 'TODO',
      resume_note: 'Draft',
      updated_at: '2026-12-27T00:00:00.000Z',
      mission: { title: 'Ship M1', state: 'primary' },
    }

    try {
      const res = await updateSavedAction({
        action: existing,
        status: 'DONE',
        note: 'Finished',
        client,
      })

      expect(res.ok).toBe(false)
      expect(res.action).toBeNull()
      expect(res.errorCode).toBe('CONFLICT')
      expect(listener).not.toHaveBeenCalled()
    } finally {
      window.removeEventListener('legacy-codex-action-changed', listener)
    }
  })

  it('generates RFC 4122 v4 UUIDs via crypto.getRandomValues when crypto.randomUUID is unavailable', async () => {
    const originalRandomUUID = Object.getOwnPropertyDescriptor(crypto, 'randomUUID')
    Object.defineProperty(crypto, 'randomUUID', {
      configurable: true,
      value: undefined,
    })

    try {
      const mock = createMockSupabase()
      const res = await parkIdeaAsMission({
        userId: 'user-1',
        board: EMPTY_BOARD,
        title: 'Fallback UUID check',
        client: mock.client,
      })

      expect(res.ok).toBe(true)
      expect(res.mission?.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      )
      expect((mock.insertedEvents[0] as { id: string }).id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      )
    } finally {
      if (originalRandomUUID) {
        Object.defineProperty(crypto, 'randomUUID', originalRandomUUID)
      }
    }
  })
})
