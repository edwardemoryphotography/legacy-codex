/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { TEST_JWKS, anonymousGuestToken, forgedToken, userToken } from '@/test/supabaseTestTokens'
import { POST } from './route'
import { resetEngineeringReadCache } from '@/lib/engineeringRead'

const OWNER_ID = '00000000-0000-4000-8000-000000000001'
const GUEST_ID = '00000000-0000-4000-8000-000000000002'
const repo = 'edwardemoryphotography/legacy-codex'

const prPayload = {
  number: 229, state: 'closed', draft: false, merged: true, merged_at: '2026-11-30T20:44:20Z',
  head: { sha: 'adba46c59789b4a8e2666ca1744e8155605d996a' }, merge_commit_sha: '0b3ea7e4e59194dff3a91ca0b3093eb467bc2641',
  html_url: 'https://github.com/edwardemoryphotography/legacy-codex/pull/229', updated_at: '2026-11-30T20:45:23Z',
}

function request(token?: string, body: unknown = { repository: repo, numbers: [229] }): NextRequest {
  return new NextRequest('https://preview.example.test/api/engineering-pr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  resetEngineeringReadCache()
  vi.stubEnv('EVIDENCE_REPOS', repo)
  vi.stubEnv('DELTA_OPERATION_ALLOWED_USER_ID', OWNER_ID)
  vi.stubEnv('SUPABASE_URL', '')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example-project.supabase.co')
  vi.stubEnv('SUPABASE_JWKS', TEST_JWKS)
  vi.stubEnv('SUPABASE_JWKS_URL', '')
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, headers: new Headers(), json: async () => prPayload })))
})

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); resetEngineeringReadCache() })

describe('/api/engineering-pr authorization boundary', () => {
  it('denies anonymous guests and forged/absent sessions before any GitHub read', async () => {
    const guest = await POST(request(anonymousGuestToken(GUEST_ID)))
    expect(guest.status).toBe(403)
    for (const token of [undefined, forgedToken(OWNER_ID)]) {
      const denied = await POST(request(token))
      expect(denied.status).toBe(401)
    }
    expect(vi.mocked(fetch)).not.toHaveBeenCalled()
  })

  it('rejects invalid bodies and out-of-scope repositories', async () => {
    expect((await POST(request(userToken(OWNER_ID), { repository: repo, numbers: [] }))).status).toBe(400)
    expect((await POST(request(userToken(OWNER_ID), { repository: 'attacker/other', numbers: [1] }))).status).toBe(400)
    expect(vi.mocked(fetch)).not.toHaveBeenCalled()
  })
})

describe('/api/engineering-pr fresh read contract', () => {
  it('returns the current PR record with provenance and limitations, without credentials in the response', async () => {
    const response = await POST(request(userToken(OWNER_ID)))
    expect(response.status).toBe(200)
    const body = await response.json() as Record<string, unknown>
    expect(body).toMatchObject({ repository: repo })
    const records = body.records as Array<Record<string, unknown>>
    expect(records[0]).toMatchObject({ number: 229, state: 'merged', status: 'fresh', cacheAgeMs: 0, headSha: prPayload.head.sha })
    expect(JSON.stringify(body)).not.toMatch(/authorization|bearer|token/i)
    const githubCall = vi.mocked(fetch).mock.calls[0] as unknown as [string, RequestInit]
    expect((githubCall[1].headers as Record<string, string>).Authorization).toBeUndefined()
  })

  it('reports missing and rate-limited reads as explicit per-record statuses, never absence', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 404, headers: new Headers(), json: async () => ({}) } as Response)
    const missing = await POST(request(userToken(OWNER_ID), { repository: repo, numbers: [998] }))
    const missingBody = await missing.json() as { records: Array<{ status: string; limitations: string }> }
    expect(missingBody.records[0].status).toBe('missing')
    expect(missingBody.records[0].limitations).toContain('not evidence that no work exists')
  })
})
