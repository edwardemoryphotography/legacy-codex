'use client'

import { useEffect, useState } from 'react'
import type { Mission } from '@/types'
import type { OpenAction } from '@/lib/territory'
import { supabase } from '@/lib/supabase/client'
import { connectMissionSession } from '@/lib/supabase/missionSession'
import { captureIdea, EMPTY_BOARD, setFinishLine, promoteToPrimary } from '@/lib/missionLoop'
import { missionToRow } from '@/components/tabs/MissionTab'
import { useAppData } from '@/components/AppDataContext'
import SafeMarkdown from '@/components/SafeMarkdown'

function newId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `m-${Date.now().toString(36)}`
}

function freshLabel(createdAt?: string | null) {
  if (!createdAt) return 'Not saved yet'
  const age = Date.now() - Date.parse(createdAt)
  if (!Number.isFinite(age) || age < 120_000) return 'Just created'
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
  const [note, setNote] = useState(draft ?? savedNote)
  const [title, setTitle] = useState('')
  const [finish, setFinish] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [undo, setUndo] = useState<{ id: string; status: 'TODO' | 'IN_PROGRESS'; note: string | null; updatedAt: string } | null>(null)

  useEffect(() => {
    if (draft !== undefined) setNote(draft)
    else setNote(savedNote)
  }, [missionId])

  const writeNote = (value: string) => {
    setNote(value)
    app?.setNoteDraft(missionId, value)
  }

  async function markDone() {
    if (!action || busy) return
    setBusy(true)
    setMessage('')
    const previous = action.status === 'IN_PROGRESS' ? 'IN_PROGRESS' as const : 'TODO' as const
    const kept = note
    try {
      await connectMissionSession()
      const query = supabase.from('actions').update({
        status: 'DONE',
        resume_note: kept.trim() || action.resume_note,
        is_next_action: false,
      }).eq('id', action.id)
      const locked = action.updated_at ? query.eq('updated_at', action.updated_at) : query
      const { data, error } = await locked.select('id,updated_at').single()
      if (error || !data) throw error ?? new Error('No updated row')
      setUndo({ id: action.id, status: previous, note: kept.trim() || action.resume_note, updatedAt: (data as { updated_at: string }).updated_at })
      window.dispatchEvent(new Event('legacy-codex-action-changed'))
      onChanged()
    } catch {
      setMessage('Could not mark this step done. Your note is still here.')
    } finally {
      setBusy(false)
    }
  }

  async function undoDone() {
    if (!undo || busy) return
    setBusy(true)
    setMessage('')
    try {
      const { data, error } = await supabase.from('actions').update({
        status: undo.status,
        resume_note: undo.note,
        is_next_action: true,
      }).eq('id', undo.id).eq('updated_at', undo.updatedAt).select('id').single()
      if (error || !data) throw error ?? new Error('Undo failed')
      setUndo(null)
      setNote(undo.note ?? note)
      window.dispatchEvent(new Event('legacy-codex-action-changed'))
      onChanged()
    } catch {
      setMessage('Could not undo. If a new step was saved, finish or replace that step in Missions first. Your note is still here.')
    } finally {
      setBusy(false)
    }
  }

  async function saveNote() {
    if (!action || busy) return
    setBusy(true)
    try {
      const { error } = await supabase.from('actions').update({ resume_note: note.trim() || null }).eq('id', action.id).eq('updated_at', action.updated_at ?? '')
      if (error) throw error
      onChanged()
    } catch {
      setMessage('Could not save the note. Your draft is still here.')
    } finally {
      setBusy(false)
    }
  }

  async function createMission() {
    if (!title.trim() || !finish.trim() || busy) return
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
      setTitle('')
      setFinish('')
      onChanged()
    } catch {
      setMessage('Could not save this mission. Your words are still here.')
    } finally {
      setBusy(false)
    }
  }

  if (!mission) {
    return (
      <section className="now-commitment" aria-label="Name what matters" data-day1="true">
        <p className="now-kicker">Day 1</p>
        <h2>Name what matters</h2>
        <p>Two fields. Codex keeps the finish line and the next step.</p>
        {day1Help && <p role="status">Stay here and name the work. The orb does not leave setup.</p>}
        <label htmlFor="now-day1-title">What do you want to work on?</label>
        <textarea id="now-day1-title" value={title} onChange={event => setTitle(event.target.value)} rows={2} />
        <label htmlFor="now-day1-finish">How will you know it is done?</label>
        <input id="now-day1-finish" value={finish} onChange={event => setFinish(event.target.value)} />
        <button type="button" className="now-primary" disabled={busy || !title.trim() || !finish.trim()} onClick={() => void createMission()}>Save this mission</button>
        <button type="button" className="now-secondary" onClick={onOpenMission}>Open Missions</button>
        {message && <p role="alert">{message}</p>}
        {missionCount > 0 && <p>You have saved missions. Choose the one to focus on in Missions.</p>}
      </section>
    )
  }

  return (
    <section className="now-commitment" aria-label="Active commitment">
      <p className="now-kicker">{mission.state === 'primary' ? 'Primary mission' : mission.state}</p>
      <h2>{mission.title}</h2>
      <p className="now-meta">{freshLabel(mission.createdAt)}</p>
      {mission.finishLine && <p><strong>Finish line</strong> {mission.finishLine}</p>}
      {actionsRead === 'failed' && <p role="alert">Your saved step could not be read. Nothing has been changed.</p>}
      {actionsRead === 'pending' && <p role="status">Reading your saved step…</p>}
      {actionsRead === 'ok' && action && <>
        <p className="now-step"><SafeMarkdown inline>{action.action_title}</SafeMarkdown></p>
        <div className="now-actions">
          <button type="button" className="now-primary" disabled={busy} onClick={() => void markDone()}>Mark done</button>
          {undo && <button type="button" className="now-secondary" disabled={busy} onClick={() => void undoDone()}>Undo</button>}
        </div>
      </>}
      {actionsRead === 'ok' && !action && !undo && <p>No next step is saved for this mission yet.</p>}
      {undo && !action && <button type="button" className="now-secondary" disabled={busy} onClick={() => void undoDone()}>Undo</button>}
      <label htmlFor={`now-note-${mission.id}`}>Where I left off</label>
      <textarea id={`now-note-${mission.id}`} value={note} onChange={event => writeNote(event.target.value)} rows={3} />
      {action && <button type="button" className="now-secondary" disabled={busy} onClick={() => void saveNote()}>Save note</button>}
      {message && <p role="alert">{message}</p>}
    </section>
  )
}
