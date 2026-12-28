'use client'

import { createContext, useContext, useRef, useState, type ReactNode } from 'react'

const Presence = createContext<{
  expanded: boolean | null
  choose: (expanded: boolean) => void
} | null>(null)

// Keep the user's choice across tabs, but never carry it to another account.
export function OrbSizeProvider({ children }: { children: ReactNode }) {
  const [expanded, choose] = useState<boolean | null>(null)
  return <Presence.Provider value={{ expanded, choose }}>{children}</Presence.Provider>
}

export function useOrbSize(initial = false) {
  return useContext(Presence)?.expanded ?? initial
}

function turn(x: number, y: number) {
  window.dispatchEvent(new CustomEvent('codex-orb-turn', { detail: { x, y } }))
}

export default function OrbControl({ expanded, onHelp, children }: {
  expanded: boolean
  onHelp?: () => void
  children: ReactNode
}) {
  const presence = useContext(Presence)
  const pointer = useRef<{ id: number; x: number; y: number; diameter: number } | null>(null)
  const moved = useRef(false)
  const label = onHelp ? 'Help with this setup field' : expanded ? 'Collapse the orb' : 'Expand the orb'
  return (
    <button type="button" className="now-orb-hit" aria-label={label}
      aria-expanded={onHelp ? undefined : expanded}
      data-large={expanded || undefined}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return
        moved.current = false
        const diameter = event.currentTarget.clientWidth
        if (diameter <= 56) return
        event.currentTarget.setPointerCapture(event.pointerId)
        pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, diameter }
      }}
      onPointerMove={event => {
        const p = pointer.current
        if (!p || event.pointerId !== p.id) return
        const dx = event.clientX - p.x
        const dy = event.clientY - p.y
        if (!moved.current && Math.hypot(dx, dy) < 6) return
        // Turning the initial guest orb also opts into keeping it open.
        if (!moved.current && expanded && presence?.expanded === null) presence.choose(true)
        moved.current = true
        turn(dx / p.diameter, dy / p.diameter)
        p.x = event.clientX
        p.y = event.clientY
      }}
      onLostPointerCapture={() => { pointer.current = null }}
      onKeyDown={event => {
        if (event.key === 'Escape') presence?.choose(false)
        if (event.currentTarget.clientWidth <= 56) return
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          turn(event.key === 'ArrowLeft' ? -0.1 : 0.1, 0)
        }
      }}
      onClick={event => {
        if (event.detail && moved.current) return
        if (onHelp) onHelp()
        else presence?.choose(!expanded)
      }}>
      {children}
      {expanded && !onHelp && <span className="orb-instruction">Drag to turn · Tap to dock</span>}
    </button>
  )
}

export function WorkspaceOrb({ onSlot }: { onSlot: (slot: HTMLSpanElement | null) => void }) {
  const expanded = useOrbSize()
  return <OrbControl expanded={expanded}><span className="sd-field-slot" ref={onSlot} /></OrbControl>
}
