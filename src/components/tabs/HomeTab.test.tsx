import '@testing-library/jest-dom/vitest'
import { useState } from 'react'
import { getAllEntries } from '@/data/codex'
import { emptyHomeSession, startNewConversation, type HomeSession } from '@/lib/homeSession'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import HomeTab, { promptHelpQuestion } from './HomeTab'
import { QUESTION_LIMIT } from '@/lib/homeRequest'

const run = vi.fn(async () => true)
let voiceWrite: (value: string) => void = () => {}
let voiceActive = false
let missions: { id: string; title: string; state: string; finishLine?: string | null; blocker?: string | null }[] | null = [{ id: 'm1', title: 'Real mission', state: 'primary' }]
// Extra read results for the Continue card: events, lessons, corrections, read states.
let territoryExtra: Record<string, unknown> = {}
let loadError: string | null = null
let voiceStatus = ''
let visitor = false
let accessState: 'checking' | 'owner' | 'signed-out' | 'no-access' | 'unconfigured' | 'error' = 'owner'
let accessName = 'Eddie'
let accessSignedIn = false
let briefStatus = 'idle'
let briefOutput = ''
let orbState = 'idle'
let actionInsertError: { message: string } | null = null
const actionRows: Record<string, unknown>[] = []
const reset = vi.fn()
// When set, the live voice control reports this phase as if a session were running.
let forcedLivePhase: string | null = null

// jsdom has no native dialog lifecycle; real focus trapping and Escape are
// verified in the browser. Keep component tests faithful to open/close state.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      getUser: async () => ({ data: { user: { id: 'user-1' } } }),
    },
    from: (table: string) => ({
      select: () => ({
        eq: (_col: string, val: string) => ({
          in: () => ({
            order: () => ({
              limit: () => Promise.resolve({
                data: table === 'actions' ? actionRows.filter(r => r.mission_id === val) : [],
                error: null,
              }),
            }),
          }),
        }),
      }),
      insert: (row: Record<string, unknown>) => {
        if (actionInsertError) return Promise.resolve({ error: actionInsertError })
        const created = { id: `act-${actionRows.length + 1}`, ...row }
        actionRows.push(created)
        return Promise.resolve({ data: created, error: null })
      },
      update: (patch: Record<string, unknown>) => ({
        eq: (_col: string, val: string) => {
          if (actionInsertError) return Promise.resolve({ error: actionInsertError })
          const idx = actionRows.findIndex(r => r.id === val)
          if (idx >= 0) actionRows[idx] = { ...actionRows[idx], ...patch }
          return Promise.resolve({ error: null })
        },
      }),
    }),
  },
}))
vi.mock('@/lib/supabase/missionSession', () => ({ connectMissionSession: async () => ({ id: 'user-1' }) }))
vi.mock('@/hooks/useMissionTerritory', () => ({ useMissionTerritory: () => ({ missions, loadError, actions: actionRows, actionsRead: 'ok', ...territoryExtra }) }))
vi.mock('@/hooks/useBriefRunner', () => ({ useBriefRunner: () => ({ configured: true, visitor, status: briefStatus, activeMode: null, output: briefOutput, outputLabel: '', providerLabel: '', run, reset }) }))
vi.mock('@/hooks/useHomeAccess', () => ({ useHomeAccess: () => ({ state: accessState, configured: accessState === 'owner', name: accessName, signedIn: accessSignedIn }) }))
vi.mock('@/hooks/useTaskVoice', () => ({
  useTaskVoice: (_value: string, onChange: (value: string) => void) => {
    voiceWrite = onChange
    return { phase: voiceActive ? 'listening' : 'idle', status: voiceStatus, toggle: () => {}, cancel: () => {}, active: voiceActive }
  },
}))
vi.mock('@/components/CodexLiveVoice', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/CodexLiveVoice')>()
  const { useEffect } = await import('react')
  type Props = Parameters<typeof actual.default>[0]
  function LivePhase({ onPhaseChange }: Props) {
    useEffect(() => { onPhaseChange(forcedLivePhase as Parameters<Props['onPhaseChange']>[0]) }, [onPhaseChange])
    return null
  }
  return { ...actual, default: (props: Props) => forcedLivePhase ? <LivePhase {...props} /> : <actual.default {...props} /> }
})
vi.mock('@/components/OrbHost', () => ({
  OrbSlot: () => null,
  useOrbCognition: () => {},
  useOrbInteraction: () => {},
  useOrbPresentation: () => ({ state: orbState, label: orbState === 'thinking' ? 'Thinking' : '' }),
}))

afterEach(() => { cleanup(); forcedLivePhase = null; territoryExtra = {}; briefStatus = 'idle'; briefOutput = ''; orbState = 'idle'; actionInsertError = null; actionRows.length = 0; reset.mockClear(); run.mockReset(); run.mockResolvedValue(true); voiceActive = false; voiceStatus = ''; visitor = false; loadError = null; accessState = 'owner'; accessName = 'Eddie'; accessSignedIn = false; missions = [{ id: 'm1', title: 'Real mission', state: 'primary' }] })

// Idle Now leads with the commitment. Strategic Delta opens from What matters now.
const openDelta = () => {
  const toggle = screen.queryByRole('button', { name: 'What matters now' })
  if (toggle && toggle.getAttribute('aria-expanded') !== 'true') fireEvent.click(toggle)
  expect(screen.getByRole('region', { name: 'What matters now' })).toBeVisible()
}

describe('promptHelpQuestion', () => {
  it('stays within the shared question limit /api/brief enforces', () => {
    expect(promptHelpQuestion('x'.repeat(QUESTION_LIMIT + 100)).length).toBe(QUESTION_LIMIT)
  })

  it('keeps the person’s words after the instruction', () => {
    expect(promptHelpQuestion('plan a night shoot')).toMatch(/plan a night shoot$/)
  })
})

describe('Home account capability', () => {

  it('shows the access gate instead of a blank Mission conversation for a non-owner', () => {
    accessState = 'no-access'
    accessName = ''
    render(<HomeTab variant="mission" onNavigate={() => {}} />)
    expect(screen.getByRole('heading', { name: /You can save your missions privately|This browser account cannot use AI yet/ })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Ask Codex' })).toBeNull()
  })

  it('does not present AI as ready for a non-owner account, and routes directly to sign-in', async () => {
    accessState = 'no-access'
    accessName = ''
    const onSignIn = vi.fn()
    render(<HomeTab onNavigate={() => {}} onSignIn={onSignIn} />)
    expect(await screen.findByText(/You can save your missions privately|This browser account cannot use AI yet/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull()
    expect(screen.queryByRole('textbox', { name: 'Ask Codex' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Sign in to your existing account' }))
    expect(onSignIn).toHaveBeenCalledOnce()
  })
})

describe('HomeTab never cuts a question silently', () => {
  it('clamps a long voice transcript to what can be sent', () => {
    render(<HomeTab onNavigate={() => {}} />)
    act(() => voiceWrite('y'.repeat(QUESTION_LIMIT + 100)))
    expect(screen.getByLabelText('Ask Codex')).toHaveValue('y'.repeat(QUESTION_LIMIT))
    expect(screen.getByText(`Character limit reached (${QUESTION_LIMIT}).`)).toBeInTheDocument()
  })

  it('blocks Prompt help when the text no longer fits, and says why', () => {
    render(<HomeTab onNavigate={() => {}} />)
    act(() => voiceWrite('z'.repeat(QUESTION_LIMIT)))
    fireEvent.click(screen.getByRole('button', { name: 'Open tools' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Help me write a prompt' }))
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(screen.getByText(new RegExp(`Too long to send: shorten it to \\d+ characters \\(now ${QUESTION_LIMIT}\\)\\.`))).toBeInTheDocument()
    expect(run).not.toHaveBeenCalled()
  })

  it('sends the whole question as written', () => {
    render(<HomeTab onNavigate={() => {}} />)
    fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'What is my next move?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(run).toHaveBeenCalledWith('question', expect.objectContaining({ question: 'What is my next move?' }), 'Ask Codex')
  })

  it('keeps Stop available while dictating, even once words arrive', () => {
    voiceActive = true
    render(<HomeTab onNavigate={() => {}} />)
    act(() => voiceWrite('half a thought'))
    expect(screen.getByRole('button', { name: 'Stop voice input' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
  })

  it('does not send when Enter only confirms an IME composition', () => {
    render(<HomeTab onNavigate={() => {}} />)
    const input = screen.getByLabelText('Ask Codex')
    fireEvent.change(input, { target: { value: '次の一歩' } })
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 })
    expect(run).not.toHaveBeenCalled()
    expect(input).toHaveValue('次の一歩')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(run).toHaveBeenCalledTimes(1)
  })
})

it('opens all six Codex tools in a native top-layer dialog and closes cleanly', () => {
  render(<HomeTab onNavigate={() => {}} />)
  fireEvent.click(screen.getByRole('button', { name: 'Open tools' }))
  const dialog = screen.getByRole('dialog', { name: 'Codex tools' })
  expect(dialog.tagName).toBe('DIALOG')
  expect(dialog).toHaveAttribute('open')
  const menu = within(dialog).getByRole('menu', { name: 'Tools' })
  expect(within(menu).getAllByRole('menuitem').map(item => item.textContent?.trim())).toEqual([
    'Ask Codex',
    'Try an example',
    'Daily Brief',
    'Triage',
    'Photos, camera or files',
    'Help me write a prompt',
  ])
  expect(screen.getByRole('button', { name: 'Open tools' })).toHaveAttribute('aria-expanded', 'true')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close tools' }))
  expect(screen.queryByRole('dialog', { name: 'Codex tools' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Open tools' })).toHaveAttribute('aria-expanded', 'false')
})

it('leads with the decision and switches operations without replacing the directive', () => {
  render(<HomeTab onNavigate={() => {}} />)
  const field = screen.getByRole('textbox', { name: 'Ask Codex' })
  openDelta()
  const delta = screen.getByRole('region', { name: 'What matters now' })
  expect(delta.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  const directive = 'Scale to 1 million users with $0 budget'
  fireEvent.change(field, { target: { value: directive } })
  const controls = screen.getByRole('group', { name: 'How should Codex respond?' })
  for (const name of ['Inhibition', 'Memory', 'Router']) {
    const button = within(controls).getByRole('button', { name })
    fireEvent.click(button)
    expect(within(controls).getAllByRole('button', { pressed: true })).toEqual([button])
    expect(field).toHaveValue(directive)
    expect(field).toHaveFocus()
  }
})

it('closes the native tools dialog before restoring composer focus for typed tools', () => {
  render(<HomeTab onNavigate={() => {}} />)
  fireEvent.click(screen.getByRole('button', { name: 'Open tools' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Ask Codex' }))
  expect(screen.queryByRole('dialog', { name: 'Codex tools' })).toBeNull()
  expect(screen.getByRole('textbox', { name: 'Ask Codex' })).toHaveFocus()
  expect(screen.getByRole('button', { name: 'Remove Ask Codex' })).toBeInTheDocument()
})

it('does not focus the composer textarea when Daily Brief is selected so mobile keyboard stays closed', () => {
  render(<HomeTab onNavigate={() => {}} />)
  fireEvent.click(screen.getByRole('button', { name: 'Open tools' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Daily Brief' }))
  expect(screen.queryByRole('dialog', { name: 'Codex tools' })).toBeNull()
  expect(screen.getByRole('textbox', { name: 'Ask Codex' })).not.toHaveFocus()
  expect(screen.getByRole('button', { name: 'Remove Daily Brief' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled()
})

describe('HomeTab send arrow', () => {
  it('sends a question with Enter even when there are no saved missions', () => {
    missions = []
    render(<HomeTab onNavigate={() => {}} />)
    fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'Hey' } })
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled()
    fireEvent.keyDown(screen.getByLabelText('Ask Codex'), { key: 'Enter' })
    expect(run).toHaveBeenCalledWith('question', { mode: 'question', tier: 'routine', missions: [], missionIds: [], conversation: [], question: 'Hey' }, 'Ask Codex')
  })

  it('keeps failed text and the chosen tool instead of erasing them on submission', async () => {
    run.mockResolvedValue(false)
    render(<HomeTab onNavigate={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open tools' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Help me write a prompt' }))
    fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'this text box doesnt even let me send it anywhere' } })
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Send' })))
    expect(screen.getByLabelText('Ask Codex')).toHaveValue('this text box doesnt even let me send it anywhere')
    expect(screen.getByRole('button', { name: 'Remove Prompt help' })).toBeInTheDocument()
  })

  it('does not issue duplicate sends or erase words typed while a request is pending', async () => {
    let finish: (value: boolean) => void = () => {}
    run.mockImplementationOnce(() => new Promise<boolean>(resolve => { finish = resolve }))
    render(<HomeTab onNavigate={() => {}} />)
    const input = screen.getByLabelText('Ask Codex')
    fireEvent.change(input, { target: { value: 'this text box doesnt even let me send it anywhere' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(run).toHaveBeenCalledTimes(1)
    fireEvent.change(input, { target: { value: 'also the microphone logo is there' } })
    await act(async () => finish(true))
    expect(input).toHaveValue('also the microphone logo is there')
  })

  it('keeps the microphone available beside Send after text is entered', () => {
    render(<HomeTab onNavigate={() => {}} />)
    fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'this text box doesnt even let me send it anywhere' } })
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Voice input' })).toBeInTheDocument()
  })

  it('shows voice failures even when the account has no missions', () => {
    missions = []
    voiceStatus = 'Voice input stopped. No words were added.'
    render(<HomeTab onNavigate={() => {}} />)
    expect(screen.getByText(voiceStatus)).toBeInTheDocument()
  })

  it('explains denied AI access at the composer and retains the question', () => {
    missions = []
    visitor = true
    const navigate = vi.fn()
    render(<HomeTab onNavigate={navigate} />)
    fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'this text box doesnt even let me send it anywhere' } })
    fireEvent.keyDown(screen.getByLabelText('Ask Codex'), { key: 'Enter' })
    expect(run).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Ask Codex')).toHaveValue('this text box doesnt even let me send it anywhere')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in to your existing account' }))
    expect(navigate).toHaveBeenCalledWith('controls')
  })
})

describe('Home mission entry', () => {
  it('takes a confirmed empty account straight to the existing Mission screen without an AI call', () => {
    missions = []
    const navigate = vi.fn()
    render(<HomeTab onNavigate={navigate} />)
    openDelta()
    fireEvent.click(screen.getByRole('button', { name: 'Name what matters' }))
    expect(navigate).toHaveBeenCalledWith('mission')
    expect(run).not.toHaveBeenCalled()
  })

  it('offers the same route back to saved missions', () => {
    const navigate = vi.fn()
    render(<HomeTab onNavigate={navigate} />)
    openDelta()
    fireEvent.click(screen.getByRole('button', { name: 'Choose a next step' }))
    expect(navigate).toHaveBeenCalledWith('mission')
  })

  it.each(['loading', 'failed'])('does not turn a %s read into a first-run invitation', state => {
    missions = state === 'loading' ? null : []
    loadError = state === 'failed' ? 'Missions could not be read.' : null
    render(<HomeTab onNavigate={() => {}} />)
    expect(screen.queryByRole('button', { name: 'Name what matters' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Choose what matters now' })).not.toBeInTheDocument()
    expect(screen.getByText(loadError ?? 'Loading your missions…')).toBeInTheDocument()
  })

  it.each(['loading', 'failed'])('explains a %s read on the card and keeps navigation available', state => {
    missions = state === 'loading' ? null : []
    loadError = state === 'failed' ? 'Missions could not be read.' : null
    const navigate = vi.fn()
    render(<HomeTab onNavigate={navigate} />)
    openDelta()
    const card = screen.getByRole('region', { name: 'What matters now' })
    expect(within(card).getByText(state === 'loading' ? 'Reading your saved work…' : 'Your saved work could not be read. Nothing has been changed.')).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Open Mission' })[0])
    expect(navigate).toHaveBeenCalledWith('mission')
  })
})

// The Continue card. Fixtures stand in for saved rows to pin wording and
// precedence; they are a labelled simulation, not evidence about a real account.
describe('Home continue card', () => {
  const card = () => screen.getByRole('region', { name: 'What matters now' })

  it('answers what matters and what is next from saved rows, one tap from resuming', () => {
    missions = [{ id: 'm1', title: 'Real mission', state: 'primary', finishLine: 'A stranger buys one print' }]
    actionRows.push({ id: 'a1', mission_id: 'm1', action_title: 'Upload three prints', status: 'TODO', resume_note: 'Files are exported.' })
    const navigate = vi.fn()
    render(<HomeTab onNavigate={navigate} />)
    openDelta()
    expect(within(card()).getByRole('heading', { name: 'Real mission' })).toBeInTheDocument()
    expect(within(card()).getByText('Saved next step · not started')).toBeInTheDocument()
    expect(within(card()).getByText('Upload three prints')).toBeInTheDocument()
    expect(within(card()).getByText('A stranger buys one print')).toBeInTheDocument()
    expect(within(card()).getByText('Files are exported.')).toBeInTheDocument()
    fireEvent.click(within(card()).getByRole('button', { name: 'Start this step' }))
    expect(navigate).toHaveBeenCalledWith('mission')
    expect(run).not.toHaveBeenCalled()
  })

  it('shows a step in progress and the saved blocker in the person’s own words', () => {
    missions = [{ id: 'm1', title: 'Real mission', state: 'primary', blocker: 'Waiting on the lab' }]
    actionRows.push({ id: 'a1', mission_id: 'm1', action_title: 'Upload three prints', status: 'IN_PROGRESS' })
    render(<HomeTab onNavigate={() => {}} />)
    openDelta()
    expect(within(card()).getByText('In progress')).toBeInTheDocument()
    expect(within(card()).getByText('Waiting on the lab')).toBeInTheDocument()
    expect(within(card()).getByRole('button', { name: 'Resume this step' })).toBeInTheDocument()
  })

  it('does not present a failed action read as “no next step”', () => {
    territoryExtra = { actionsRead: 'failed' }
    render(<HomeTab onNavigate={() => {}} />)
    openDelta()
    expect(within(card()).getByText('Your saved work could not be read. Nothing has been changed.')).toBeInTheDocument()
    expect(within(card()).queryByText(/No next step is saved/)).toBeNull()
    expect(within(card()).queryByRole('button', { name: 'Choose a next step' })).toBeNull()
  })

  it('still shows a loaded mission and saved step when the history read fails', () => {
    actionRows.push({ id: 'a1', mission_id: 'm1', action_title: 'Upload three prints', status: 'TODO' })
    territoryExtra = { eventsRead: 'failed' }
    render(<HomeTab onNavigate={() => {}} />)
    openDelta()
    expect(within(card()).getByRole('heading', { name: 'Real mission' })).toBeInTheDocument()
    expect(within(card()).getByText('Upload three prints')).toBeInTheDocument()
    expect(within(card()).getByRole('button', { name: 'Start this step' })).toBeInTheDocument()
    expect(within(card()).queryByText(/could not be read/)).toBeNull()
  })

  it('does not wait on the history read once a saved step is known', () => {
    actionRows.push({ id: 'a1', mission_id: 'm1', action_title: 'Upload three prints', status: 'IN_PROGRESS' })
    territoryExtra = { eventsRead: 'pending' }
    render(<HomeTab onNavigate={() => {}} />)
    openDelta()
    expect(within(card()).getByRole('button', { name: 'Resume this step' })).toBeInTheDocument()
  })

  it('stops calling an accepted step "not saved yet" once it is marked done', () => {
    const move = 'Outline the first work block'
    const events = [{ id: 'e1', mission_id: 'm1', type: 'delta_accepted', detail: JSON.stringify({ move }), created_at: '2026-10-28T01:01:41Z' }]
    territoryExtra = { eventsRead: 'ok', events }
    const { unmount } = render(<HomeTab onNavigate={() => {}} />)
    openDelta()
    expect(within(card()).getByText('Suggestion you accepted · not saved yet')).toBeInTheDocument()
    unmount()
    territoryExtra = { eventsRead: 'ok', events, completed: [{ id: 'a1', missionId: 'm1', title: move, createdAt: '2026-11-02T16:05:51Z', updatedAt: '2026-12-22T20:07:45Z' }] }
    render(<HomeTab onNavigate={() => {}} />)
    openDelta()
    expect(within(card()).queryByText(/Suggestion you accepted/)).toBeNull()
  })

  it('says what is unknown when the history read fails and no step is saved', () => {
    territoryExtra = { eventsRead: 'failed' }
    render(<HomeTab onNavigate={() => {}} />)
    openDelta()
    expect(within(card()).getByRole('heading', { name: 'Real mission' })).toBeInTheDocument()
    expect(within(card()).getByText('No saved step was found. Whether you accepted a suggestion could not be checked.')).toBeInTheDocument()
    expect(within(card()).queryByText(/No next step is saved/)).toBeNull()
    expect(within(card()).queryByRole('button', { name: 'Choose a next step' })).toBeNull()
  })

  it('counts lessons across the account and never names a filing mission as their source', () => {
    missions = [{ id: 'm1', title: 'Real mission', state: 'primary' }, { id: 'm2', title: 'Ledger anchor mission', state: 'parked' }]
    territoryExtra = {
      linksRead: 'ok',
      links: [
        { id: 'l1', mission_id: 'm2', type: 'delta_lesson_confirmed', detail: '{}' },
        { id: 'l2', mission_id: 'm1', type: 'delta_lesson_confirmed', detail: '{}' },
        { id: 'r1', mission_id: 'm1', type: 'delta_lesson_retired', detail: JSON.stringify({ lessonId: 'l2' }) },
        { id: 'c1', mission_id: 'm2', type: 'delta_corrected', detail: '{}' },
      ],
    }
    render(<HomeTab onNavigate={() => {}} />)
    openDelta()
    expect(within(card()).getByText(/One lesson you confirmed is available to Codex as context.*not proof it changed an answer/)).toBeInTheDocument()
    expect(card().textContent).not.toMatch(/Ledger anchor mission/)
    // The correction was made on another mission, so it is not claimed here.
    expect(within(card()).queryByText(/not right/)).toBeNull()
  })

  it('gives a first-time visitor a starting point instead of an account wall', () => {
    accessState = 'no-access'
    accessName = ''
    missions = []
    const navigate = vi.fn()
    render(<HomeTab onNavigate={navigate} />)
    openDelta()
    expect(within(card()).getByText('Legacy Codex · start here')).toBeInTheDocument()
    expect(screen.getByText(/AI needs an account with access/)).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Ask Codex' })).toBeNull()
    fireEvent.click(within(card()).getByRole('button', { name: 'Name what matters' }))
    expect(navigate).toHaveBeenCalledWith('mission')
  })

  it('lets an account without AI still see and continue its own saved work', () => {
    accessState = 'no-access'
    accessName = ''
    actionRows.push({ id: 'a1', mission_id: 'm1', action_title: 'Upload three prints', status: 'TODO' })
    render(<HomeTab onNavigate={() => {}} />)
    openDelta()
    expect(within(card()).getByRole('heading', { name: 'Real mission' })).toBeInTheDocument()
    expect(within(card()).getByRole('button', { name: 'Start this step' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /You can save your missions privately|This browser account cannot use AI yet/ })).toBeInTheDocument()
  })

  it('does not tell a signed-in account to sign in when AI is off on this site', () => {
    accessState = 'no-access'
    accessName = ''
    accessSignedIn = true
    actionRows.push({ id: 'a1', mission_id: 'm1', action_title: 'Upload three prints', status: 'IN_PROGRESS' })
    render(<HomeTab onNavigate={() => {}} />)
    openDelta()
    expect(within(card()).getByRole('button', { name: 'Resume this step' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'AI is not turned on for this account on this site.' })).toBeInTheDocument()
    expect(screen.getByText(/You are signed in and your saved work is here/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Sign in/ })).toBeNull()
    expect(screen.queryByText(/Already have an account/)).toBeNull()
  })

  it('takes the button to the saved step itself, not just the top of Mission', async () => {
    actionRows.push({ id: 'a1', mission_id: 'm1', action_title: 'Upload three prints', status: 'IN_PROGRESS' })
    const navigate = vi.fn()
    render(<HomeTab onNavigate={navigate} />)
    openDelta()
    fireEvent.click(within(card()).getByRole('button', { name: 'Resume this step' }))
    expect(navigate).toHaveBeenCalledWith('mission')
    // Mission renders the saved-action card a moment later.
    const target = document.createElement('article')
    target.id = 'saved-action-a1'
    target.tabIndex = -1
    target.scrollIntoView = vi.fn()
    document.body.append(target)
    try {
      await vi.waitFor(() => expect(target.scrollIntoView).toHaveBeenCalledWith({ block: 'start' }))
      expect(document.activeElement).toBe(target)
    } finally { target.remove() }
  })

  it('leads idle Now with the commitment and opens Strategic Delta from its control', () => {
    actionRows.push({ id: 'a1', mission_id: 'm1', action_title: 'Upload three prints', status: 'IN_PROGRESS' })
    const { container } = render(<HomeTab onNavigate={() => {}} />)
    const section = container.querySelector('.glass-home')
    expect(section).toHaveAttribute('data-now-stage', 'true')
    expect(section).not.toHaveAttribute('data-orb-compact')
    expect(screen.getByRole('region', { name: 'Active commitment' })).toBeVisible()
    expect(screen.queryByRole('region', { name: 'What matters now' })).toBeNull()
    openDelta()
    const deltaCard = card()
    expect(deltaCard).toBeVisible()
    expect(deltaCard).toHaveAttribute('data-commitment', 'true')
    expect(within(deltaCard).getByText('Active commitment')).toBeInTheDocument()
    expect(within(deltaCard).getByText('Upload three prints')).toBeInTheDocument()
    expect(within(deltaCard).getByRole('button', { name: 'Resume this step' })).toBeInTheDocument()
  })

  it('discloses saved-context-only degradation directly inside the open Strategic Delta card while keeping the loaded step', async () => {
    territoryExtra = { evidenceRead: 'failed' }
    actionRows.push({ id: 'a1', mission_id: 'm1', action_title: 'Upload three prints', status: 'IN_PROGRESS' })
    render(<HomeTab onNavigate={() => {}} />)
    openDelta()
    const deltaCard = card()
    expect(within(deltaCard).getByText(/Showing saved context\. Codex could not check the full decision history and evidence\./)).toBeInTheDocument()
    await waitFor(() => expect(within(deltaCard).getByText('Upload three prints')).toBeInTheDocument())
  })

  it('steps aside for a reply, where the saved step keeps precedence', () => {
    actionRows.push({ id: 'a1', mission_id: 'm1', action_title: 'Upload three prints', status: 'TODO' })
    const session: HomeSession = { ...emptyHomeSession(), reply: { question: 'What next?', text: 'Try the store page.', label: 'Ask Codex', provider: 'test' } }
    render(<HomeTab onNavigate={() => {}} session={session} onSessionChange={() => {}} />)
    expect(screen.queryByRole('region', { name: 'What matters now' })).toBeNull()
    expect(screen.getByText(/Current saved action/)).toBeInTheDocument()
    expect(screen.getByText('Working on: Real mission')).toBeInTheDocument()
  })
})

// Deterministic UI contracts over existing infrastructure. This authentic answer
// was supplied by Eddie in the Oct 31 fallback report; it is not provider proof.
const observedReply = 'There are no blocked missions to triage at this time. If you have a specific issue or topic you’d like to address, feel free to reach out with more details.'

describe('immersive Home contracts', () => {
  it.each(['Daily Brief', 'Triage'])('preserves typed intent when %s is selected', label => {
    missions = []
    render(<HomeTab onNavigate={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open tools' }))
    fireEvent.click(screen.getByRole('menuitem', { name: label }))
    fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'What the fuck is this thing actually doing?' } })
    expect(screen.getByText('Your typed text will be sent to Ask Codex instead.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(run).toHaveBeenCalledWith('question', { mode: 'question', tier: 'routine', question: 'What the fuck is this thing actually doing?', missions: [], missionIds: [], conversation: [] }, 'Ask Codex')
  })
  it('names the text-free operation and allows reversing selection', () => {
    render(<HomeTab onNavigate={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open tools' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Daily Brief' }))
    expect(screen.getByText('Daily Brief uses saved missions. No question is needed.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(run).toHaveBeenCalledWith('daily_brief', expect.objectContaining({ mode: 'daily_brief' }), 'Daily Brief')
  })
  it('keeps the orb stage outside the independently scrolling response', () => {
    briefStatus = 'done'; briefOutput = observedReply; orbState = 'ready'
    const { container } = render(<HomeTab onNavigate={() => {}} />)
    expect(screen.getByRole('heading', { name: observedReply })).toBeInTheDocument()
    expect(container.querySelector('.glass-orb-wrap')?.closest('.glass-results')).toBeNull()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Read full answer' }))
    expect(within(screen.getByRole('region', { name: 'Codex response' })).getByText(observedReply)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Close details' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  it('conceals responses during processing and offers cancellation without erasing input', () => {
    briefStatus = 'running'; orbState = 'thinking'
    const { container } = render(<HomeTab onNavigate={() => {}} />)
    fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'What the fuck is this thing actually doing?' } })
    expect(container.querySelector('.glass-home')).toHaveAttribute('data-immersive', 'true')
    expect(container.querySelector('.glass-results')).toHaveAttribute('hidden')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel request' }))
    expect(reset).toHaveBeenCalledOnce()
    expect(screen.getByLabelText('Ask Codex')).toHaveValue('What the fuck is this thing actually doing?')
  })
  it('shows a genuine failure with a retry and retained draft', () => {
    briefStatus = 'error'; briefOutput = 'Daily Brief unavailable'; orbState = 'blocked'
    render(<HomeTab onNavigate={() => {}} />)
    expect(screen.getByText('Daily Brief unavailable')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

it('retains the draft and actual displayed response across Home navigation within one account session', () => {
  missions = []
  briefStatus = 'done'; briefOutput = observedReply
  function SessionHarness() {
    const [home, setHome] = useState(emptyHomeSession)
    const [visible, setVisible] = useState(true)
    return <><button onClick={() => setVisible(value => !value)}>Toggle Home</button>{visible && <HomeTab onNavigate={() => {}} session={home} onSessionChange={setHome} />}</>
  }
  render(<SessionHarness />)
  fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'What the fuck is this thing actually doing?' } })
  fireEvent.click(screen.getByRole('button', { name: 'Toggle Home' }))
  briefStatus = 'idle'; briefOutput = ''
  fireEvent.click(screen.getByRole('button', { name: 'Toggle Home' }))
  expect(screen.getByLabelText('Ask Codex')).toHaveValue('What the fuck is this thing actually doing?')
  expect(screen.getByRole('heading', { name: observedReply })).toBeInTheDocument()
})

it('allows a new submission after cancelling a still-pending client run', async () => {
  missions = []
  let finish: (value: boolean) => void = () => {}
  run.mockImplementationOnce(() => new Promise<boolean>(resolve => { finish = resolve }))
  const { rerender } = render(<HomeTab onNavigate={() => {}} />)
  fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'What the fuck is this thing actually doing?' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  expect(run).toHaveBeenCalledTimes(1)
  briefStatus = 'running'; orbState = 'thinking'
  rerender(<HomeTab onNavigate={() => {}} />)
  fireEvent.click(screen.getByRole('button', { name: 'Cancel request' }))
  briefStatus = 'idle'; orbState = 'idle'
  rerender(<HomeTab onNavigate={() => {}} />)
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  expect(run).toHaveBeenCalledTimes(2)
  await act(async () => finish(false))
})

it('keeps complete long source text in the response region without truncation', () => {
  // Existing canonical reference text is a layout input, not an invented AI answer.
  // Pinned to the North Star entry: "longest entry" changed when a casebook record grew.
  const source = getAllEntries().find(entry => entry.content.includes('The Cookbook remains the doctrine owner.'))!
  expect(source.content.length).toBeGreaterThan(1000)
  const home = { ...emptyHomeSession(), reply: { question: '', text: source.content, label: source.title, provider: '' } }
  render(<HomeTab onNavigate={() => {}} session={home} />)
  expect(screen.queryByRole('region', { name: 'Codex response' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Read full answer' }))
  const region = screen.getByRole('region', { name: 'Codex response' })
  expect(region.querySelector('.glass-output-text')?.textContent).toContain('The Cookbook remains the doctrine owner.')
  expect(region.querySelector('.glass-output-text a')).toBeTruthy()
  expect(screen.getByRole('textbox', { name: 'Ask Codex' })).toBeInTheDocument()
})

it('tracks a small iPhone visual viewport and keyboard resizing without moving the composer into the response scroller', () => {
  const previous = Object.getOwnPropertyDescriptor(window, 'visualViewport')
  const viewport = Object.assign(new EventTarget(), { height: 664, offsetTop: 0 })
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport })
  const { unmount, container } = render(<HomeTab onNavigate={() => {}} />)
  try {
    expect(document.documentElement.style.getPropertyValue('--codex-viewport-height')).toBe('664px')
    const field = screen.getByRole('textbox', { name: 'Ask Codex' })
    act(() => field.focus())
    expect(document.documentElement.dataset.homeComposing).toBe('true')
    viewport.height = 340; viewport.offsetTop = 18
    act(() => viewport.dispatchEvent(new Event('resize')))
    expect(document.documentElement.dataset.homeKeyboard).toBe('true')
    expect(document.documentElement.style.getPropertyValue('--codex-viewport-height')).toBe('340px')
    expect(document.documentElement.style.getPropertyValue('--codex-viewport-top')).toBe('0px')
    expect(document.documentElement.style.getPropertyValue('--codex-composer-bottom')).toBe(
      String(Math.max(0, window.innerHeight - 340 - 18)) + 'px'
    )
    expect(container.querySelector('.glass-dock')?.closest('.glass-results')).toBeNull()
    unmount()
    expect(document.documentElement.style.getPropertyValue('--codex-viewport-height')).toBe('')
  } finally {
    if (previous) Object.defineProperty(window, 'visualViewport', previous)
    else Reflect.deleteProperty(window, 'visualViewport')
  }
})

it('keeps the composer attached when iOS shrinks both innerHeight and visualViewport', () => {
  const previous = Object.getOwnPropertyDescriptor(window, 'visualViewport')
  const previousInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight')
  const viewport = Object.assign(new EventTarget(), { height: 740, offsetTop: 0 })
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport })
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 740 })
  const { unmount } = render(<HomeTab onNavigate={() => {}} />)
  try {
    const field = screen.getByRole('textbox', { name: 'Ask Codex' })
    fireEvent.click(screen.getByRole('button', { name: 'Open tools' }))
    expect(screen.getByRole('menu', { name: 'Tools' })).toBeInTheDocument()
    act(() => field.focus())
    expect(document.documentElement.dataset.homeComposing).toBe('true')
    expect(screen.queryByRole('menu', { name: 'Tools' })).toBeNull()
    viewport.height = 362
    viewport.offsetTop = 46
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 362 })
    act(() => viewport.dispatchEvent(new Event('resize')))
    expect(document.documentElement.dataset.homeKeyboard).toBe('true')
    expect(document.documentElement.style.getPropertyValue('--codex-viewport-height')).toBe('362px')
    expect(document.documentElement.style.getPropertyValue('--codex-viewport-top')).toBe('0px')
    expect(document.documentElement.style.getPropertyValue('--codex-composer-bottom')).toBe('0px')
    viewport.offsetTop = 54
    act(() => viewport.dispatchEvent(new Event('scroll')))
    expect(document.documentElement.style.getPropertyValue('--codex-viewport-top')).toBe('0px')
    expect(document.documentElement.style.getPropertyValue('--codex-composer-bottom')).toBe('0px')
    expect(field).toBeInTheDocument()
    act(() => field.blur())
    expect(document.documentElement.dataset.homeComposing).toBeUndefined()
    expect(document.documentElement.dataset.homeKeyboard).toBeUndefined()
    unmount()
    expect(document.documentElement.dataset.homeViewport).toBeUndefined()
  } finally {
    if (previous) Object.defineProperty(window, 'visualViewport', previous)
    else Reflect.deleteProperty(window, 'visualViewport')
    if (previousInnerHeight) Object.defineProperty(window, 'innerHeight', previousInnerHeight)
    else Reflect.deleteProperty(window, 'innerHeight')
  }
})

it('reanchors the dock for an embedded iOS browser whose layout viewport stays tall', () => {
  const previous = Object.getOwnPropertyDescriptor(window, 'visualViewport')
  const previousInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight')
  const viewport = Object.assign(new EventTarget(), { height: 820, offsetTop: 0 })
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport })
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 820 })
  const { unmount } = render(<HomeTab onNavigate={() => {}} />)
  try {
    const field = screen.getByRole('textbox', { name: 'Ask Codex' })
    act(() => field.focus())
    viewport.height = 400
    viewport.offsetTop = 205
    act(() => viewport.dispatchEvent(new Event('resize')))
    expect(document.documentElement.style.getPropertyValue('--codex-composer-bottom')).toBe('215px')
    expect(document.documentElement.style.getPropertyValue('--codex-viewport-top')).toBe('0px')
    viewport.offsetTop = 245
    act(() => viewport.dispatchEvent(new Event('scroll')))
    expect(document.documentElement.style.getPropertyValue('--codex-composer-bottom')).toBe('175px')
    act(() => field.blur())
    expect(document.documentElement.style.getPropertyValue('--codex-composer-bottom')).toBe('0px')
    unmount()
    expect(document.documentElement.style.getPropertyValue('--codex-composer-bottom')).toBe('')
  } finally {
    if (previous) Object.defineProperty(window, 'visualViewport', previous)
    else Reflect.deleteProperty(window, 'visualViewport')
    if (previousInnerHeight) Object.defineProperty(window, 'innerHeight', previousInnerHeight)
    else Reflect.deleteProperty(window, 'innerHeight')
  }
})

it('continues the same draft and exchange from Home into Mission', async () => {
  function SharedConversation() {
    const [session, setSession] = useState<HomeSession>({ ...emptyHomeSession(), reply: { question: 'How do I talk to you best?', text: '**Tell me what you want to accomplish.**', label: 'Ask Codex', provider: 'test' } })
    const [view, setView] = useState<'home' | 'mission'>('home')
    return <HomeTab key={view} variant={view} session={session} onSessionChange={setSession} onNavigate={id => setView(id === 'mission' ? 'mission' : 'home')} />
  }
  render(<SharedConversation />)
  fireEvent.change(screen.getByRole('textbox', { name: 'Ask Codex' }), { target: { value: 'Can we continue here?' } })
  fireEvent.click(screen.getByRole('button', { name: 'Open Mission' }))
  expect(screen.getByRole('region', { name: 'Project conversation' })).toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'Ask Codex' })).toHaveValue('Can we continue here?')
  fireEvent.click(screen.getByRole('button', { name: /^History/ }))
  expect(within(screen.getByRole('region', { name: 'Session history' })).getByText('Tell me what you want to accomplish.').tagName).toBe('STRONG')
  fireEvent.click(screen.getByRole('button', { name: 'Continue conversation' }))
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Send' })))
  expect(run).toHaveBeenCalledWith('question', expect.objectContaining({ question: 'Can we continue here?', conversationMissionId: 'm1', conversation: [{ role: 'user', text: 'How do I talk to you best?' }, { role: 'assistant', text: '**Tell me what you want to accomplish.**' }] }), 'Ask Codex')
})

it('keeps a Primary beyond the first forty projects aligned with its request context', async () => {
  missions = Array.from({ length: 45 }, (_, index) => ({ id: `m${index}`, title: `Project ${index}`, state: index === 44 ? 'primary' : 'parked' }))
  render(<HomeTab onNavigate={() => {}} />)
  fireEvent.change(screen.getByRole('textbox', { name: 'Ask Codex' }), { target: { value: 'What next?' } })
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Send' })))
  const payload = (run.mock.calls as unknown as unknown[][])[0][1] as { missionIds: string[]; missions: { title: string }[]; conversationMissionId: string }
  expect(payload.missionIds).toHaveLength(40)
  expect(payload.conversationMissionId).toBe('m44')
  expect(payload.missionIds[0]).toBe('m44')
  expect(payload.missions[0].title).toBe('Project 44')
})

it('renders model image markup as text without requesting an external image', () => {
  render(<HomeTab onNavigate={() => {}} session={{ ...emptyHomeSession(), reply: { question: '', text: '![Project illustration](https://example.test/image)', label: 'Answer', provider: '' } }} />)
  fireEvent.click(screen.getByRole('button', { name: 'Read full answer' }))
  const region = screen.getByRole('region', { name: 'Codex response' })
  expect(within(region).getByText('Project illustration')).toBeInTheDocument()
  expect(region.querySelector('img')).toBeNull()
})

it('keeps a completed answer visibly reachable in the Mission conversation', () => {
  render(<HomeTab variant="mission" onNavigate={() => {}} session={{ ...emptyHomeSession(), reply: { question: 'Continue?', text: 'We can continue with your saved project.', label: 'Ask Codex', provider: 'test' } }} />)
  expect(screen.getByRole('heading', { name: 'We can continue with your saved project.' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Read full answer' })).toBeInTheDocument()
})

describe('explicit conversation intelligence choice', () => {
  it('defaults to Economy and sends the selected tier without changing the question', () => {
    missions = []
    render(<HomeTab onNavigate={() => {}} />)
    fireEvent.focus(screen.getByLabelText('Ask Codex'))
    expect(screen.getByRole('button', { name: 'Economy' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'What the fuck is this thing actually doing?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Deep' }))
    expect(screen.getByRole('button', { name: 'Deep' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(run).toHaveBeenCalledWith('question', expect.objectContaining({ tier: 'deep', question: 'What the fuck is this thing actually doing?' }), 'Ask Codex')
  })
  it('can return to Economy before sending', () => {
    missions = []
    render(<HomeTab onNavigate={() => {}} />)
    fireEvent.focus(screen.getByLabelText('Ask Codex'))
    fireEvent.click(screen.getByRole('button', { name: 'Deep' }))
    fireEvent.click(screen.getByRole('button', { name: 'Economy' }))
    fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'How do I talk to you best?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(run).toHaveBeenCalledWith('question', expect.objectContaining({ tier: 'routine' }), 'Ask Codex')
  })


  it('saves the structured proposed action instead of the answer excerpt', async () => {
    const session = {
      ...emptyHomeSession(),
      reply: {
        question: 'What is next?',
        text: 'The export is the blocker. Finish that before anything else.',
        label: 'Live Codex',
        provider: 'Economy · Claude · test',
        actionTitle: 'Open the export and run one missing test.',
      },
    }
    render(<HomeTab onNavigate={() => {}} session={session} />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save as my next action' }))
    })
    expect(actionRows).toHaveLength(1)
    expect(actionRows[0]).toMatchObject({
      mission_id: 'm1',
      action_title: 'Open the export and run one missing test.',
      status: 'TODO',
    })
  })

  it('saves a conversation reply as the next action for the Primary mission with failure recovery and no duplicate rows', async () => {
    const navigate = vi.fn()
    const onProjectChange = vi.fn()
    const session = {
      ...emptyHomeSession(),
      reply: {
        question: 'What is my next move?',
        text: 'Save the recommended move as your next action and verify it on your phone.',
        label: 'Ask Codex',
        provider: 'test',
      },
    }
    render(<HomeTab onNavigate={navigate} onProjectChange={onProjectChange} session={session} />)

    actionInsertError = { message: 'Temporary network glitch' }
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save as my next action' }))
    })
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save this response as your next action. Your conversation is still here — retry when ready.')
    expect(actionRows).toHaveLength(0)

    actionInsertError = null
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Retry saving next action' }))
      fireEvent.click(screen.getByRole('button', { name: 'Retry saving next action' }))
    })
    expect(actionRows).toHaveLength(1)
    expect(actionRows[0]).toMatchObject({
      mission_id: 'm1',
      action_title: 'Save the recommended move as your next action and verify it on your phone.',
      status: 'TODO',
      is_next_action: true,
    })
    expect(onProjectChange).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/Saved as your next action for/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Open in Mission' }))
    expect(navigate).toHaveBeenCalledWith('mission')
  })
})

describe('Home native composer file upload', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('activates the native file picker from Plus → Photos, camera or files without navigating away from Home', () => {
    const navigate = vi.fn()
    render(<HomeTab onNavigate={navigate} />)
    fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'Keep my draft intact' } })
    const fileInput = screen.getByLabelText('Attach files') as HTMLInputElement
    const clickSpy = vi.spyOn(fileInput, 'click').mockImplementation(() => {})

    fireEvent.click(screen.getByRole('button', { name: 'Open tools' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Photos, camera or files' }))

    expect(clickSpy).toHaveBeenCalledOnce()
    expect(navigate).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog', { name: 'Codex tools' })).toBeNull()
    expect(screen.getByLabelText('Ask Codex')).toHaveValue('Keep my draft intact')
    clickSpy.mockRestore()
  })

  it('preserves draft and staged attachments on picker cancellation, previews multiple attachments, and supports removal', async () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-photo')
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    try {
      render(<HomeTab onNavigate={() => {}} />)
      fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'Review these files' } })
      const fileInput = screen.getByLabelText('Attach files') as HTMLInputElement

      const photo = new File([new Uint8Array(12_000)], 'shot.jpg', { type: 'image/jpeg' })
      const doc = new File(['Requirements list'], 'notes.md', { type: 'text/markdown' })
      await act(async () => {
        fireEvent.change(fileInput, { target: { files: [photo, doc] } })
      })

      const list = screen.getByRole('list', { name: 'Attached files' })
      expect(within(list).getAllByRole('listitem')).toHaveLength(2)
      expect(within(list).getByAltText('shot.jpg')).toHaveAttribute('src', 'blob:mock-photo')
      expect(within(list).getByText('notes.md')).toBeInTheDocument()
      expect(screen.getByText(/2 files · .*Analyzed once, not stored/)).toBeInTheDocument()

      // Simulated picker cancellation (empty selection) preserves everything.
      await act(async () => {
        fireEvent.change(fileInput, { target: { files: [] } })
      })
      expect(within(list).getAllByRole('listitem')).toHaveLength(2)
      expect(screen.getByLabelText('Ask Codex')).toHaveValue('Review these files')

      // Removing an attachment revokes its preview URL and keeps the remaining file.
      fireEvent.click(screen.getByRole('button', { name: 'Remove shot.jpg' }))
      expect(revokeSpy).toHaveBeenCalledWith('blob:mock-photo')
      expect(within(list).getAllByRole('listitem')).toHaveLength(1)
      expect(within(list).getByText('notes.md')).toBeInTheDocument()
    } finally {
      createSpy.mockRestore()
      revokeSpy.mockRestore()
    }
  })

  it('rejects unsupported formats explicitly and blocks sending oversized combined files', async () => {
    render(<HomeTab onNavigate={() => {}} />)
    const fileInput = screen.getByLabelText('Attach files') as HTMLInputElement

    await act(async () => {
      fireEvent.change(fileInput, {
        target: {
          files: [
            new File(['zip'], 'archive.zip', { type: 'application/zip' }),
            new File([new Uint8Array(5 * 1024 * 1024)], 'huge.pdf', { type: 'application/pdf' }),
          ],
        },
      })
    })

    expect(screen.getByText(/Unsupported file type.*archive\.zip/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Remove huge.pdf' })).toBeInTheDocument()
  })

  it('analyzes attached files without navigating, labels analysis as temporary, and grounds follow-up questions honestly', async () => {
    const navigate = vi.fn()
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        text: 'Observed evidence: **3 prints** are listed in `checklist.md`.',
        provider: 'anthropic',
        model: 'claude-sonnet-5-5',
      }),
    }))
    vi.stubGlobal('fetch', fetchMock)

    function SessionHarness() {
      const [session, setSession] = useState(emptyHomeSession)
      return <HomeTab onNavigate={navigate} session={session} onSessionChange={setSession} />
    }

    render(<SessionHarness />)
    const fileInput = screen.getByLabelText('Attach files') as HTMLInputElement
    const doc = new File(['- Print 1\n- Print 2\n- Print 3'], 'checklist.md', { type: 'text/markdown' })
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [doc] } })
    })

    // Accompanying question is optional: Send is enabled immediately with just a file.
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled()
    fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'How many prints are listed?' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    })

    expect(navigate).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledOnce()
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/analyze')
    const form = init.body as FormData
    expect(form.get('instruction')).toBe('How many prints are listed?')
    expect((form.getAll('files')[0] as File).name).toBe('checklist.md')

    // Temporary provenance is explicit, staged attachments cleared, and answer displayed in place.
    expect(screen.queryByRole('list', { name: 'Attached files' })).toBeNull()
    expect(screen.getByText('Attachment analysis · Temporary (not stored) · Excerpt')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Observed evidence: 3 prints are listed in checklist\.md\./ })).toBeInTheDocument()

    // Full-answer modal keeps heading short and places rationale/file handling in expandable details.
    fireEvent.click(screen.getByRole('button', { name: 'Read full answer' }))
    const dialog = screen.getByRole('dialog', { name: 'Attachment analysis' })
    expect(within(dialog).getByRole('heading', { name: 'Attachment analysis' })).toBeInTheDocument()
    expect(within(dialog).getByText('Economy · Claude · claude-sonnet-5-5')).toBeInTheDocument()
    expect(within(dialog).getByText('Model selection & file details')).toBeInTheDocument()
    expect(within(dialog).getByText(/checklist\.md \(29 B\)/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close details' }))

    // Conversational follow-up grounds /api/brief in the explicitly identified temporary analysis.
    fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'Which one should I frame first?' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    })
    expect(run).toHaveBeenCalledWith(
      'question',
      expect.objectContaining({
        question: 'Which one should I frame first?',
        conversation: [
          {
            role: 'user',
            text: 'Attached temporarily (not stored): checklist.md — How many prints are listed?',
          },
          {
            role: 'assistant',
            text: expect.stringContaining('[Temporary attachment analysis of checklist.md; original file(s) were not stored and are not re-read in follow-up turns]'),
          },
        ],
      }),
      'Ask Codex',
    )
  })

  it('retains attachments and draft on analysis failure and on 403 non-owner denial', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({ error: 'Analysis unavailable.' }) })
      .mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: 'Forbidden' }) })
    vi.stubGlobal('fetch', fetchMock)

    render(<HomeTab onNavigate={() => {}} />)
    const fileInput = screen.getByLabelText('Attach files') as HTMLInputElement
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [new File(['abc'], 'draft.txt', { type: 'text/plain' })] } })
    })
    fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'Check this draft' } })

    // 503 failure retains file + draft and offers Try again.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    })
    expect(screen.getByText('Analysis unavailable.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove draft.txt' })).toBeInTheDocument()
    expect(screen.getByLabelText('Ask Codex')).toHaveValue('Check this draft')

    // Retry hits 403 -> retains file + draft and shows sign-in recovery.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    })
    expect(screen.getByText(/only available on the owner account/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in to your existing account' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove draft.txt' })).toBeInTheDocument()
    expect(screen.getByLabelText('Ask Codex')).toHaveValue('Check this draft')
  })
})

describe('saved-action Markdown rendering', () => {
  it('renders saved-action title and return-note Markdown cleanly without raw syntax or image requests', () => {
    missions = [{ id: 'm1', title: 'Real mission', state: 'primary', finishLine: 'Published' }]
    actionRows.push({
      id: 'a1',
      mission_id: 'm1',
      action_title: 'Review **file upload** in `HomeTab.tsx`',
      status: 'TODO',
      resume_note: '**Next step:** verify `POST /api/analyze` ![diagram](https://example.test/x.png)',
    })
    render(<HomeTab onNavigate={() => {}} />)
    openDelta()
    const card = screen.getByRole('region', { name: 'What matters now' })
    const strong = within(card).getByText('file upload')
    expect(strong.tagName).toBe('STRONG')
    expect(within(card).getByText('HomeTab.tsx').tagName).toBe('CODE')
    expect(card.textContent).not.toContain('**file upload**')
    expect(within(card).getByText('Next step:').tagName).toBe('STRONG')
    expect(card.querySelector('img')).toBeNull()
  })
})

describe('PR #210 visual polish: orb precedence, active processing, and modal hierarchy', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('clears composer-expanded hiding during active photo analysis and restores draft & photo on cancel', async () => {
    let resolveFetch: (value: unknown) => void = () => {}
    const fetchMock = vi.fn(() => new Promise(resolve => { resolveFetch = resolve }))
    vi.stubGlobal('fetch', fetchMock)

    const { container } = render(<HomeTab onNavigate={() => {}} />)
    const textarea = screen.getByLabelText('Ask Codex')
    const longPrompt = 'Evaluate lighting, composition, and print readiness across all highlights and shadow regions.\nKeep the critique direct.'
    fireEvent.change(textarea, { target: { value: longPrompt } })
    expect(container.querySelector('.glass-home')).toHaveAttribute('data-composer-expanded', 'true')

    const fileInput = screen.getByTestId('home-attachment-input') as HTMLInputElement
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [new File([new Uint8Array(2048)], 'portrait.jpg', { type: 'image/jpeg' })] } })
    })

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    })

    const homeEl = container.querySelector('.glass-home')!
    expect(homeEl).toHaveAttribute('data-busy', 'true')
    expect(homeEl).toHaveAttribute('data-immersive', 'true')
    // Active processing MUST take precedence over composer expansion so the orb never hides.
    expect(homeEl).not.toHaveAttribute('data-composer-expanded')
    expect(screen.getByText('Analyzing photo…')).toBeInTheDocument()
    expect(screen.getByText(/portrait\.jpg · 2\.0 KB/)).toBeInTheDocument()

    // Cancelling keeps both the submitted draft and staged photo intact.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel request' }))
    expect(screen.getByLabelText('Ask Codex')).toHaveValue(longPrompt)
    expect(screen.getByRole('button', { name: 'Remove portrait.jpg' })).toBeInTheDocument()

    // Resolve dangling mock cleanly.
    resolveFetch({ ok: false, status: 500, json: async () => ({}) })
  })

  it('uses short Photo analysis title and expandable model-selection details for image replies and legacy restored labels', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        text: 'Balanced natural light on the subject; slight highlight clipping on the shoulder.',
        provider: 'anthropic',
        model: 'claude-sonnet-5-5',
        tier: 'routine',
        selection: { rationale: 'Economy: efficient vision-capable Claude model for routine analysis.' },
      }),
    }))
    vi.stubGlobal('fetch', fetchMock)

    function SessionHarness() {
      const [session, setSession] = useState(emptyHomeSession)
      return <HomeTab onNavigate={() => {}} session={session} onSessionChange={setSession} />
    }

    render(<SessionHarness />)
    const fileInput = screen.getByTestId('home-attachment-input') as HTMLInputElement
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [new File([new Uint8Array(1024)], 'studio.jpg', { type: 'image/jpeg' })] } })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    })

    expect(screen.getByText('Photo analysis · Temporary (not stored) · Excerpt')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Read full answer' }))
    const dialog = screen.getByRole('dialog', { name: 'Photo analysis' })
    const heading = within(dialog).getByRole('heading', { name: 'Photo analysis' })
    expect(heading.textContent).toBe('Photo analysis')
    expect(within(dialog).getByText('Economy · Claude · claude-sonnet-5-5')).toBeInTheDocument()
    expect(within(dialog).getByText('Temporary · not stored')).toBeInTheDocument()
    expect(within(dialog).getByText(/Economy: efficient vision-capable Claude model/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Continue conversation' })).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close details' }))
  })

  it('normalizes legacy concatenated attachment labels into a short modal heading', () => {
    const legacySession: HomeSession = {
      ...emptyHomeSession(),
      reply: {
        question: 'Attached temporarily (not stored): portrait.jpg — Critique lighting',
        text: 'Strong rim light and clean background separation.',
        label: 'Attachment analysis · temporary file (not stored) · Economy: efficient vision-capable Claude model · Processed once by Claude for this analysis; this app stores only the analysis, not the file.',
        provider: 'Economy · Claude · claude-sonnet-5-5',
        attachments: [{ name: 'portrait.jpg', size: 150_000 }],
      },
    }
    render(<HomeTab onNavigate={() => {}} session={legacySession} />)
    fireEvent.click(screen.getByRole('button', { name: 'Read full answer' }))
    const dialog = screen.getByRole('dialog', { name: 'Photo analysis' })
    expect(within(dialog).getByRole('heading', { name: 'Photo analysis' })).toBeInTheDocument()
    expect(within(dialog).getByText(/Economy: efficient vision-capable Claude model/)).toBeInTheDocument()
  })
})

it('starts a new conversation without losing the draft or the earlier conversation', () => {
  missions = []
  const earlier = { question: 'Where is the print list?', text: 'In Mission, saved yesterday.', label: 'Answer', provider: 'p' }
  function SessionHarness() {
    const [home, setHome] = useState<HomeSession>({ ...emptyHomeSession('a'), reply: earlier })
    return <HomeTab onNavigate={() => {}} session={home} onSessionChange={setHome} />
  }
  render(<SessionHarness />)
  fireEvent.change(screen.getByLabelText('Ask Codex'), { target: { value: 'An unsent thought' } })
  fireEvent.click(screen.getByRole('button', { name: 'New conversation' }))
  expect(screen.queryByRole('heading', { name: 'In Mission, saved yesterday.' })).not.toBeInTheDocument()
  expect(screen.getByLabelText('Ask Codex')).toHaveValue('An unsent thought')
  expect(screen.getByLabelText('Ask Codex')).toHaveFocus()
  expect(screen.getByRole('button', { name: 'History · 1' })).toBeInTheDocument()
  // The context-row chip leaves once the conversation is fresh; the start row stays and only focuses the composer.
  expect(screen.getAllByRole('button', { name: 'New conversation' })).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'New conversation' }))
  expect(screen.getByLabelText('Ask Codex')).toHaveValue('An unsent thought')
  expect(screen.getByLabelText('Ask Codex')).toHaveFocus()
  expect(screen.getByRole('button', { name: 'History · 1' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'History · 1' }))
  fireEvent.click(screen.getByRole('button', { name: 'Continue this conversation' }))
  expect(screen.getByRole('heading', { name: 'In Mission, saved yesterday.' })).toBeInTheDocument()
})

it('keeps New conversation and Continue unavailable while live voice is running', () => {
  missions = []
  forcedLivePhase = 'listening'
  const earlier = { question: 'Where is the print list?', text: 'In Mission, saved yesterday.', label: 'Answer', provider: 'p' }
  const later = { question: 'And the frames?', text: 'Not recorded yet.', label: 'Answer', provider: 'p' }
  const session: HomeSession = { ...startNewConversation({ ...emptyHomeSession('a'), reply: earlier }), reply: later }
  const onLock = vi.fn()
  const { unmount } = render(<HomeTab variant="mission" onNavigate={() => {}} session={session} onConversationLockChange={onLock} />)
  expect(onLock).toHaveBeenLastCalledWith('voice')
  // A live session keeps its own transcript and context; switching conversations
  // underneath it would stamp that transcript into the other conversation.
  expect(screen.getByRole('button', { name: 'New conversation' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: /^History/ }))
  expect(screen.getByRole('button', { name: 'Continue this conversation' })).toBeDisabled()
  unmount()
  expect(onLock).toHaveBeenLastCalledWith(null)
})
