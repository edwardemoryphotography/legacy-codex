'use client'

import dynamic from 'next/dynamic'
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

export default function CodexOrb({ state, mode = 'hero' }: { state: OrbPresentationState | 'speaking'; cognition?: string; mode?: 'hero' | 'docked' }) {
  const plume = plumeStateFor(state)
  return (
    <div className="codex-orb-stage" aria-hidden="true" data-plume={plume}>
      <div className="codex-orb codex-orb-fallback"><PlumeCanvas state={plume} mode={mode} /></div>
    </div>
  )
}
