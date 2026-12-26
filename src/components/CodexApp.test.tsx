import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import CodexApp from './CodexApp'
import { useState } from 'react'

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            limit: async () => ({ data: [], error: null }),
          }),
          in: () => ({
            order: () => ({
              limit: async () => ({ data: [], error: null }),
            }),
          }),
        }),
      }),
    }),
  },
}))

vi.mock('./tabs/MissionTab', () => ({ default: ({ onMissionChange }: { onMissionChange?: () => void }) => <button onClick={onMissionChange}>Commit workspace change</button> }))
vi.mock('./tabs/HomeTab', () => ({ default: function TestConversation({ projectRevision = 0, onLiveVoiceStateChange, onConversationLockChange }: { onConversationLockChange?: (lock: 'voice' | 'busy' | null) => void; projectRevision?: number; onLiveVoiceStateChange?: (state: { active: boolean; phase: string; transportState: string; connected: boolean; muted: boolean; micState: string; micLive: boolean; label: string; detail: string; hasProposal: boolean; turnCount: number; retainedExchanges: number; suppliedMessages: number; recoveredExchanges: number; directRecoveryAdvisorySent: boolean }) => void }) { const [pending, setPending] = useState(false); return <><p>Glass home</p><button onClick={() => setPending(true)}>{pending ? 'Answer pending' : 'Start question'}</button><button onClick={() => onLiveVoiceStateChange?.({ active: true, phase: 'listening', transportState: 'connected', connected: true, muted: false, micState: 'live', micLive: true, label: 'Listening', detail: '', hasProposal: true, turnCount: 1, retainedExchanges: 1, suppliedMessages: 2, recoveredExchanges: 0, directRecoveryAdvisorySent: false })}>Activate live voice</button><button onClick={() => onConversationLockChange?.('voice')}>Lock for voice</button><button onClick={() => onConversationLockChange?.('busy')}>Lock for answer</button><button onClick={() => onConversationLockChange?.(null)}>Unlock</button><span>Project revision {projectRevision}</span></> } }))
vi.mock('./ThemeReview', () => ({ default: () => null }))
vi.mock('./OrbHost', () => ({
  OrbHostProvider: ({ children }: { children: unknown }) => children,
  PersistentOrb: () => null,
}))

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
  localStorage.clear()
  document.documentElement.removeAttribute('data-density')
  document.documentElement.style.removeProperty('--nd-font-scale')
})

describe('Phase 1 persistent navigation, Library & Tools, Command Palette, and + Capture', () => {
  it('exposes persistent Now | Missions | Territory | + Capture nav and reaches Origin Atlas via Library & Tools', () => {
    render(<CodexApp />)
    expect(screen.getByText('Glass home')).toBeInTheDocument()

    const mobileNav = screen.getByRole('navigation', { name: 'Mobile primary navigation' })
    expect(within(mobileNav).getByRole('button', { name: 'Now' })).toHaveAttribute('aria-current', 'page')
    expect(within(mobileNav).getByRole('button', { name: 'Missions' })).toBeInTheDocument()
    expect(within(mobileNav).getByRole('button', { name: 'Territory' })).toBeInTheDocument()
    expect(within(mobileNav).getByRole('button', { name: '+ Capture' })).toBeInTheDocument()

    fireEvent.click(screen.getAllByRole('button', { name: 'Library & Tools' })[0])
    const dialog = screen.getByRole('dialog', { name: 'Library & Tools' })
    expect(document.title).toBe('Legacy Codex')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Origin Atlas' }))
    expect(document.title).toBe('Origin Atlas · Legacy Codex')
    expect(screen.getByTitle('Current human-intent loop')).toHaveAttribute(
      'src',
      '/origin/architecture/index.html#lens=frontend~database',
    )
    expect(screen.queryByText('Glass home')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Library & Tools' })).not.toBeInTheDocument()
  })

  it('opens Command Palette on Cmd+K / Ctrl+K and touch Quick jump button, jumping directly to Goose Cookbook', () => {
    const { container } = render(<CodexApp />)
    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    const palette = screen.getByRole('dialog', { name: 'Quick jump' })
    expect(palette).toBeInTheDocument()
    expect(container.querySelector('.codex-shell')).toHaveAttribute('inert')

    const searchInput = within(palette).getByRole('searchbox', { name: 'Search destinations and actions' })
    fireEvent.change(searchInput, { target: { value: 'goose' } })
    fireEvent.click(within(palette).getByRole('option', { name: /North Star — Goose Cookbook/ }))
    expect(screen.queryByRole('dialog', { name: 'Quick jump' })).not.toBeInTheDocument()
    expect(container.querySelector('.codex-shell')).toHaveAttribute('data-screen', 'codex')
    expect(window.location.hash).toBe('#codex=root.north-star')

    // Mobile/touch discoverable trigger opens the same Command Palette
    fireEvent.click(screen.getAllByRole('button', { name: 'Quick jump' })[0])
    expect(screen.getByRole('dialog', { name: 'Quick jump' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Quick jump' })).not.toBeInTheDocument()
  })

  it('opens the portaled Capture Drawer from + Capture, focuses the textarea, and closes on #codex= deep link', async () => {
    const { container } = render(<CodexApp />)
    const mobileNav = screen.getByRole('navigation', { name: 'Mobile primary navigation' })
    fireEvent.click(within(mobileNav).getByRole('button', { name: '+ Capture' }))
    const drawer = screen.getByRole('dialog', { name: 'Quick Capture' })
    expect(drawer).toBeInTheDocument()
    expect(container.querySelector('.codex-shell')).toHaveAttribute('inert')
    expect(container.querySelector('.codex-shell')).not.toContainElement(drawer)
    await waitFor(() => expect(within(drawer).getByRole('textbox')).toHaveFocus())

    window.history.replaceState(null, '', '/#codex=root.north-star')
    fireEvent(window, new Event('hashchange'))
    expect(screen.queryByRole('dialog', { name: 'Quick Capture' })).not.toBeInTheDocument()
    expect(container.querySelector('.codex-shell')).toHaveAttribute('data-screen', 'codex')
    expect(container.querySelector('.codex-shell')).not.toHaveAttribute('inert')
  })

  it('ignores Cmd+K while a native <dialog open> is active and marks secondary library tabs with Here in Command Palette', () => {
    render(<CodexApp />)
    const nativeDialog = document.createElement('dialog')
    nativeDialog.setAttribute('open', '')
    document.body.appendChild(nativeDialog)
    try {
      fireEvent.keyDown(window, { key: 'k', metaKey: true })
      expect(screen.queryByRole('dialog', { name: 'Quick jump' })).not.toBeInTheDocument()
    } finally {
      nativeDialog.remove()
    }

    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    const palette = screen.getByRole('dialog', { name: 'Quick jump' })
    fireEvent.click(within(palette).getByRole('option', { name: /Resumption Log/ }))
    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    const reopened = screen.getByRole('dialog', { name: 'Quick jump' })
    const activeOption = within(reopened).getByRole('option', { name: /Resumption Log/ })
    expect(within(activeOption).getByText('Here')).toBeInTheDocument()
  })

  it('closes Library & Tools with Escape and restores focus', () => {
    const { container } = render(<CodexApp />)
    const shell = container.querySelector('.codex-shell')
    const trigger = screen.getAllByRole('button', { name: 'Library & Tools' })[1]
    fireEvent.click(trigger)
    expect(shell).toHaveAttribute('inert')
    expect(shell).not.toContainElement(screen.getByRole('dialog', { name: 'Library & Tools' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(shell).not.toHaveAttribute('inert')
    expect(trigger).toHaveFocus()
  })
})

it('refreshes project data without discarding an in-flight conversation', () => {
  render(<CodexApp />)
  const mobileNav = screen.getByRole('navigation', { name: 'Mobile primary navigation' })
  fireEvent.click(within(mobileNav).getByRole('button', { name: 'Missions' }))
  fireEvent.click(screen.getByRole('button', { name: 'Continue conversation with Codex' }))
  fireEvent.click(screen.getByRole('button', { name: 'Start question' }))
  fireEvent.click(screen.getByRole('button', { name: 'Commit workspace change' }))
  expect(screen.getByRole('button', { name: 'Answer pending' })).toBeInTheDocument()
  expect(screen.getByText('Project revision 1')).toBeInTheDocument()
})

it('keeps a pending conversation mounted across Now and Missions navigation', () => {
  render(<CodexApp />)
  const mobileNav = screen.getByRole('navigation', { name: 'Mobile primary navigation' })
  fireEvent.click(screen.getByRole('button', { name: 'Start question' }))
  for (const name of ['Missions', 'Now']) {
    fireEvent.click(within(mobileNav).getByRole('button', { name }))
    if (name === 'Missions') fireEvent.click(screen.getByRole('button', { name: 'Continue conversation with Codex' }))
    expect(screen.getByRole('button', { name: 'Answer pending' })).toBeInTheDocument()
  }
})

it('keeps an active live voice session mounted across Territory navigation and offers Return to voice', () => {
  const { container } = render(<CodexApp />)
  const mobileNav = screen.getByRole('navigation', { name: 'Mobile primary navigation' })
  fireEvent.click(screen.getByRole('button', { name: 'Activate live voice' }))
  expect(container.querySelector('.codex-shell')).toHaveAttribute('data-voice-immersive', 'true')
  fireEvent.click(within(mobileNav).getByRole('button', { name: 'Territory' }))
  expect(screen.getByRole('region', { name: 'Active live voice session' })).toBeInTheDocument()
  expect(screen.getByText('Live voice · Listening')).toBeInTheDocument()
  expect(screen.getByText(/Microphone live · Connected · live audio metered while connected · 1 exchange retained · 2 messages supplied to backend reasoning/)).toBeInTheDocument()
  expect(screen.getByText('Proposal ready')).toBeInTheDocument()
  expect(document.getElementById('home-conversation')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Return to voice' }))
  expect(screen.queryByRole('region', { name: 'Active live voice session' })).not.toBeInTheDocument()
  expect(screen.getByText('Glass home')).toBeInTheDocument()
})

it('blocks Start new conversation in Quick jump during live voice or a running answer', () => {
  render(<CodexApp />)
  const openPalette = () => {
    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    return screen.getByRole('option', { name: /Start new conversation/ })
  }
  for (const [lock, reason] of [['Lock for voice', 'End live voice first'], ['Lock for answer', 'Wait for the current answer to finish']]) {
    fireEvent.click(screen.getByText(lock))
    const option = openPalette()
    expect(option).toHaveAttribute('aria-disabled', 'true')
    expect(within(option).getByText(reason)).toBeInTheDocument()
    fireEvent.click(option)
    const search = screen.getByRole('searchbox', { name: 'Search destinations and actions' })
    fireEvent.change(search, { target: { value: 'start new conversation' } })
    fireEvent.keyDown(search, { key: 'Enter' })
    // Neither a tap nor Enter ran it: running an item closes the palette.
    expect(screen.getByRole('dialog', { name: 'Quick jump' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
  }
  fireEvent.click(screen.getByText('Unlock'))
  const option = openPalette()
  expect(option).not.toHaveAttribute('aria-disabled')
  fireEvent.click(option)
  expect(screen.queryByRole('dialog', { name: 'Quick jump' })).not.toBeInTheDocument()
})

it('keeps unsaved Capture text when the drawer is closed and reopened', () => {
  render(<CodexApp />)
  const open = () => {
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Mobile primary navigation' })).getByRole('button', { name: '+ Capture' }))
    return within(screen.getByRole('dialog', { name: 'Quick Capture' }))
  }
  fireEvent.change(open().getByRole('textbox'), { target: { value: 'Half a thought' } })
  fireEvent.click(screen.getByRole('button', { name: 'Close capture' }))
  expect(screen.queryByRole('dialog', { name: 'Quick Capture' })).not.toBeInTheDocument()
  expect(open().getByRole('textbox')).toHaveValue('Half a thought')
  fireEvent.keyDown(document, { key: 'Escape' })
  const drawer = open()
  expect(drawer.getByRole('textbox')).toHaveValue('Half a thought')
  fireEvent.click(drawer.getByRole('button', { name: 'Capture' }))
  expect(drawer.getByRole('textbox')).toHaveValue('')
})

describe('Phase 0 + Phase 1: deep links and saved preferences', () => {
  it('opens a copied Codex link, drops it when leaving Codex, and returns to the same entry', () => {
    window.history.replaceState(null, '', '/#codex=root.north-star')
    const { container } = render(<CodexApp />)
    expect(container.querySelector('.codex-shell')).toHaveAttribute('data-screen', 'codex')
    expect(window.location.hash).toBe('#codex=root.north-star')
    const mobileNav = screen.getByRole('navigation', { name: 'Mobile primary navigation' })
    fireEvent.click(within(mobileNav).getByRole('button', { name: 'Now' }))
    expect(window.location.hash).toBe('')
    fireEvent.click(screen.getAllByRole('button', { name: 'Library & Tools' })[0])
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Library & Tools' })).getByRole('button', { name: 'Codex' }))
    expect(window.location.hash).toBe('#codex=root.north-star')
  })

  it('opens a Codex link pasted into an open tab', () => {
    const { container } = render(<CodexApp />)
    window.history.replaceState(null, '', '/#codex=root.north-star')
    fireEvent(window, new Event('hashchange'))
    expect(container.querySelector('.codex-shell')).toHaveAttribute('data-screen', 'codex')
  })

  it('applies the saved text size and spacing before Controls is opened', () => {
    localStorage.setItem('nd_ux_prefs_v1', JSON.stringify({ density: 'compact', fontScale: 1.12 }))
    render(<CodexApp />)
    expect(document.documentElement).toHaveAttribute('data-density', 'compact')
    expect(document.documentElement.style.getPropertyValue('--nd-font-scale')).toBe('1.12')
  })
})
