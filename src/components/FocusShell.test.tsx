import { describe, expect, it } from 'vitest'
import { centerFlip } from './OrbHost'
import { normalizeParticleState } from '@/lib/particleEngine'
import { orbTelemetry, plumeStateFor } from '@/lib/orbTelemetry'
import { orbPresentation } from '@/lib/orbPresentation'

describe('Living Focus rendering contracts', () => {
  it('does not report a write for a settled AI response', () => {
    const { state } = orbPresentation({ interaction: 'ambient', recording: false, cognition: 'settled' })
    expect(orbTelemetry(state)).not.toContain('SAVED')
    expect(plumeStateFor(state)).toBe('idle')
    expect(orbTelemetry('completed')).toBe('COMMITTED · STEP SAVED')
  })

  it('distinguishes both live voice directions through the renderer', () => {
    for (const interaction of ['speaking', 'listening']) {
      const { state } = orbPresentation({ interaction, recording: false, cognition: 'insufficient' })
      expect(normalizeParticleState(plumeStateFor(state))).toBe(interaction)
    }
  })

  it('glides between centers using only one scale factor', () => {
    const hero = new DOMRect(0, 0, 300, 280)
    const dock = new DOMRect(200, 20, 56, 56)
    expect(centerFlip(hero, dock)).toBe('translate(-78px, 92px) scale(5)')
    expect(centerFlip(dock, hero)).toBe('translate(78px, -92px) scale(0.2)')
  })
})
