/**
 * Refcounted background scroll lock & `.codex-shell` inertness for portaled
 * top-layer overlays (Menu, Live Voice transcript, Command Palette, Capture).
 * Prevents overlapping overlays from prematurely stripping `inert` or leaving
 * `document.body.style.overflow` stuck at `'hidden'` on close.
 */
const activeLocks = new Set<string>()
let savedBodyOverflow: string | null = null
let appliedInert = false

export function acquireOverlayLock(key: string): () => void {
  if (typeof document === 'undefined') return () => {}
  const wasEmpty = activeLocks.size === 0
  activeLocks.add(key)

  if (wasEmpty) {
    const root = document.documentElement
    const shell = document.querySelector<HTMLElement>('.codex-shell')
    savedBodyOverflow = document.body.style.overflow
    root.dataset.overlayLocked = 'true'
    document.body.style.overflow = 'hidden'
    if (shell && !shell.hasAttribute('inert')) {
      shell.setAttribute('inert', '')
      appliedInert = true
    } else {
      appliedInert = false
    }
  }

  let released = false
  return () => {
    if (released) return
    released = true
    activeLocks.delete(key)
    if (activeLocks.size === 0) {
      const root = document.documentElement
      const shell = document.querySelector<HTMLElement>('.codex-shell')
      delete root.dataset.overlayLocked
      if (savedBodyOverflow !== null) {
        document.body.style.overflow = savedBodyOverflow
        savedBodyOverflow = null
      }
      if (appliedInert && shell) {
        shell.removeAttribute('inert')
      }
      appliedInert = false
    }
  }
}

/** Test-only helper to clear leaked locks between isolated jsdom runs. */
export function resetOverlayLocks(): void {
  activeLocks.clear()
  if (typeof document !== 'undefined') {
    delete document.documentElement.dataset.overlayLocked
    if (savedBodyOverflow !== null) document.body.style.overflow = savedBodyOverflow
    if (appliedInert) document.querySelector<HTMLElement>('.codex-shell')?.removeAttribute('inert')
  }
  savedBodyOverflow = null
  appliedInert = false
}
