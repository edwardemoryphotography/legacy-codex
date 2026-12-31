import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import HomeStrategicDecision from './HomeStrategicDecision'
import StrategicDelta from './StrategicDelta'
import { deriveHomeContinue } from '@/lib/homeContinue'
import { deriveNextAction } from '@/lib/nextAction'
import { predictStrategicDelta } from '@/lib/strategicDelta'
import type { MissionTerritory } from '@/hooks/useMissionTerritory'
import type { Mission } from '@/types'

// Rendering contract only: fixtures shaped like a saved mission whose finish
// line does not split into parts. On 2026-12-22 Home showed the engine's
// recommendation for such a mission while Mission showed a generic headline.
const mission: Mission = {
  id: 'm1', title: 'Finish the print shop', why: '', state: 'primary', blocker: null, capacityMismatch: false,
  finishLine: 'When it is 8 prints long', evidenceRequirement: 'A photo of the finished set',
  createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-10-01T00:00:00.000Z',
}

afterEach(cleanup)

describe('Home and Mission show one recommendation', () => {
  it.each([
    ['a saved proof', mission],
    ['no saved proof', { ...mission, evidenceRequirement: null }],
  ])('for the same mission with %s', (_label, target) => {
    const delta = predictStrategicDelta([target], [], [], '2026-12-22T21:45:00.000Z')
    expect(delta.provenance).toBe('deterministic')

    const nextAction = deriveNextAction({ readState: 'loaded', mission: target, delta: null, savedAction: null, acceptance: null })
    const view = deriveHomeContinue({ readState: 'loaded', missionCount: 1, mission: target, nextAction, correctionCount: null, activeLessonCount: null })
    const territory = { accountId: 'acc', missions: [target], evidence: [], links: [], events: [] } as unknown as MissionTerritory
    const home = render(<HomeStrategicDecision territory={territory} mission={target} saved={null} view={view}
      allowReview onOpen={() => {}} onChange={() => {}} onReviewActivity={() => {}} />)
    expect(within(home.container).getByText(delta.move)).toBeTruthy()
    expect(within(home.container).getByText(delta.because)).toBeTruthy()
    home.unmount()

    render(<StrategicDelta missions={[target]} evidence={[]} corrections={[]} phase="resolved" readAvailable persistError={null}
      onAccept={vi.fn()} onCorrect={vi.fn()} onSupplyStep={vi.fn()} suppliedOperations={[]} onContextAdded={vi.fn()} onRecheck={vi.fn()}
      onAssistWithContext={vi.fn()} />)
    expect(screen.getByText(delta.move).className).toContain('sd-move')
    expect(screen.getAllByText(delta.because).length).toBeGreaterThan(0)
    // The help question still sits under the recommendation.
    expect(screen.getByRole('button', { name: 'Help me move this forward' })).toBeTruthy()
  })
})
