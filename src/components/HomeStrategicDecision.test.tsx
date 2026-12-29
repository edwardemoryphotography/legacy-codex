import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Mission } from '@/types'
import type { MissionTerritory } from '@/hooks/useMissionTerritory'
import { deriveHomeContinue } from '@/lib/homeContinue'
import { deriveNextAction } from '@/lib/nextAction'
import HomeStrategicDecision from './HomeStrategicDecision'

vi.mock('@/lib/supabase/client', () => ({
  supabase: { auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) } },
}))

const mission: Mission = {
  id: 'm1', title: 'Ship the print store', why: 'It pays for the next shoot.',
  finishLine: 'One print sold to a stranger', evidenceRequirement: null, state: 'primary',
  blocker: null, capacityMismatch: false, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z',
}
const saved = { id: 'a1', missionId: 'm1', title: 'Upload three prints', status: 'IN_PROGRESS' as const }

function viewFor(target: Mission) {
  const nextAction = deriveNextAction({ readState: 'loaded', mission: target, delta: null, savedAction: saved, acceptance: null })
  return deriveHomeContinue({ readState: 'loaded', missionCount: 1, mission: target, nextAction, correctionCount: null, activeLessonCount: null })
}

function renderDecision(target: Mission, onOpen = vi.fn()) {
  const territory = { accountId: 'acc', missions: [target], evidence: [], links: [], events: [] } as unknown as MissionTerritory
  render(<HomeStrategicDecision
    territory={territory} mission={target} saved={saved} view={viewFor(target)}
    allowReview={false} onOpen={onOpen} onChange={() => {}} onReviewActivity={() => {}}
  />)
  return onOpen
}

describe('HomeStrategicDecision resume visibility', () => {
  it('keeps a direct Resume when the recommendation differs from the saved step', () => {
    const overCapacity = { ...mission, capacityMismatch: true }
    const onOpen = renderDecision(overCapacity)

    const resume = screen.getByRole('button', { name: 'Resume your saved step: Upload three prints' })
    fireEvent.click(resume)
    // One tap goes to the saved action itself, not just the top of Mission.
    expect(onOpen).toHaveBeenCalledWith(true)
  })

  it('does not duplicate Resume when the saved step already leads', () => {
    renderDecision(mission)
    expect(screen.queryByRole('button', { name: /Resume your saved step/ })).toBeNull()
  })

  it('shows a focused truthful Economy processing state with cancellation while comparing', async () => {
    const territory = { accountId: 'acc', missions: [mission], evidence: [], links: [], events: [] } as unknown as MissionTerritory
    const getSession = vi.fn().mockResolvedValue({ data: { session: { user: { id: 'acc' }, access_token: 'tok' } } })
    const { supabase } = await import('@/lib/supabase/client')
    vi.spyOn(supabase.auth, 'getSession').mockImplementation(getSession)
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true })
    }))
    vi.stubGlobal('fetch', fetchMock)
    const onReviewActivity = vi.fn()
    try {
      render(<HomeStrategicDecision
        territory={territory} mission={mission} saved={saved} view={viewFor(mission)}
        allowReview tier="routine" onOpen={() => {}} onChange={() => {}} onReviewActivity={onReviewActivity}
      />)
      fireEvent.click(screen.getByRole('button', { name: 'Compare moves with AI' }))
      expect(await screen.findByText('Comparing next moves')).toBeTruthy()
      expect(screen.getByText(/Economy · single structured pass/)).toBeTruthy()
      expect(screen.queryByText(/independent critique/i)).toBeNull()
      expect(onReviewActivity).toHaveBeenCalledWith(true)

      fireEvent.click(screen.getByRole('button', { name: 'Stop waiting' }))
      expect(await screen.findByText(/Stopped waiting/)).toBeTruthy()
      expect(screen.getByText(/may still finish on the server/i)).toBeTruthy()
      await waitFor(() => expect(onReviewActivity).toHaveBeenCalledWith(false))
    } finally {
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    }
  })
})

describe('HomeStrategicDecision repeated completion', () => {
  const done = (id: string, createdAt: string, updatedAt: string) => ({ id, missionId: 'm1', title: saved.title, createdAt, updatedAt })
  // The interruption lands while the account is being read. An aborted fetch alone
  // rejects early enough for the next effect to reset the controls by itself.
  it.each(['Check current sources', 'Compare moves with AI'])('frees the controls when a tier change interrupts "%s"', async name => {
    const territory = { accountId: 'acc', missions: [mission], evidence: [], links: [], events: [] } as unknown as MissionTerritory
    const { supabase } = await import('@/lib/supabase/client')
    let finishSession: (value: unknown) => void = () => {}
    const getSession = vi.spyOn(supabase.auth, 'getSession').mockImplementation(() => new Promise(resolve => { finishSession = resolve as never }))
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(Object.assign(new Error('aborted'), { name: 'AbortError' })))
    const ui = (tier: 'routine' | 'deep') => <HomeStrategicDecision
      territory={territory} mission={mission} saved={saved} view={viewFor(mission)}
      allowReview tier={tier} onOpen={() => {}} onChange={() => {}} onReviewActivity={() => {}}
    />
    try {
      const { rerender } = render(ui('routine'))
      fireEvent.click(screen.getByRole('button', { name, hidden: true }))
      await waitFor(() => expect(getSession).toHaveBeenCalled())
      rerender(ui('deep'))
      await act(async () => {}) // the new effect's own reset has now been skipped
      finishSession({ data: { session: { user: { id: 'acc' }, access_token: 'tok' } } })
      for (const control of ['Check current sources', 'Compare moves with AI']) {
        await waitFor(() => expect((screen.getByRole('button', { name: control, hidden: true }) as HTMLButtonElement).disabled).toBe(false))
      }
    } finally {
      getSession.mockResolvedValue({ data: { session: null } } as never)
      vi.unstubAllGlobals()
    }
  })

  it('discloses that the open step was completed before, and still leaves completion to the owner', () => {
    const territory = { accountId: 'acc', missions: [mission], evidence: [], links: [], events: [],
      completed: [done('a0', '2026-10-27T21:08:24Z', '2026-11-01T05:37:32Z'), done('a9', '2026-11-01T05:37:40Z', '2026-11-02T09:31:19Z')] } as unknown as MissionTerritory
    render(<HomeStrategicDecision
      territory={territory} mission={mission} saved={saved} view={viewFor(mission)}
      allowReview={false} onOpen={() => {}} onChange={() => {}} onReviewActivity={() => {}}
    />)
    expect(screen.getByText(/You marked this same step done 2 times before \(latest Nov 2\)/)).toBeTruthy()
    // Nothing is marked done for the owner: the step is still the one to resume.
    expect(screen.getAllByText(saved.title).length).toBeGreaterThan(0)
    // Existing commitment protects against silent overwrite.
    expect(screen.queryByRole('button', { name: 'Save as my next step' })).toBeNull()
  })

  it('allows saving a suggested move directly when no active saved commitment exists', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null })
    const { supabase } = await import('@/lib/supabase/client')
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({ data: { session: { user: { id: 'acc' }, access_token: 'tok' } } } as never)
    ;(supabase as unknown as { from?: unknown }).from = vi.fn().mockReturnValue({ insert })
    const onChange = vi.fn()
    const readyMission: Mission = { ...mission, evidenceRequirement: 'Stripe receipt for first print sale' }
    const links = [{
      id: 'ev1', mission_id: 'm1', type: 'delta_step_supplied', created_at: '2026-11-01T12:00:00Z',
      detail: JSON.stringify({ move: 'Publish the three-print checkout page', finishWhen: 'Checkout returns 200', why: 'Unblocks first sale.' }),
    }]
    const territory = { accountId: 'acc', missions: [readyMission], evidence: [], links, events: [] } as unknown as MissionTerritory
    const noSavedView = deriveHomeContinue({
      readState: 'loaded',
      missionCount: 1,
      mission: readyMission,
      nextAction: deriveNextAction({ readState: 'loaded', mission: readyMission, delta: null, savedAction: null, acceptance: null }),
      correctionCount: null,
      activeLessonCount: null,
    })
    try {
      render(<HomeStrategicDecision
        territory={territory} mission={readyMission} saved={null} view={noSavedView}
        allowReview={false} onOpen={() => {}} onChange={onChange} onReviewActivity={() => {}}
      />)
      const saveButton = screen.getByRole('button', { name: 'Save as my next step' })
      fireEvent.click(saveButton)
      await waitFor(() => expect(insert).toHaveBeenCalledWith({
        mission_id: 'm1',
        action_title: 'Produce the evidence that closes “Ship the print store”: Stripe receipt for first print sale',
        status: 'TODO',
        is_next_action: true,
      }))
      expect(onChange).toHaveBeenCalledTimes(1)
    } finally {
      vi.restoreAllMocks()
    }
  })

  it('saves a step longer than 240 characters in full', async () => {
    const { supabase } = await import('@/lib/supabase/client')
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({ data: { session: { user: { id: 'acc' }, access_token: 'tok' } } } as never)
    const insert = vi.fn().mockResolvedValue({ error: null })
    ;(supabase as unknown as { from?: unknown }).from = vi.fn().mockReturnValue({ insert })
    const readyMission: Mission = { ...mission, evidenceRequirement: `${'Order confirmation and matching receipt. '.repeat(8)}Final word` }
    const territory = { accountId: 'acc', missions: [readyMission], evidence: [], links: [], events: [] } as unknown as MissionTerritory
    const view = deriveHomeContinue({
      readState: 'loaded', missionCount: 1, mission: readyMission, correctionCount: null, activeLessonCount: null,
      nextAction: deriveNextAction({ readState: 'loaded', mission: readyMission, delta: null, savedAction: null, acceptance: null }),
    })
    try {
      render(<HomeStrategicDecision
        territory={territory} mission={readyMission} saved={null} view={view}
        allowReview={false} onOpen={() => {}} onChange={() => {}} onReviewActivity={() => {}}
      />)
      fireEvent.click(screen.getByRole('button', { name: 'Save as my next step' }))
      await waitFor(() => expect(insert).toHaveBeenCalledTimes(1))
      const saved = insert.mock.calls[0][0].action_title as string
      expect(saved.length).toBeGreaterThan(240)
      expect(saved).toMatch(/Final word$/)
    } finally {
      vi.restoreAllMocks()
    }
  })

  // Same interruption as above, for the save path that arrived with the focus shell.
  it('frees the controls when a tier change interrupts "Save as my next step"', async () => {
    const readyMission: Mission = { ...mission, evidenceRequirement: 'Stripe receipt for first print sale' }
    const territory = { accountId: 'acc', missions: [readyMission], evidence: [], links: [], events: [] } as unknown as MissionTerritory
    const view = deriveHomeContinue({
      readState: 'loaded', missionCount: 1, mission: readyMission, correctionCount: null, activeLessonCount: null,
      nextAction: deriveNextAction({ readState: 'loaded', mission: readyMission, delta: null, savedAction: null, acceptance: null }),
    })
    const { supabase } = await import('@/lib/supabase/client')
    let finishSession: (value: unknown) => void = () => {}
    const getSession = vi.spyOn(supabase.auth, 'getSession').mockImplementation(() => new Promise(resolve => { finishSession = resolve as never }))
    const insert = vi.fn().mockResolvedValue({ error: null })
    ;(supabase as unknown as { from?: unknown }).from = vi.fn().mockReturnValue({ insert })
    const ui = (tier: 'routine' | 'deep') => <HomeStrategicDecision
      territory={territory} mission={readyMission} saved={null} view={view}
      allowReview tier={tier} onOpen={() => {}} onChange={() => {}} onReviewActivity={() => {}}
    />
    const button = () => screen.getByRole('button', { name: 'Save as my next step' }) as HTMLButtonElement
    try {
      const { rerender } = render(ui('routine'))
      fireEvent.click(button())
      await waitFor(() => expect(getSession).toHaveBeenCalled())
      expect(button().disabled).toBe(true)
      rerender(ui('deep'))
      await act(async () => {})
      finishSession({ data: { session: { user: { id: 'acc' }, access_token: 'tok' } } })
      await waitFor(() => expect(button().disabled).toBe(false))
      expect(insert).not.toHaveBeenCalled()
    } finally {
      vi.restoreAllMocks()
    }
  })

  it('retries the save, never a paid comparison, after a failed save', async () => {
    const readyMission: Mission = { ...mission, evidenceRequirement: 'Stripe receipt for first print sale' }
    const territory = { accountId: 'acc', missions: [readyMission], evidence: [], links: [], events: [] } as unknown as MissionTerritory
    const view = deriveHomeContinue({
      readState: 'loaded', missionCount: 1, mission: readyMission, correctionCount: null, activeLessonCount: null,
      nextAction: deriveNextAction({ readState: 'loaded', mission: readyMission, delta: null, savedAction: null, acceptance: null }),
    })
    const { supabase } = await import('@/lib/supabase/client')
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({ data: { session: { user: { id: 'acc' }, access_token: 'tok' } } } as never)
    const insert = vi.fn().mockResolvedValueOnce({ error: { code: '500' } }).mockResolvedValue({ error: null })
    ;(supabase as unknown as { from?: unknown }).from = vi.fn().mockReturnValue({ insert })
    const fetchMock = vi.fn().mockRejectedValue(new Error('no model call expected'))
    vi.stubGlobal('fetch', fetchMock)
    const onChange = vi.fn()
    try {
      render(<HomeStrategicDecision
        territory={territory} mission={readyMission} saved={null} view={view}
        allowReview tier="routine" onOpen={() => {}} onChange={onChange} onReviewActivity={() => {}}
      />)
      fireEvent.click(screen.getByRole('button', { name: 'Save as my next step' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
      await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1))
      expect(insert).toHaveBeenCalledTimes(2)

      // The correction form shares the banner and had the same fault.
      insert.mockResolvedValueOnce({ error: { code: '500' } })
      fireEvent.click(screen.getByRole('button', { name: 'Correct this move' }))
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Already sold one' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save correction' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
      await waitFor(() => expect(onChange).toHaveBeenCalledTimes(2))
      expect(insert).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'delta_corrected' }))
      expect(fetchMock).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    }
  })
})
