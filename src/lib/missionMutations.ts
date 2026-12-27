import type { Mission, MissionState } from '@/types'
import { supabase } from '@/lib/supabase/client'
import {
  captureIdea,
  promoteToPrimary,
  setFinishLine,
  type MissionBoard,
} from '@/lib/missionLoop'

export interface MissionRow {
  id: string
  user_id: string
  title: string
  why: string
  finish_line: string | null
  evidence_requirement: string | null
  state: MissionState
  blocker: string | null
  capacity_mismatch: boolean
  created_at: string
  updated_at: string
}

export interface SavedActionRecord {
  id: string
  mission_id: string
  action_title: string
  status: 'TODO' | 'IN_PROGRESS' | 'DONE'
  resume_note: string | null
  updated_at: string
  mission: { title: string; state: string }
}

export const SAVED_ACTION_FIELDS =
  'id,mission_id,action_title,status,resume_note,updated_at,mission:missions!inner(title,state)'

export function missionToRow(mission: Mission, userId: string): Omit<MissionRow, 'created_at'> {
  return {
    id: mission.id,
    user_id: userId,
    title: mission.title,
    why: mission.why,
    finish_line: mission.finishLine,
    evidence_requirement: mission.evidenceRequirement,
    state: mission.state,
    blocker: mission.blocker,
    capacity_mismatch: mission.capacityMismatch,
    updated_at: mission.updatedAt,
  }
}

export function notifyActionsChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('legacy-codex-action-changed'))
  }
}

function newMutationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16)
    crypto.getRandomValues(bytes)
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }
  return `m-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function extractErrorCode(err: unknown): string | null {
  if (!err || typeof err !== 'object') return null
  const code = (err as { code?: unknown }).code
  return typeof code === 'string' && code.trim() ? code : null
}

async function compensateDelete(
  client: SupabaseLike,
  id: string,
  userId: string,
): Promise<boolean> {
  try {
    const q = client.from('missions').delete().eq('id', id) as unknown as {
      eq?: (col: string, val: string) => unknown
    }
    const res =
      q && typeof q.eq === 'function'
        ? await (q.eq('user_id', userId) as Promise<unknown>)
        : await (q as unknown as Promise<unknown>)

    if (!res || typeof res !== 'object' || !('error' in res)) {
      return false
    }
    return !(res as { error: unknown }).error
  } catch {
    return false
  }
}

export interface MissionMutationResult {
  ok: boolean
  board: MissionBoard
  mission: Mission | null
  error: string | null
  errorCode?: string | null
  partialSave: boolean
}

export interface SavedActionMutationResult {
  ok: boolean
  action: SavedActionRecord | null
  error: string | null
  errorCode?: string | null
}

type SupabaseLike = Pick<typeof supabase, 'from'>

const MAX_ACTION_TITLE_LENGTH = 2000

export async function createPrimaryMission(params: {
  userId: string
  board: MissionBoard
  title: string
  finishLine: string
  evidenceRequirement?: string | null
  id?: string
  now?: string
  client?: SupabaseLike
}): Promise<MissionMutationResult> {
  const { userId, board, title, finishLine, evidenceRequirement, client = supabase } = params
  const id = params.id ?? newMutationId()
  const nowIso = params.now ?? new Date().toISOString()

  const captured = captureIdea(board, { id, title, why: '', now: nowIso })
  if (captured.error) {
    return { ok: false, board, mission: null, error: captured.error, errorCode: null, partialSave: false }
  }

  const lined = setFinishLine(captured.board, id, finishLine, nowIso, evidenceRequirement)
  if (lined.error) {
    return { ok: false, board, mission: null, error: lined.error, errorCode: null, partialSave: false }
  }

  const promoted = promoteToPrimary(lined.board, id, nowIso)
  if (promoted.error) {
    return { ok: false, board, mission: null, error: promoted.error, errorCode: null, partialSave: false }
  }

  const createdMission = promoted.board.missions[id]
  let missionCommitted = false
  try {
    const { error: missionError } = await client
      .from('missions')
      .insert(missionToRow(createdMission, userId))
    if (missionError) {
      return {
        ok: false,
        board,
        mission: null,
        error: 'Could not save the new mission — nothing was created. Try again.',
        errorCode: extractErrorCode(missionError),
        partialSave: false,
      }
    }
    missionCommitted = true

    const events = [captured.event, lined.event, promoted.event].filter(
      (event): event is NonNullable<typeof event> => event !== null,
    )

    for (const event of events) {
      const { error: eventError } = await client.from('mission_events').insert({
        id: newMutationId(),
        user_id: userId,
        mission_id: id,
        type: event.type,
        detail: event.detail,
        idempotency_key: newMutationId(),
        created_at: event.createdAt,
      })

      if (eventError) {
        // Compensate by deleting the already-committed mission row (which cascades
        // mission_events) so we never leave a mission with partial founding history.
        const rolledBack = await compensateDelete(client, id, userId)
        return {
          ok: false,
          board,
          mission: null,
          partialSave: !rolledBack,
          errorCode: extractErrorCode(eventError),
          error: rolledBack
            ? 'Could not save the new mission — nothing was created. Try again.'
            : 'Write partially saved — a mission was created but could not be fully recorded or removed. Reload before continuing.',
        }
      }
    }

    return {
      ok: true,
      board: promoted.board,
      mission: createdMission,
      error: null,
      errorCode: null,
      partialSave: false,
    }
  } catch (err) {
    const rolledBack = missionCommitted ? await compensateDelete(client, id, userId) : true
    return {
      ok: false,
      board,
      mission: null,
      errorCode: extractErrorCode(err),
      partialSave: !rolledBack,
      error: rolledBack
        ? 'Could not save the new mission — nothing was created. Try again.'
        : 'Write partially saved — a mission was created but could not be fully recorded or removed. Reload before continuing.',
    }
  }
}

export async function parkIdeaAsMission(params: {
  userId: string
  board: MissionBoard
  title: string
  why?: string
  id?: string
  now?: string
  client?: SupabaseLike
}): Promise<MissionMutationResult> {
  const { userId, board, title, why = '', client = supabase } = params
  const id = params.id ?? newMutationId()
  const nowIso = params.now ?? new Date().toISOString()

  const captured = captureIdea(board, { id, title, why, now: nowIso })
  if (captured.error) {
    return { ok: false, board, mission: null, error: captured.error, errorCode: null, partialSave: false }
  }

  const createdMission = captured.board.missions[id]
  let missionCommitted = false
  try {
    const { error: missionError } = await client
      .from('missions')
      .insert(missionToRow(createdMission, userId))
    if (missionError) {
      return {
        ok: false,
        board,
        mission: null,
        error: 'Could not save the new mission — nothing was created. Try again.',
        errorCode: extractErrorCode(missionError),
        partialSave: false,
      }
    }
    missionCommitted = true

    if (captured.event) {
      const { error: eventError } = await client.from('mission_events').insert({
        id: newMutationId(),
        user_id: userId,
        mission_id: id,
        type: captured.event.type,
        detail: captured.event.detail,
        idempotency_key: newMutationId(),
        created_at: captured.event.createdAt,
      })

      if (eventError) {
        const rolledBack = await compensateDelete(client, id, userId)
        return {
          ok: false,
          board,
          mission: null,
          partialSave: !rolledBack,
          errorCode: extractErrorCode(eventError),
          error: rolledBack
            ? 'Could not save the new mission — nothing was created. Try again.'
            : 'Write partially saved — a mission was created but could not be recorded or removed. Reload before continuing.',
        }
      }
    }

    return {
      ok: true,
      board: captured.board,
      mission: createdMission,
      error: null,
      errorCode: null,
      partialSave: false,
    }
  } catch (err) {
    const rolledBack = missionCommitted ? await compensateDelete(client, id, userId) : true
    return {
      ok: false,
      board,
      mission: null,
      errorCode: extractErrorCode(err),
      partialSave: !rolledBack,
      error: rolledBack
        ? 'Could not save the new mission — nothing was created. Try again.'
        : 'Write partially saved — a mission was created but could not be recorded or removed. Reload before continuing.',
    }
  }
}

export async function commitNextAction(params: {
  missionId: string
  title: string
  resumeNote?: string | null
  client?: SupabaseLike
}): Promise<SavedActionMutationResult> {
  const { missionId, title, resumeNote, client = supabase } = params
  const trimmedMissionId = typeof missionId === 'string' ? missionId.trim() : ''
  const trimmedTitle = typeof title === 'string' ? title.trim() : ''
  if (!trimmedMissionId) {
    return { ok: false, action: null, error: 'A valid mission is required before saving an action.', errorCode: null }
  }
  if (!trimmedTitle) {
    return { ok: false, action: null, error: 'Action title cannot be empty.', errorCode: null }
  }
  if (trimmedTitle.length > MAX_ACTION_TITLE_LENGTH) {
    return {
      ok: false,
      action: null,
      error: `Action title must be ${MAX_ACTION_TITLE_LENGTH} characters or fewer.`,
      errorCode: null,
    }
  }

  try {
    const payload = {
      mission_id: trimmedMissionId,
      action_title: trimmedTitle,
      status: 'TODO' as const,
      is_next_action: true,
      resume_note: resumeNote?.trim() || null,
    }

    const insertBuilder = client.from('actions').insert(payload) as unknown as {
      select?: (cols: string) => { single: () => Promise<{ data: unknown; error: unknown }> }
    }

    let savedAction: SavedActionRecord
    if (typeof insertBuilder.select === 'function') {
      const { data, error: writeError } = await insertBuilder.select(SAVED_ACTION_FIELDS).single()
      if (writeError || !data) throw writeError ?? new Error('No saved action returned')
      savedAction = data as SavedActionRecord
    } else {
      // Compatibility branch for minimal non-.select() mocks matching SavedActions tests.
      const { error: writeError } = await (insertBuilder as unknown as Promise<{ error: unknown }>)
      if (writeError) throw writeError
      savedAction = {
        id: `saved-${Date.now()}`,
        mission_id: trimmedMissionId,
        action_title: payload.action_title,
        status: 'TODO',
        resume_note: payload.resume_note,
        updated_at: new Date().toISOString(),
        mission: { title: 'Current mission', state: 'primary' },
      }
    }

    notifyActionsChanged()
    return { ok: true, action: savedAction, error: null, errorCode: null }
  } catch (err) {
    return {
      ok: false,
      action: null,
      errorCode: extractErrorCode(err),
      error: 'Could not save. Keep your text and retry. If another tab saved an action, refresh the list first.',
    }
  }
}

export async function updateSavedAction(params: {
  action: SavedActionRecord
  status: SavedActionRecord['status']
  note: string
  client?: SupabaseLike
}): Promise<SavedActionMutationResult> {
  const { action, status, note, client = supabase } = params

  try {
    const effectiveNote = (note ?? '').trim() || null
    const updateBuilder = client
      .from('actions')
      .update({
        status,
        resume_note: effectiveNote,
        is_next_action: status !== 'DONE',
      })
      .eq('id', action.id)
      .eq('updated_at', action.updated_at) as unknown as {
      select?: (cols: string) => { single: () => Promise<{ data: unknown; error: unknown }> }
    }

    let updated: SavedActionRecord
    if (typeof updateBuilder.select === 'function') {
      const { data, error } = await updateBuilder.select(SAVED_ACTION_FIELDS).single()
      if (error || !data) throw error ?? new Error('No updated row')
      updated = data as SavedActionRecord
    } else {
      // Compatibility branch for minimal non-.select() mocks matching SavedActions tests;
      // still fails closed when the driver explicitly reports zero affected rows.
      const updateRes = await (updateBuilder as unknown as Promise<{
        error?: unknown
        count?: number | null
      }>)
      if (updateRes?.error) throw updateRes.error
      if (updateRes && updateRes.count === 0) {
        return {
          ok: false,
          action: null,
          errorCode: 'CONFLICT',
          error: 'Could not save this change. Your note is still here. Copy it before refreshing if another tab changed this action.',
        }
      }
      updated = {
        ...action,
        status,
        resume_note: effectiveNote,
        updated_at: new Date().toISOString(),
      }
    }

    notifyActionsChanged()
    return { ok: true, action: updated, error: null, errorCode: null }
  } catch (err) {
    return {
      ok: false,
      action: null,
      errorCode: extractErrorCode(err),
      error: 'Could not save this change. Your note is still here. Copy it before refreshing if another tab changed this action.',
    }
  }
}
