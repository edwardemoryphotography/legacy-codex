/** @vitest-environment jsdom */
import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useBoomerangFinder } from './useBoomerangFinder'

vi.mock('@/lib/supabase/client', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }))
afterEach(() => vi.unstubAllGlobals())

it.each([
  ['offline', async () => { throw new TypeError('Load failed') }, /did not finish/],
  ['a platform error page', async () => new Response('<html>', { status: 504 }), /did not finish/],
  ['the route’s own error', async () => Response.json({ error: 'Could not be read.' }, { status: 503 }), /Could not be read/],
])('shows plain copy for %s', async (_name, respond, copy) => {
  vi.stubGlobal('fetch', vi.fn(respond))
  const { result } = renderHook(() => useBoomerangFinder())
  await act(() => result.current.find({ missions: null, entities: null }))
  expect(result.current.state).toMatchObject({ status: 'error', error: expect.stringMatching(copy) })
})
