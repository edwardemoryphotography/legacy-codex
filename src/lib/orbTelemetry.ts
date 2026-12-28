import type { OrbPresentationState } from '@/lib/orbPresentation'

/** Visible cognitive telemetry. Labels follow the live plume states and never
 *  claim work the app has not actually started. */
export function orbTelemetry(state: OrbPresentationState | 'speaking' | 'routing' | 'committed' | 'error'): string {
  switch (state) {
    case 'listening': return 'LISTENING · VOICE ACTIVE'
    case 'speaking': return 'SPEAKING · VOICE ACTIVE'
    case 'thinking': return 'THINKING · READING CONTEXT → COMPARING MOVES'
    case 'acting':
    case 'routing': return 'ROUTING · EVALUATING 2 PATHS'
    case 'ready': return 'READY · REVIEW MOVE'
    case 'committed':
    case 'completed': return 'COMMITTED · STEP SAVED'
    case 'blocked':
    case 'error': return 'INTERRUPTED · WORK PRESERVED'
    case 'idle': return 'IDLE · READY'
    default: {
      const exhaustive: never = state
      return exhaustive
    }
  }
}

export function plumeStateFor(state: OrbPresentationState | 'speaking'): string {
  if (state === 'listening' || state === 'speaking') return state
  if (state === 'thinking') return 'thinking'
  if (state === 'acting') return 'routing'
  if (state === 'completed') return 'committed'
  if (state === 'blocked') return 'error'
  return 'idle'
}
