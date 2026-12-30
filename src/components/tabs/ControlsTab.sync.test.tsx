/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ControlsTab from './ControlsTab'
import { connectMissionSession } from '@/lib/supabase/missionSession'

let upsertError: { message: string } | null = null

vi.mock('@/lib/supabase/missionSession', () => ({
  connectMissionSession: vi.fn(async () => ({ id: 'user-net-1', email: 'person@example.com' })),
  missionConnectionMessage: () => 'Connection unavailable',
}))

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: { user: { id: 'user-net-1' } } } })),
    },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: null }),
          order: () => ({
            limit: async () => ({ data: [], error: null }),
          }),
        }),
      }),
      upsert: async () => (table === 'nd_prefs' ? { error: upsertError } : { error: null }),
      delete: () => ({ eq: async () => ({ error: null }) }),
    }),
  },
}))

vi.mock('@/components/AccountCard', () => ({ default: () => <div>Account card</div> }))

afterEach(() => {
  cleanup()
  localStorage.clear()
  upsertError = null
})

describe('ControlsTab network failure persistence and recovery', () => {
  it('keeps local preferences and alerts when Supabase nd_prefs upsert fails', async () => {
    upsertError = { message: 'Network offline' }
    render(<ControlsTab />)
    await screen.findByText(/Signed in/)

    fireEvent.click(screen.getByRole('button', { name: 'Deep Focus' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Could not sync preferences/)
    })
    // A solid base keeps the message readable over the page background.
    expect(screen.getByRole('alert').getAttribute('style')).toContain('linear-gradient(var(--error-soft), var(--error-soft)) var(--surface)')
    // Positioned, so the fixed ambient glow cannot paint over it.
    expect(screen.getByRole('alert')).toHaveStyle({ position: 'relative' })
    expect(screen.queryByText('Preferences synced.')).not.toBeInTheDocument()
    const saved = JSON.parse(localStorage.getItem('nd_ux_prefs_v1') || '{}') as { density?: string; reducedMotion?: boolean }
    expect(saved.density).toBe('compact')
    expect(saved.reducedMotion).toBe(true)

    // Recover once network returns via Sync now
    upsertError = null
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
    expect(screen.getByText('Sync complete.')).toBeInTheDocument()
  })
})

describe('ControlsTab account status', () => {
  it('does not call an account with no email signed in', async () => {
    vi.mocked(connectMissionSession).mockResolvedValueOnce({ id: 'guest-1', is_anonymous: true } as never)
    render(<ControlsTab />)
    expect(await screen.findByText('This browser only • no email added')).toBeInTheDocument()
    expect(screen.queryByText(/Signed in/)).not.toBeInTheDocument()
  })

  it('offers one sign-in button when no account could be read', async () => {
    vi.mocked(connectMissionSession).mockRejectedValueOnce(new Error('offline'))
    render(<ControlsTab />)
    await screen.findByText('Auth check failed')
    expect(screen.getAllByRole('button', { name: /sign in/i })).toHaveLength(1)
  })
})
