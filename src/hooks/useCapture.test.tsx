import { act, renderHook } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { beforeEach, expect, it, vi } from 'vitest'
import { useCapture } from './useCapture'
import { captureInboxKey, readCaptureInbox, writeCaptureInbox } from '@/lib/captureCache'

const db = vi.hoisted(() => ({ limit: vi.fn(), upsert: vi.fn(), del: vi.fn() }))
vi.mock('@/lib/supabase/client', () => ({ supabase: { from: () => ({
  select: () => ({ eq: () => ({ order: () => ({ limit: db.limit }) }) }),
  upsert: db.upsert,
  delete: () => ({ eq: () => ({ eq: db.del, then: (resolve: (value: unknown) => void) => resolve(db.del()) }) }),
}) } }))
const source = { id: 'source', is_anonymous: false } as User
const destination = { id: 'destination', is_anonymous: true } as User
const secret = { id: 'capture-source', text: 'Private source account capture', timestamp: '2026-10-27', suggested: 'general' }

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
  db.limit.mockResolvedValue({ data: [], error: null })
  db.upsert.mockResolvedValue({ error: null })
  db.del.mockResolvedValue({ error: null })
})

it('hides the previous account immediately and cannot force-upload its captures into an empty destination', async () => {
  writeCaptureInbox(source.id, [secret])
  const hook = renderHook(({ user }) => useCapture(user), { initialProps: { user: source } })
  await act(() => hook.result.current.loadCaptures(source.id))
  expect(hook.result.current.inbox).toEqual([secret])
  hook.rerender({ user: destination })
  expect(hook.result.current.inbox).toEqual([])
  await act(() => hook.result.current.loadCaptures(destination.id))
  expect(hook.result.current.inbox).toEqual([])
  await expect(hook.result.current.forceSyncItems([secret])).rejects.toThrow('another account')
  expect(db.upsert).not.toHaveBeenCalled()
  expect(readCaptureInbox(source.id)).toEqual([secret])
  expect(readCaptureInbox(destination.id)).toEqual([])
})

it('does not restore a signed-out account’s captures after a reload into a new anonymous account', async () => {
  writeCaptureInbox(source.id, [secret])
  const hook = renderHook(() => useCapture(destination))
  await act(() => hook.result.current.loadCaptures(destination.id))
  expect(hook.result.current.inbox).toEqual([])
  expect(localStorage.getItem(captureInboxKey(source.id))).toContain(secret.text)
})

it('preserves the same account’s unsynced captures on an empty cloud read', async () => {
  writeCaptureInbox(source.id, [secret])
  const hook = renderHook(() => useCapture(source))
  await act(() => hook.result.current.loadCaptures(source.id))
  expect(hook.result.current.inbox).toEqual([secret])
  expect(hook.result.current.syncedCaptureIds.size).toBe(0)
  await act(() => hook.result.current.forceSyncItems(hook.result.current.inbox))
  expect(db.upsert).toHaveBeenCalledWith([expect.objectContaining({ id: secret.id, user_id: source.id })], expect.anything())
})

it('still saves and syncs a newly captured item under the current account', async () => {
  const hook = renderHook(() => useCapture(source))
  await act(async () => { await hook.result.current.capture('A new code idea') })
  expect(hook.result.current.inbox).toHaveLength(1)
  expect(readCaptureInbox(source.id)[0].text).toBe('A new code idea')
  expect(db.upsert).toHaveBeenCalledWith([expect.objectContaining({ text: 'A new code idea', user_id: source.id })], expect.anything())
})

it('keeps failed-read local data scoped to its original account', async () => {
  writeCaptureInbox(source.id, [secret])
  db.limit.mockResolvedValue({ data: null, error: new Error('offline') })
  const hook = renderHook(() => useCapture(source))
  await act(async () => { await expect(hook.result.current.loadCaptures(source.id)).rejects.toThrow('offline') })
  expect(hook.result.current.inbox).toEqual([secret])
})

it('edits a capture verbatim under the same account and syncs it to Supabase', async () => {
  writeCaptureInbox(source.id, [secret])
  const hook = renderHook(() => useCapture(source))
  await act(() => hook.result.current.loadCaptures(source.id))
  const editedMarkdown = '# Notes\n\n| Col A | Col B |\n| --- | --- |\n| 1 | 2 |'
  let result: { ok: boolean; synced: boolean } | undefined
  await act(async () => { result = await hook.result.current.updateItem(secret.id, editedMarkdown) })
  expect(result).toEqual({ ok: true, synced: true })
  expect(readCaptureInbox(source.id)[0].text).toBe(editedMarkdown)
  expect(db.upsert).toHaveBeenCalledWith(
    [expect.objectContaining({ id: secret.id, user_id: source.id, text: editedMarkdown })],
    expect.anything(),
  )
})

it('keeps an edit that failed to sync when the cloud inbox is reloaded, then clears the marker once synced', async () => {
  writeCaptureInbox(source.id, [secret])
  db.limit.mockResolvedValue({ data: [{ id: secret.id, text: secret.text, created_at: secret.timestamp, tags: ['general'] }], error: null })
  const first = renderHook(() => useCapture(source))
  await act(() => first.result.current.loadCaptures(source.id))
  db.upsert.mockResolvedValueOnce({ error: new Error('offline') })
  await act(async () => { await first.result.current.updateItem(secret.id, 'Edited while offline') })
  first.unmount()

  const reopened = renderHook(() => useCapture(source))
  await act(() => reopened.result.current.loadCaptures(source.id))
  expect(reopened.result.current.inbox.find(item => item.id === secret.id)?.text).toBe('Edited while offline')
  expect(reopened.result.current.syncedCaptureIds.has(secret.id)).toBe(false)

  await act(() => reopened.result.current.forceSyncItems(reopened.result.current.inbox))
  expect(db.upsert).toHaveBeenLastCalledWith([expect.objectContaining({ id: secret.id, text: 'Edited while offline' })], expect.anything())
  expect(readCaptureInbox(source.id).find(item => item.id === secret.id)?.pendingSync).toBeUndefined()
})

it('does not let an older sync in another tab overwrite a newer pending edit', async () => {
  writeCaptureInbox(source.id, [secret])
  const tabA = renderHook(() => useCapture(source))
  const tabB = renderHook(() => useCapture(source))
  let finishA!: (value: { error: null }) => void
  db.upsert.mockReturnValueOnce(new Promise(resolve => { finishA = resolve }))
  let pendingA!: Promise<unknown>
  act(() => { pendingA = tabA.result.current.updateItem(secret.id, 'Edit from tab A') })
  db.upsert.mockResolvedValueOnce({ error: new Error('offline') })
  await act(async () => { await tabB.result.current.updateItem(secret.id, 'Newer edit from tab B') })
  await act(async () => { finishA({ error: null }); await pendingA })
  expect(readCaptureInbox(source.id).find(item => item.id === secret.id)).toMatchObject({ text: 'Newer edit from tab B', pendingSync: true })
})

it('ignores a sync that finishes after switching to another account', async () => {
  const hook = renderHook(({ user }) => useCapture(user), { initialProps: { user: source } })
  let finish!: (value: { error: null }) => void
  db.upsert.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  let pending!: Promise<unknown>
  act(() => { pending = hook.result.current.capture('Captured under source') as Promise<unknown> })
  const other = { id: 'capture-destination', text: 'Destination capture', created_at: '2026-11-30', tags: ['general'] }
  db.limit.mockResolvedValue({ data: [other], error: null })
  hook.rerender({ user: destination })
  await act(() => hook.result.current.loadCaptures(destination.id))
  await act(async () => { finish({ error: null }); await pending })
  expect(hook.result.current.inbox.map(item => item.id)).toEqual([other.id])
})
