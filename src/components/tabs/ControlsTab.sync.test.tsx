/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ControlsTab from './ControlsTab'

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
          single: async () => ({ data: null, error: { code: 'PGRST116' } }),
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
