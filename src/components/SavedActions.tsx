'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppData } from './AppDataContext'
import { supabase } from '@/lib/supabase/client'
import { connectMissionSession } from '@/lib/supabase/missionSession'
import { ActionBtn, Input, Textarea } from '@/components/ui'
import type { RoutedActionDraft } from './TaskRouter'
import { savedActionDisplay } from '@/lib/savedActionDisplay'
import SafeMarkdown, { hasMarkdownSyntax } from '@/components/SafeMarkdown'

export interface SavedOpenActionSnapshot {
  id: string
  missionId: string
  title: string
  status: 'TODO' | 'IN_PROGRESS'
  resumeNote: string | null
  updatedAt?: string | null
}

type SavedAction = {
  id: string
  mission_id: string
  action_title: string
  status: 'TODO' | 'IN_PROGRESS' | 'DONE'
  resume_note: string | null
  updated_at: string
  mission: { title: string; state: string }
}

const fields = 'id,mission_id,action_title,status,resume_note,updated_at,mission:missions!inner(title,state)'

// Lets the coordination check refresh its saved-commitment read in place. The
// event carries no content; the reader re-queries this account's rows.
function notifyActionsChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('legacy-codex-action-changed'))
}

export default function SavedActions({
  missionId,
  suggestedTitle,
  suggestedNote,
  resumeDraft,
  routedDraft,
  revision = 0,
  onActiveChange,
  onActionSnapshot,
}: {
  missionId?: string
  /** The recommendation the person just accepted, if any. Seeds the
   *  composer once so the saved action can use the same words. Never
   *  written for them — saving stays an explicit commitment. */
  suggestedTitle?: string | null
  suggestedNote?: string | null
  resumeDraft?: { actionId: string; note: string } | null
  /** Explicitly prepared handoff, not a background recommendation. Saved
   *  into the existing action's resume_note only with the matching title. */
  routedDraft?: RoutedActionDraft | null
  /** Incremented when a parent action handler writes directly to `actions`. */
  revision?: number
  onActiveChange?: (missionId: string, active: boolean) => void
  onActionSnapshot?: (missionId: string, openAction: SavedOpenActionSnapshot | null) => void
}) {
  const [actions, setActions] = useState<SavedAction[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [titleTouched, setTitleTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const savingRef = useRef(false)
  const onActionSnapshotRef = useRef(onActionSnapshot)
  useEffect(() => {
    onActionSnapshotRef.current = onActionSnapshot
  }, [onActionSnapshot])

  const load = useCallback(async (cancelled: () => boolean = () => false) => {
    try {
      await connectMissionSession()
      let query = supabase.from('actions').select(fields).not('mission_id', 'is', null).order('updated_at', { ascending: false })
      if (missionId) query = query.eq('mission_id', missionId)
      const { data, error: readError } = await query
      if (readError) throw readError
      if (!cancelled()) {
        const saved = (data ?? []) as unknown as SavedAction[]
        setActions(saved); setError('')
      }
    } catch {
      if (!cancelled()) setError('Could not read your saved actions. Your work has not been changed.')
    } finally {
      if (!cancelled()) setLoading(false)
    }
  }, [missionId])

  const hasOpenAction = actions.some(action => action.status !== 'DONE')
  useEffect(() => {
    if (missionId && !loading && !error) {
      onActiveChange?.(missionId, hasOpenAction)
      const open = actions.find(action => action.status !== 'DONE') ?? null
      onActionSnapshotRef.current?.(
        missionId,
        open
          ? {
              id: open.id,
              missionId: open.mission_id,
              title: open.action_title,
              status: open.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'TODO',
              resumeNote: open.resume_note,
              updatedAt: open.updated_at,
            }
          : null,
      )
    }
  // A changed note/status must also invalidate a cached project review,
  // even when the number of open commitments did not change.
  }, [missionId, loading, error, hasOpenAction, actions, onActiveChange])

  useEffect(() => {
    if (routedDraft || !suggestedTitle || titleTouched) return
    // Seeding the composer from an accepted recommendation is a reaction to
    // that prop, not a render-time derivation — the field stays editable.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTitle(suggestedTitle)
  }, [suggestedTitle, titleTouched, routedDraft])

  useEffect(() => {
    if (!routedDraft) return
    // Preparing a route is an explicit request to seed this composer.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTitle(routedDraft.task)
    setTitleTouched(false)
  }, [routedDraft])

  useEffect(() => {
    let cancelled = false
    // The connection and reads are asynchronous; no state is set on setup.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(() => cancelled)
    return () => { cancelled = true }
  }, [load, revision])

  async function saveAction() {
    const trimmedTitle = title.trim()
    if (!missionId || !trimmedTitle || saving || savingRef.current) return
    savingRef.current = true
    setSaving(true); setNotice('')
    try {
      const payload = {
        mission_id: missionId,
        action_title: trimmedTitle,
        status: 'TODO' as const,
        is_next_action: true,
        resume_note: routedDraft?.missionId === missionId && trimmedTitle === routedDraft.task ? routedDraft.note
          : suggestedTitle === trimmedTitle ? suggestedNote ?? null : null,
      }
      const insertBuilder = supabase.from('actions').insert(payload) as unknown as {
        select?: (cols: string) => { single: () => Promise<{ data: unknown; error: unknown }> }
      }
      if (typeof insertBuilder.select === 'function') {
        const { data, error: writeError } = await insertBuilder.select(fields).single()
        if (writeError || !data) throw writeError ?? new Error('No saved action returned')
        setActions(previous => [data as unknown as SavedAction, ...previous])
      } else {
        const { error: writeError } = await (insertBuilder as unknown as Promise<{ error: unknown }>)
        if (writeError) throw writeError
        const fallbackRow: SavedAction = {
          id: `saved-${Date.now()}`,
          mission_id: missionId,
          action_title: payload.action_title,
          status: 'TODO',
          resume_note: payload.resume_note,
          updated_at: new Date().toISOString(),
          mission: { title: 'Current mission', state: 'primary' },
        }
        setActions(previous => [fallbackRow, ...previous])
        notifyActionsChanged()
      }
      setTitle(''); setNotice('Next action saved. It will be here when you return.')
    } catch {
      setNotice('Could not save. Keep your text and retry. If another tab saved an action, refresh the list first.')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const openActions = actions.filter(action => action.status !== 'DONE')
  const doneActions = actions.filter(action => action.status === 'DONE')
  return (
    <section className="commitment-panel" id="saved-action" aria-label="Saved next actions">
      <p className="commitment-kicker">Saved commitment</p>
      {missionId ? <h3>The action you can return to</h3> : <h2>Pick up where you left off</h2>}
      <p className="commitment-lead">
        {missionId
          ? 'This is a saved commitment, not a new prediction. The note is the starting point you left yourself. It stays with this action and does not become a system recommendation.'
          : 'These are commitments you saved, not new predictions. Each note is the starting point you left yourself.'}
      </p>
      {loading ? <p role="status">Reading your saved actions…</p> : error ? (
        <div role="alert"><p>{error}</p><ActionBtn onClick={() => { setLoading(true); void load() }}>Retry saved actions</ActionBtn></div>
      ) : <>
        {openActions.map(action => <ActionCard key={`${action.id}:${action.updated_at}`} action={action} draftNote={resumeDraft?.actionId === action.id ? resumeDraft.note : routedDraft?.missionId === action.mission_id ? routedDraft.note : null} matchesRecommendation={action.action_title === suggestedTitle} onSaved={saved => {
          setActions(previous => previous.map(item => item.id === saved.id ? saved : item))
          notifyActionsChanged()
        }} />)}
        {openActions.length > 0 && routedDraft && <p role="status">An unfinished action is already saved. Copy the prepared handoff into its starting point if it belongs to that action, or finish that action before saving another.</p>}
        {!openActions.length && (missionId ? <div className="space-y-3">
          <p>Name one concrete step you want to take. Saving it is a commitment, not proof that it is done.</p>
          <label htmlFor="saved-action-title">Name the action to save</label>
          {!routedDraft && suggestedNote && title.trim() !== suggestedTitle && <p>The action title changed. This save will not include the earlier draft. Restore the recommended title to keep it, or copy the draft into your new action afterward.</p>}
          {!routedDraft && suggestedNote && title.trim() === suggestedTitle && <details className="route-handoff"><summary>Draft to keep with this action</summary><pre tabIndex={0}>{suggestedNote}</pre></details>}
          <Input id="saved-action-title" value={title} onChange={value => { setTitleTouched(true); setTitle(value) }} placeholder="What will you do next?" />
          {routedDraft && (title.trim() === routedDraft.task ? <details className="route-handoff"><summary>Handoff to save with this action</summary><pre tabIndex={0}>{routedDraft.note}</pre><p>The task and this starting point will be saved together. No tool has run.</p></details> : <p>The action title changed. This save will use your new title without the earlier handoff. Route the revised task to prepare a matching handoff.</p>)}
          <ActionBtn disabled={saving || !title.trim()} onClick={saveAction}>{saving ? 'Saving…' : 'Save next action'}</ActionBtn>
        </div> : <p>No unfinished actions are saved. Choose your next action on the Mission screen.</p>)}
        {doneActions.length > 0 && <details><summary>Actions you marked done ({doneActions.length})</summary>
          {doneActions.map(action => (
            <div key={action.id} className="mt-3 commitment-done">
              <p><SafeMarkdown inline>{action.action_title}</SafeMarkdown></p>
              {action.resume_note ? (
                <SafeMarkdown className="text-sm space-y-1" >{action.resume_note}</SafeMarkdown>
              ) : (
                <p className="text-sm" style={{ color: 'var(--text-dim)' }}>No completion note saved.</p>
              )}
            </div>
          ))}
        </details>}
        <button type="button" className="underline text-sm min-h-[44px]" onClick={() => { setLoading(true); void load() }}>Refresh saved actions</button>
      </>}
      {notice && <p role="status">{notice}</p>}
    </section>
  )
}

function ActionCard({ action, onSaved, matchesRecommendation, draftNote }: { action: SavedAction; onSaved: (action: SavedAction) => void; matchesRecommendation?: boolean; draftNote?: string | null }) {
  const app = useAppData()
  const [localNote, setLocalNote] = useState(action.resume_note ?? '')
  const note = app?.noteDrafts[action.mission_id] ?? localNote
  function setNote(value: string | ((previous: string) => string)) {
    const next = typeof value === 'string' ? value : value(note)
    setLocalNote(next)
    app?.setNoteDraft(action.mission_id, next)
  }
  const [previewNote, setPreviewNote] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const busyRef = useRef(false)
  async function update(status: SavedAction['status'], nextNoteOverride?: string) {
    if (busy || busyRef.current) return
    busyRef.current = true
    setBusy(true); setMessage('')
    const effectiveNote = (nextNoteOverride ?? note).trim() || null
    try {
      const updateBuilder = supabase.from('actions').update({
        status, resume_note: effectiveNote, is_next_action: status !== 'DONE',
      }).eq('id', action.id).eq('updated_at', action.updated_at) as unknown as {
        select?: (cols: string) => { single: () => Promise<{ data: unknown; error: unknown }> }
      }
      if (typeof updateBuilder.select === 'function') {
        const { data, error } = await updateBuilder.select(fields).single()
        if (error || !data) throw error ?? new Error('No updated row')
        onSaved(data as unknown as SavedAction)
      } else {
        const { error } = await (updateBuilder as unknown as Promise<{ error: unknown }>)
        if (error) throw error
        onSaved({
          ...action,
          status,
          resume_note: effectiveNote,
          updated_at: new Date().toISOString(),
        })
      }
    } catch {
      setMessage('Could not save this change. Your note is still here. Copy it before refreshing if another tab changed this action.')
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }
  const readable = savedActionDisplay(action.action_title, action.mission.title)
  const noteHasMarkdown = hasMarkdownSyntax(note)
  return <article id={`saved-action-${action.id}`} tabIndex={-1} className="commitment-card">
    <p className="commitment-meta">{action.mission.title} · {action.status === 'IN_PROGRESS' ? 'In progress' : 'Ready to resume'}{action.mission.state !== 'primary' ? ` · Mission ${action.mission.state}` : ''}</p>
    <h4 className="commitment-title"><SafeMarkdown inline>{readable.heading}</SafeMarkdown></h4>
    {readable.fromNote && <p className="commitment-lead">From your note: <SafeMarkdown inline>{readable.fromNote}</SafeMarkdown></p>}
    {readable.original && <details className="route-handoff"><summary>Original saved wording</summary><SafeMarkdown>{readable.original}</SafeMarkdown></details>}
    {matchesRecommendation && <p className="commitment-same">Same words as the recommendation you accepted.</p>}
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={`resume-${action.id}`}>Starting point</label>
      {noteHasMarkdown && (
        <button type="button" className="underline text-xs" aria-expanded={previewNote} onClick={() => setPreviewNote(open => !open)}>
          {previewNote ? 'Hide formatted note' : 'Read formatted note'}
        </button>
      )}
    </div>
    {previewNote && noteHasMarkdown && (
      <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm space-y-1" aria-label="Formatted saved note">
        <SafeMarkdown>{note}</SafeMarkdown>
      </div>
    )}
    {draftNote && !note.includes(draftNote) && <div className="space-y-2"><p>A revised draft is available for this action.</p><div className="flex flex-wrap gap-2"><ActionBtn disabled={busy} onClick={() => setNote(previous => `${previous}${previous.trim() ? '\n\n' : ''}${draftNote}`)}>Add draft to starting point</ActionBtn><ActionBtn disabled={busy} onClick={() => {
      const combined = `${note}${note.trim() ? '\n\n' : ''}${draftNote}`
      setNote(combined)
      void update(action.status, combined)
    }}>Save draft to starting point</ActionBtn></div><p>Add it to edit first, or save it directly to this action.</p></div>}
    <Textarea id={`resume-${action.id}`} value={note} onChange={setNote} rows={3} placeholder="Where did you stop? What should you do when you return?" />
    <div className="flex flex-wrap gap-3">
      {action.status !== 'IN_PROGRESS' && <ActionBtn disabled={busy} onClick={() => update('IN_PROGRESS')}>Start / resume</ActionBtn>}
      <ActionBtn disabled={busy} onClick={() => update(action.status)}>Save note</ActionBtn>
      {action.status === 'IN_PROGRESS' && <ActionBtn disabled={busy || !note.trim()} onClick={() => update('TODO')}>Save & pause</ActionBtn>}
      <ActionBtn disabled={busy || !note.trim()} onClick={() => update('DONE')}>Mark done with note</ActionBtn>
    </div>
    <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Marking this done records your report; it does not verify the mission’s finish line.</p>
    {busy && <p role="status">Saving…</p>}
    {message && <p role="alert">{message}</p>}
  </article>
}
