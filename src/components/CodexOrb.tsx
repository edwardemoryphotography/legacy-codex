'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import type { OrbPresentationState } from '@/lib/orbPresentation'
import { plumeStateFor } from '@/lib/orbTelemetry'

const PlumeCanvas = dynamic(() => import('@/components/PlumeCanvas'), { ssr: false })

/** The orb from Eddie's "Codex Glass Direction" board (2026-10-30), now the
 *  WebGL2 Cognitive Plume. Ember (#FFB05C) stays reserved for a proven boomerang. */

export type CodexOrbState = 'idle' | 'listening' | 'speaking' | 'thinking' | 'acting'

/** Codex states → orb modes. speaking is separate from listening so Live Voice
 *  turn-taking stays visible. Ready/blocked/completed rest in idle unless the
 *  host asks for the committed pulse. */
export function codexOrbState(state: OrbPresentationState | 'speaking'): CodexOrbState {
  if (state === 'listening' || state === 'speaking' || state === 'thinking' || state === 'acting') return state
  return 'idle'
}

function useStill() {
  const [still, setStill] = useState(false)
  useEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const read = () => setStill(media.matches || root.dataset.reducedMotion === 'true' || root.dataset.motion === 'reduced')
    read()
    const observer = new MutationObserver(read)
    observer.observe(root, { attributes: true, attributeFilter: ['data-reduced-motion', 'data-motion'] })
    media.addEventListener('change', read)
    return () => { observer.disconnect(); media.removeEventListener('change', read) }
  }, [])
  return still
}

function webgl2Available() {
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2'))
  } catch {
    return false
  }
}

export default function CodexOrb({ state, mode = 'hero' }: { state: OrbPresentationState | 'speaking'; cognition?: string; mode?: 'hero' | 'docked' }) {
  const still = useStill()
  const [ready, setReady] = useState(false)
  const [webgl, setWebgl] = useState(false)
  useEffect(() => {
    setWebgl(webgl2Available())
    setReady(true)
  }, [])

  const plume = plumeStateFor(state === 'speaking' ? 'speaking' : state)
  const fallback = !ready || !webgl || still

  return (
    <div className="codex-orb-stage" aria-hidden="true" data-plume={plume}>
      {fallback
        ? <div className="codex-orb codex-orb-fallback" />
        : <div className="codex-orb"><PlumeCanvas state={plume} mode={mode} /></div>}
    </div>
  )
}
