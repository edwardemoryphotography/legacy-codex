'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase/client'
import { useCapture } from '@/hooks/useCapture'
import { acquireOverlayLock } from '@/lib/overlayLock'
import QuickCapturePanel from './QuickCapturePanel'
import styles from './CaptureDrawer.module.css'

/**
 * Portaled Capture Drawer triggered from the persistent "+ Capture" primary nav
 * action or Command Palette. Uses the real account-scoped useCapture hook and
 * QuickCapturePanel so notes save verbatim, survive reloads/offline failures,
 * and can attach directly to an active Mission without leaving the current view.
 */
export default function CaptureDrawer({
  open,
  onClose,
  returnFocusRef,
}: {
  open: boolean
  onClose: () => void
  returnFocusRef?: { current: HTMLElement | null }
}) {
  const [user, setUser] = useState<User | null>(null)
  const [drawerStatus, setDrawerStatus] = useState('')
  const [isSyncing, setIsSyncing] = useState(false)
  // Closing unmounts the panel, so unsaved text is held here. It belongs to the
  // account it was typed in; text typed before sign-in follows into the account.
  const [draft, setDraft] = useState<{ owner: string | null; text: string }>({ owner: null, text: '' })
  const draftOwner = user && !user.is_anonymous ? user.id : null
  const sheetRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    let active = true
    if (typeof supabase.auth.getSession === 'function') {
      void supabase.auth.getSession()
        .then((res: { data?: { session?: Session | null } }) => {
          if (active) setUser(res?.data?.session?.user ?? null)
        })
        .catch(() => {})
    }
    if (typeof supabase.auth.onAuthStateChange !== 'function') {
      return () => { active = false }
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      if (active) setUser(session?.user ?? null)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const {
    inbox,
    syncedCaptureIds,
    status: captureStatus,
    syncError,
    lastSyncedAt,
    hydrateLocal,
    loadCaptures,
    capture,
    updateItem,
    removeItem,
    forceSyncItem,
    forceSyncItems,
    exportInbox,
    clearInbox,
  } = useCapture(user)

  useEffect(() => {
    if (!open) return
    hydrateLocal()
    if (user?.id) {
      void loadCaptures(user.id).catch(() => {})
    }
  }, [open, user?.id, hydrateLocal, loadCaptures])

  useEffect(() => {
    if (!open) return
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      if (dialog.showModal) dialog.showModal()
      else dialog.open = true
    }
    const release = acquireOverlayLock('capture-drawer')
    const focusTimer = window.setTimeout(() => {
      const sheet = sheetRef.current
      ;(sheet?.querySelector<HTMLTextAreaElement>('textarea') ?? sheet?.querySelector<HTMLButtonElement>('button'))?.focus()
    }, 0)
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Leave inner native <dialog> (full capture reader) to handle its own Escape first.
        if (document.querySelector('dialog[open]:not([data-shell-dialog])')) return
        event.preventDefault()
        onCloseRef.current()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKeyDown)
      dialog?.close?.()
      release()
      returnFocusRef?.current?.focus?.()
    }
  }, [open, returnFocusRef])

  if (!open || typeof document === 'undefined') return null

  const activeStatus = drawerStatus || captureStatus

  return createPortal(
    <dialog ref={dialogRef} data-shell-dialog="" className={styles.overlay}
      aria-label="Quick Capture"
      onCancel={event => { event.preventDefault(); onClose() }} onClick={onClose}>
      <div
        ref={sheetRef}
        id="codex-capture-drawer"
        aria-label="Quick Capture"
        className={styles.sheet}
        onClick={event => event.stopPropagation()}
      >
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>Legacy Codex · Capture</p>
            <h2 className={styles.title}>Capture Inbox</h2>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            aria-label="Close capture"
            onClick={onClose}
          >
            ✕
          </button>
        </header>

        <div className={styles.body}>
          <QuickCapturePanel
            embedded
            user={user}
            inbox={inbox}
            syncedCaptureIds={syncedCaptureIds}
            isSyncing={isSyncing}
            syncError={syncError}
            lastSyncedAt={lastSyncedAt}
            onCapture={capture}
            onUpdate={updateItem}
            onRemove={removeItem}
            onForceSync={async () => {
              if (!user?.id) {
                setDrawerStatus('Sign in via Controls to sync captures.')
                return
              }
              setIsSyncing(true)
              try {
                await forceSyncItems(inbox)
                await loadCaptures(user.id)
                setDrawerStatus('Sync complete.')
              } catch {
                setDrawerStatus('Sync failed. Your local captures are kept.')
              } finally {
                setIsSyncing(false)
              }
            }}
            onForceSyncItem={async item => {
              setIsSyncing(true)
              try {
                await forceSyncItem(item)
              } catch {
                setDrawerStatus('Item sync failed. Your local capture is kept.')
              } finally {
                setIsSyncing(false)
              }
            }}
            onExport={exportInbox}
            onClearAll={clearInbox}
            onStatus={setDrawerStatus}
            draft={draft.owner === null || draft.owner === draftOwner ? draft.text : ''}
            onDraftChange={text => setDraft({ owner: draftOwner, text })}
          />
          {activeStatus && (
            <p className={styles.status} role="status">{activeStatus}</p>
          )}
        </div>
      </div>
    </dialog>,
    document.body,
  )
}
