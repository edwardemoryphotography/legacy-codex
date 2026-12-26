import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import CodexApp from './CodexApp'
import { useState } from 'react'

vi.mock('@/lib/supabase/client', () => ({ supabase: { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) } } }))

vi.mock('./tabs/MissionTab', () => ({ default: ({ onMissionChange }: { onMissionChange?: () => void }) => <button onClick={onMissionChange}>Commit workspace change</button> }))
vi.mock('./tabs/HomeTab', () => ({ default: function TestConversation({ projectRevision = 0, onLiveVoiceStateChange }: { projectRevision?: number; onLiveVoiceStateChange?: (state: { active: boolean; phase: string; transportState: string; connected: boolean; muted: boolean; micState: string; micLive: boolean; label: string; detail: string; hasProposal: boolean; turnCount: number; retainedExchanges: number; suppliedMessages: number; recoveredExchanges: number; directRecoveryAdvisorySent: boolean }) => void }) { const [pending, setPending] = useState(false); return <><p>Glass home</p><button onClick={() => setPending(true)}>{pending ? 'Answer pending' : 'Start question'}</button><button onClick={() => onLiveVoiceStateChange?.({ active: true, phase: 'listening', transportState: 'connected', connected: true, muted: false, micState: 'live', micLive: true, label: 'Listening', detail: '', hasProposal: true, turnCount: 1, retainedExchanges: 1, suppliedMessages: 2, recoveredExchanges: 0, directRecoveryAdvisorySent: false })}>Activate live voice</button><span>Project revision {projectRevision}</span></> } }))
vi.mock('./ThemeReview', () => ({ default: () => null }))
vi.mock('./OrbHost', () => ({
  OrbHostProvider: ({ children }: { children: unknown }) => children,
  PersistentOrb: () => null,
}))

afterEach(cleanup)

describe('the top-left menu holds every screen', () => {
  it('opens on Home and reaches Origin Atlas through the menu', () => {
    render(<CodexApp />)
    expect(screen.getByText('Glass home')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    expect(screen.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    expect(document.title).toBe('Legacy Codex')
    fireEvent.click(screen.getByRole('button', { name: 'Origin Atlas' }))
    expect(document.title).toBe('Origin Atlas · Legacy Codex')
    expect(screen.getByTitle('Current human-intent loop')).toHaveAttribute(
      'src',
      '/origin/architecture/index.html#lens=frontend~database',
    )
    expect(screen.queryByText('Glass home')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
  })

  it('closes the menu with Escape', () => {
    render(<CodexApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
  })
})

it('refreshes project data without discarding an in-flight conversation', () => {
  render(<CodexApp />)
  fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
  fireEvent.click(screen.getByRole('button', { name: 'Mission' }))
  fireEvent.click(screen.getByRole('button', { name: 'Continue conversation with Codex' }))
  fireEvent.click(screen.getByRole('button', { name: 'Start question' }))
  fireEvent.click(screen.getByRole('button', { name: 'Commit workspace change' }))
  expect(screen.getByRole('button', { name: 'Answer pending' })).toBeInTheDocument()
  expect(screen.getByText('Project revision 1')).toBeInTheDocument()
})

it('keeps a pending conversation mounted across Home and Mission navigation', () => {
  render(<CodexApp />)
  fireEvent.click(screen.getByRole('button', { name: 'Start question' }))
  for (const name of ['Mission', 'Home']) {
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    fireEvent.click(screen.getByRole('button', { name }))
    if (name === 'Mission') fireEvent.click(screen.getByRole('button', { name: 'Continue conversation with Codex' }))
    expect(screen.getByRole('button', { name: 'Answer pending' })).toBeInTheDocument()
  }
})

it('keeps an active live voice session mounted across Territory navigation and offers Return to voice', () => {
  const { container } = render(<CodexApp />)
  fireEvent.click(screen.getByRole('button', { name: 'Activate live voice' }))
  expect(container.querySelector('.codex-shell')).toHaveAttribute('data-voice-immersive', 'true')
  fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
  fireEvent.click(screen.getByRole('button', { name: 'Territory' }))
  // Persistent indicator appears on non-Home screen and HomeTab stays mounted (hidden) so voice is not torn down.
  expect(screen.getByRole('region', { name: 'Active live voice session' })).toBeInTheDocument()
  expect(screen.getByText('Live voice · Listening')).toBeInTheDocument()
  expect(screen.getByText(/Microphone live · Connected · live audio metered while connected · 1 exchange retained · 2 messages supplied to backend reasoning/)).toBeInTheDocument()
  expect(screen.getByText('Proposal ready')).toBeInTheDocument()
  expect(document.getElementById('home-conversation')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Return to voice' }))
  expect(screen.queryByRole('region', { name: 'Active live voice session' })).not.toBeInTheDocument()
  expect(screen.getByText('Glass home')).toBeInTheDocument()
})

describe('Phase 0: links, saved preferences and menu focus', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/')
    localStorage.clear()
    document.documentElement.removeAttribute('data-density')
    document.documentElement.style.removeProperty('--nd-font-scale')
  })

  it('opens a copied Codex link, drops it when leaving Codex, and returns to the same entry', () => {
    window.history.replaceState(null, '', '/#codex=root.north-star')
    const { container } = render(<CodexApp />)
    expect(container.querySelector('.codex-shell')).toHaveAttribute('data-screen', 'codex')
    expect(window.location.hash).toBe('#codex=root.north-star')
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Home' }))
    expect(window.location.hash).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Codex' }))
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

  it('makes the screen behind the open menu unreachable, then returns focus to the menu button', () => {
    const { container } = render(<CodexApp />)
    const shell = container.querySelector('.codex-shell')
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    expect(shell).toHaveAttribute('inert')
    expect(shell).not.toContainElement(screen.getByRole('dialog', { name: 'Menu' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(shell).not.toHaveAttribute('inert')
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveFocus()
  })
})
