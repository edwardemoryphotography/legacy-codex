'use client'

import { useState } from 'react'
import type { Mission } from '@/types'
import type { OpenAction } from '@/lib/territory'
import { supabase } from '@/lib/supabase/client'
import { connectMissionSession } from '@/lib/supabase/missionSession'
import { captureIdea, EMPTY_BOARD, setFinishLine, promoteToPrimary } from '@/lib/missionLoop'
import { missionToRow } from '@/components/tabs/MissionTab'
import { useAppData, type UndoStep } from '@/components/AppDataContext'
import SafeMarkdown from '@/components/SafeMarkdown'

function newId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `m-${Date.now().toString(36)}`
}

function freshLabel(createdAt?: string | null) {
  if (!createdAt) return 'Not saved yet'
  const age = Date.now() - Date.parse(createdAt)
  if (!Number.isFinite(age)) return 'Saved'
  if (age < 120_000) return 'Just created'
  return `Saved ${new Date(createdAt).toLocaleString()}`
}

export default function NowCommitment({
  mission,
  action,
  actionsRead,
  missionCount,
  onOpenMission,
  onChanged,
  day1Help,
}: {
  mission: Mission | null
  action: OpenAction | null
  actionsRead: 'pending' | 'ok' | 'failed'
  missionCount: number
  onOpenMission: () => void
  onChanged: () => void
  day1Help: boolean
}) {
  const app = useAppData()
  const missionId = mission?.id ?? 'day1'
  const savedNote = action?.resume_note ?? ''
  const draft = app?.noteDrafts[missionId]
  const [localDraft, setLocalDraft] = useState<{ id: string; text: string } | null>(null)
  const [title, setTitle] = useState('')
  const [finish, setFinish] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [localUndo, setLocalUndo] = useState<UndoStep | null>(null)
  const undo = app ? app.undoByMission[missionId] : localUndo
  function setUndo(step: UndoStep | null) {
    if (app) app.rememberUndo(missionId, step)
    else setLocalUndo(step)
  }

  // An empty string is an intentional edit. Only pristine fields follow refetches.
  const note = draft ?? (localDraft?.id === missionId ? localDraft.text : undefined)
    ?? (action ? savedNote : undo?.note ?? '')
  const writeNote = (value: string) => {
    if (app) app.setNoteDraft(missionId, value)
    else setLocalDraft({ id: missionId, text: value })
  }

  async function markDone() {
    if (!action?.updated_at || action.mission_id !== missionId || busy) return
    setBusy(true)
    setMessage('')
    const previous = action.status === 'IN_PROGRESS' ? 'IN_PROGRESS' as const : 'TODO' as const
    const kept = note.trim() || null
    try {
      await connectMissionSession()
      const query = supabase.from('actions').update({
        status: 'DONE',
        resume_note: kept,
        is_next_action: false,
      }).eq('id', action.id).eq('mission_id', missionId).eq('updated_at', action.updated_at)
      const { data, error } = await query.select('id,updated_at').single()
      if (error || !data) throw error ?? new Error('No updated row')
      app?.stepSaved()
      setUndo({ id: action.id, status: previous, note: kept, updatedAt: (data as { updated_at: string }).updated_at })
      window.dispatchEvent(new Event('legacy-codex-action-changed'))
      onChanged()
    } catch {
      setMessage('Could not mark this step done. Your note is still here.')
    } finally {
      setBusy(false)
    }
  }

  async function undoDone() {
    if (!undo || action || busy || actionsRead !== 'ok') return
    setBusy(true)
    setMessage('')
    try {
      const { data, error } = await supabase.from('actions').update({
        status: undo.status,
        resume_note: undo.note,
        is_next_action: true,
      }).eq('id', undo.id).eq('mission_id', missionId).eq('status', 'DONE').eq('updated_at', undo.updatedAt).select('id').single()
      if (error || !data) throw error ?? new Error('Undo failed')
      setUndo(null)
      window.dispatchEvent(new Event('legacy-codex-action-changed'))
      onChanged()
    } catch {
      setMessage('Could not undo. If a new step was saved, finish or replace that step in Missions first. Your note is still here.')
    } finally {
      setBusy(false)
    }
  }

  async function saveNote() {
    if (!action?.updated_at || action.mission_id !== missionId || busy) return
    setBusy(true)
    try {
      const { data, error } = await supabase.from('actions').update({ resume_note: note.trim() || null })
        .eq('id', action.id).eq('mission_id', missionId).eq('updated_at', action.updated_at).select('id').single()
      if (error || !data) throw error ?? new Error('Action changed')
      setMessage('')
      onChanged()
    } catch {
      setMessage('Could not save the note. Your draft is still here.')
    } finally {
      setBusy(false)
    }
  }

  async function createMission() {
    if (missionCount !== 0 || !title.trim() || !finish.trim() || busy) return
    setBusy(true)
    setMessage('')
    try {
      const user = await connectMissionSession()
      const id = newId()
      const now = new Date().toISOString()
      const captured = captureIdea(EMPTY_BOARD, { id, title, now })
      if (captured.error) throw new Error(captured.error)
      const finished = setFinishLine(captured.board, id, finish, now)
      if (finished.error) throw new Error(finished.error)
      const promoted = promoteToPrimary(finished.board, id, now)
      if (promoted.error) throw new Error(promoted.error)
      const missionRow = promoted.board.missions[id]
      const { error } = await supabase.from('missions').insert(missionToRow(missionRow, user.id))
      if (error) throw error
      app?.upsertMissionInTerritory(missionRow)
      // Match Missions' founding event history. The mission is already durable.
      const events = [captured.event, finished.event, promoted.event].flatMap(event => event ? [{
        id: newId(), user_id: user.id, mission_id: id, type: event.type,
        detail: event.detail, idempotency_key: newId(), created_at: event.createdAt,
      }] : [])
      const recorded = await supabase.from('mission_events').insert(events).then(
        (result: { error: unknown }) => !result.error, () => false,
      )
      if (!recorded) app?.reportHistoryFailure(id)
      setTitle('')
      setFinish('')
      onChanged()
    } catch {
      setMessage('Could not save this mission. Your words are still here.')
    } finally {
      setBusy(false)
    }
  }

  if (!mission && missionCount > 0) {
    return <section className="now-commitment" aria-label="Choose a mission">
      <h2>Choose a primary mission</h2>
      <button type="button" className="now-primary" onClick={onOpenMission}>Open Missions</button>
    </section>
  }

  if (!mission) {
    return (
      <section className="now-commitment" aria-label="Name what matters" data-day1="true">
        <p className="now-kicker">Day 1</p>
        <h2>Name what matters</h2>
        <p>Not saved yet</p>
        {day1Help && <p role="status">{title.trim() ? 'Describe the result you could check when you finish.' : 'Name the project or outcome you want to return to.'}</p>}
        <label htmlFor="now-day1-title">What do you want to work on?</label>
        <textarea id="now-day1-title" value={title} onChange={event => setTitle(event.target.value)} rows={2} />
        <label htmlFor="now-day1-finish">How will you know it is done?</label>
        <input id="now-day1-finish" value={finish} onChange={event => setFinish(event.target.value)} />
        <button type="button" className="now-primary" disabled={busy || !title.trim() || !finish.trim()} onClick={() => void createMission()}>Save this mission</button>
        <button type="button" className="now-secondary" onClick={onOpenMission}>Open Missions</button>
        {message && <p role="alert">{message}</p>}
        </section>
    )
  }

  return (
    <section className="now-commitment" aria-label="Active commitment">
      <p className="now-kicker">{mission.state === 'primary' ? 'Primary mission' : mission.state}</p>
      <h2>{mission.title}</h2>
      {app?.historyFailure === mission.id && <p role="alert">Mission saved. Its creation history could not be recorded.</p>}
      <p className="now-meta">{freshLabel(mission.createdAt)}</p>
      {actionsRead === 'failed' && <p role="alert">Your saved step could not be read. Nothing has been changed.</p>}
      {actionsRead === 'pending' && <p role="status">Reading your saved step…</p>}
      {actionsRead === 'ok' && action && <>
        <p className="now-step"><SafeMarkdown inline>{action.action_title}</SafeMarkdown></p>
        <div className="now-actions">
          <button type="button" className="now-primary" disabled={busy || !action.updated_at || undo?.id === action.id} onClick={() => void markDone()}>Mark done</button>
        </div>
      </>}
      {actionsRead === 'ok' && !action && !undo && <p>No next step is saved for this mission yet.</p>}
      {undo && !action && actionsRead === 'ok' && <button type="button" className="now-secondary" disabled={busy} onClick={() => void undoDone()}>Undo</button>}
      {mission.finishLine && <details><summary>Finish line</summary><p>{mission.finishLine}</p></details>}
      <label htmlFor={`now-note-${mission.id}`}>Where I left off</label>
      <textarea id={`now-note-${mission.id}`} value={note} onChange={event => writeNote(event.target.value)} rows={3} />
      {action && <button type="button" className="now-secondary" disabled={busy || !action.updated_at} onClick={() => void saveNote()}>Save note</button>}
      {message && <p role="alert">{message}</p>}
    </section>
  )
}
