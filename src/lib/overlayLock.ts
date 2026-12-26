/**
 * Refcounted background scroll lock & `.codex-shell` inertness for portaled
 * top-layer overlays (Menu, Live Voice transcript, Command Palette, Capture).
 * Prevents overlapping overlays from prematurely stripping `inert` or leaving
 * `document.body.style.overflow` stuck at `'hidden'` on close.
 */
const activeLocks = new Set<string>()
let savedBodyOverflow: string | null = null
let inertNodes: HTMLElement[] = []

function backgroundLandmarks(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('.codex-shell, .codex-rail, .codex-bottom-nav'))
}

export function acquireOverlayLock(key: string): () => void {
  if (typeof document === 'undefined') return () => {}
  const wasEmpty = activeLocks.size === 0
  activeLocks.add(key)

  if (wasEmpty) {
    const root = document.documentElement
    savedBodyOverflow = document.body.style.overflow
    root.dataset.overlayLocked = 'true'
    document.body.style.overflow = 'hidden'
    inertNodes = []
    for (const node of backgroundLandmarks()) {
      if (!node.hasAttribute('inert')) {
        node.setAttribute('inert', '')
        inertNodes.push(node)
      }
    }
  }

  let released = false
  return () => {
    if (released) return
    released = true
    activeLocks.delete(key)
    if (activeLocks.size === 0) {
      const root = document.documentElement
      delete root.dataset.overlayLocked
      if (savedBodyOverflow !== null) {
        document.body.style.overflow = savedBodyOverflow
        savedBodyOverflow = null
      }
      for (const node of inertNodes) {
        node.removeAttribute('inert')
      }
      inertNodes = []
    }
  }
}

/** Test-only helper to clear leaked locks between isolated jsdom runs. */
export function resetOverlayLocks(): void {
  activeLocks.clear()
  if (typeof document !== 'undefined') {
    delete document.documentElement.dataset.overlayLocked
    if (savedBodyOverflow !== null) document.body.style.overflow = savedBodyOverflow
    for (const node of inertNodes) node.removeAttribute('inert')
  }
  savedBodyOverflow = null
  inertNodes = []
}
