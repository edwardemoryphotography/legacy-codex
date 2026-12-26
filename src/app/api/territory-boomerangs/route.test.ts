import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { TEST_JWKS, anonymousGuestToken, userToken } from '@/test/supabaseTestTokens'

// Auth runs through the real verifyAuth. Only the model and database are faked.
const OWNER_ID = '00000000-0000-4000-8000-000000000010'
const GUEST_ID = '00000000-0000-4000-8000-000000000011'
const M1 = '00000000-0000-4000-8000-000000000001'
const E1 = '00000000-0000-4000-8000-000000000002'
const runStep = vi.hoisted(() => vi.fn())
const db = vi.hoisted(() => ({ rows: {} as Record<string, Record<string, unknown>[]>, fail: '', authorizations: [] as string[] }))

vi.mock('@/lib/modelProviderChain', () => ({ isModelChainConfigured: () => true, runProviderChainReviewStep: runStep }))
vi.mock('@/lib/projectReviewServer', () => ({
  projectUserClient: (_url: string, authorization: string) => {
    db.authorizations.push(authorization)
    // Applies the filters it is given, so a missing user filter leaks in the test.
    return { from: (table: string) => {
      let rows = db.rows[table] ?? []
      const query = {
        select: () => query,
        eq: (column: string, value: string) => { rows = rows.filter(row => row[column] === value); return query },
        order: () => query,
        limit: (count: number) => { rows = rows.slice(0, count); return query },
        abortSignal: async () => db.fail === table ? { data: null, error: { message: 'down' } } : { data: rows, error: null },
      }
      return query
    } }
  },
}))
import { POST } from './route'

const request = (token?: string, body?: unknown) => new NextRequest('https://codex.example/api/territory-boomerangs', {
  method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, ...(body ? { body: JSON.stringify(body) } : {}),
})
const good = {
  sourceRef: `mission:${M1}`, sourceQuote: 'Portrait workshop', targetRef: `node:${E1}`, targetQuote: 'Teach the method',
  relation: 'applies', sharedStructure: 'Method outlives result.', missingBridge: 'The method is not written down.', disproof: 'Guests repeat it alone.',
}

describe('/api/territory-boomerangs', () => {
  beforeEach(() => {
    vi.stubEnv('SUPABASE_URL', 'https://project.supabase.co')
    vi.stubEnv('SUPABASE_JWKS', TEST_JWKS)
    vi.stubEnv('DELTA_OPERATION_ALLOWED_USER_ID', OWNER_ID)
    vi.spyOn(console, 'info').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    runStep.mockReset().mockResolvedValue({ toolInput: { suggestions: [good, { ...good, targetRef: 'BR-005' }] }, provider: 'gemini', model: 'test-model' })
    db.fail = ''
    db.authorizations = []
    db.rows = {
      missions: [{ id: M1, user_id: OWNER_ID, title: 'Portrait workshop' }, { id: 'other', user_id: GUEST_ID, title: 'SOMEONE ELSE' }],
      territory_nodes: [{ id: E1, user_id: OWNER_ID, kind: 'doctrine', label: 'Teach the method' }, { id: 'other-node', user_id: GUEST_ID, kind: 'project', label: 'THEIR ENTITY' }],
      territory_links: [{ user_id: GUEST_ID, from_kind: 'mission', from_id: M1, to_kind: 'territory_node', to_id: E1, relation: 'THEIR LINK' }],
    }
  })
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })

  it('refuses visitors before any read or model call', async () => {
    expect((await POST(request())).status).toBe(401)
    expect((await POST(request(anonymousGuestToken(GUEST_ID)))).status).toBe(403)
    expect(db.authorizations).toEqual([])
    expect(runStep).not.toHaveBeenCalled()
  })

  it('searches only the caller’s own saved rows and ignores the request body', async () => {
    const token = userToken(OWNER_ID)
    const response = await POST(request(token, { missions: [{ title: 'FORGED' }], suggestions: [good] }))
    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data).toMatchObject({ dropped: 1, considered: 2, truncated: false, provider: 'gemini', model: 'test-model' })
    expect(data.suggestions).toHaveLength(1)
    expect(data.suggestions[0]).toMatchObject({ source: { kind: 'mission', id: M1 }, target: { kind: 'territory_node', id: E1 } })
    expect(db.authorizations).toEqual([`Bearer ${token}`])
    const sent = runStep.mock.calls[0][0]
    expect(sent).toMatchObject({ tier: 'routine', requireToolOutput: true })
    expect(sent.deadlineAt).toBeLessThan(Date.now() + 60_000)
    expect(sent.system).toContain(sent.tool.name)
    expect(sent.userContent).toContain('Portrait workshop')
    expect(sent.userContent).not.toMatch(/SOMEONE ELSE|THEIR ENTITY|THEIR LINK|FORGED/)
  })

  it.each(['missions', 'territory_nodes', 'territory_links'])('does not call the model when %s cannot be read', async table => {
    db.fail = table
    const response = await POST(request(userToken(OWNER_ID)))
    expect(response.status).toBe(503)
    expect((await response.json()).error).toMatch(/could not be read/)
    expect(runStep).not.toHaveBeenCalled()
  })

  it('does not call the model with fewer than two saved items', async () => {
    db.rows.territory_nodes = []
    expect(await (await POST(request(userToken(OWNER_ID)))).json()).toEqual({ suggestions: [], dropped: 0, considered: 1, truncated: false })
    expect(runStep).not.toHaveBeenCalled()
  })

  it('caps each kind at 40 and says so', async () => {
    db.rows.missions = Array.from({ length: 41 }, (_, i) => ({ id: `m${i}`, user_id: OWNER_ID, title: `Mission number ${i}` }))
    const data = await (await POST(request(userToken(OWNER_ID)))).json()
    expect(data).toMatchObject({ considered: 41, truncated: true })
    expect(runStep.mock.calls[0][0].userContent).not.toContain('Mission number 40')
  })

  it('reports a provider failure without inventing a result', async () => {
    runStep.mockRejectedValueOnce(new Error('down'))
    const response = await POST(request(userToken(OWNER_ID)))
    expect(response.status).toBe(503)
    expect(await response.json()).not.toHaveProperty('suggestions')
  })
})
