/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  allowedRepositories, CACHE_MAX_AGE_MS, FRESH_TTL_MS, readEngineeringPr, readEngineeringPrs,
  repositoryAllowed, resetEngineeringReadCache,
} from './engineeringRead'

const prPayload = {
  number: 229, state: 'closed', draft: false, merged: true, merged_at: '2026-11-30T20:44:20Z',
  head: { sha: 'adba46c59789b4a8e2666ca1744e8155605d996a' },
  merge_commit_sha: '0b3ea7e4e59194dff3a91ca0b3093eb467bc2641',
  html_url: 'https://github.com/edwardemoryphotography/legacy-codex/pull/229',
  updated_at: '2026-11-30T20:45:23Z',
}

function response(status: number, body: unknown = {}, headers: Record<string, string> = {}): Response {
  return { ok: status >= 200 && status < 300, status, headers: new Headers(headers), json: async () => body } as Response
}

beforeEach(() => { resetEngineeringReadCache(); vi.unstubAllEnvs() })
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('engineering read scope', () => {
  it('uses the evidence bridge repository allowlist, defaulting to this repository', () => {
    vi.stubEnv('EVIDENCE_REPOS', '')
    expect(allowedRepositories()).toEqual(['edwardemoryphotography/legacy-codex'])
    expect(repositoryAllowed('edwardemoryphotography/legacy-codex')).toBe(true)
    expect(repositoryAllowed('attacker/other')).toBe(false)
    vi.stubEnv('EVIDENCE_REPOS', 'edwardemoryphotography/legacy-codex, Other/Repo')
    expect(allowedRepositories()).toEqual(['edwardemoryphotography/legacy-codex', 'other/repo'])
  })

  it('refuses an out-of-scope repository without making any request', async () => {
    const fetchImpl = vi.fn()
    const record = await readEngineeringPr('attacker/other', 1, { fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(record).toBeNull()
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})

describe('fresh record contract', () => {
  it('returns a fresh record with provenance, timestamps and limitations', async () => {
    const fetchImpl = vi.fn(async () => response(200, prPayload))
    const record = await readEngineeringPr('edwardemoryphotography/legacy-codex', 229, { now: 1_700_000_000_000, fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(record).toMatchObject({
      repository: 'edwardemoryphotography/legacy-codex', number: 229, state: 'merged', draft: false,
      headSha: 'adba46c59789b4a8e2666ca1744e8155605d996a', mergeCommitSha: '0b3ea7e4e59194dff3a91ca0b3093eb467bc2641',
      status: 'fresh', cacheAgeMs: 0, sourceUpdatedAt: '2026-11-30T20:45:23Z',
    })
    expect(record?.limitations).toContain('not proof of mission completion or runtime verification')
    const call = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(call[0]).toBe('https://api.github.com/repos/edwardemoryphotography/legacy-codex/pulls/229')
    expect((call[1].headers as Record<string, string>).Authorization).toBeUndefined()
  })

  it('labels a cache hit as cached with its age, distinct from a fresh authoritative read', async () => {
    const fetchImpl = vi.fn(async () => response(200, prPayload))
    await readEngineeringPr('edwardemoryphotography/legacy-codex', 229, { now: 1_000_000, fetchImpl: fetchImpl as unknown as typeof fetch })
    const cached = await readEngineeringPr('edwardemoryphotography/legacy-codex', 229, { now: 1_030_000, fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(cached?.status).toBe('cached')
    expect(cached?.cacheAgeMs).toBe(30_000)
    expect(cached?.limitations).toContain('Cached read')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('revalidates after the fresh TTL and falls back to the last cached observation on failure', async () => {
    const okFetch = vi.fn(async () => response(200, prPayload))
    await readEngineeringPr('edwardemoryphotography/legacy-codex', 229, { now: 1_000_000, fetchImpl: okFetch as unknown as typeof fetch })
    const failing = vi.fn(async () => { throw new Error('network down') })
    const fallback = await readEngineeringPr('edwardemoryphotography/legacy-codex', 229, { now: 1_000_000 + FRESH_TTL_MS + 1_000, fetchImpl: failing as unknown as typeof fetch })
    expect(fallback?.status).toBe('cached')
    expect(fallback?.cacheAgeMs).toBe(FRESH_TTL_MS + 1_000)
    expect(fallback?.limitations).toContain('not a fresh read')
  })
})

describe('read failures are explicit, never absence', () => {
  it('distinguishes missing, unauthorized, rate-limited and failed reads', async () => {
    const missing = await readEngineeringPr('edwardemoryphotography/legacy-codex', 999, { fetchImpl: (async () => response(404)) as unknown as typeof fetch })
    expect(missing?.status).toBe('missing')
    expect(missing?.limitations).toContain('not evidence that no work exists')
    const unauthorized = await readEngineeringPr('edwardemoryphotography/legacy-codex', 998, { fetchImpl: (async () => response(401)) as unknown as typeof fetch })
    expect(unauthorized?.status).toBe('unauthorized')
    expect(unauthorized?.state).toBeNull()
    const limited = await readEngineeringPr('edwardemoryphotography/legacy-codex', 997, { fetchImpl: (async () => response(403, {}, { 'x-ratelimit-remaining': '0' })) as unknown as typeof fetch })
    expect(limited?.status).toBe('rate_limited')
    expect(limited?.state).toBeNull()
    expect(limited?.limitations).toContain('not evidence of absence')
    const failed = await readEngineeringPr('edwardemoryphotography/legacy-codex', 996, { fetchImpl: (async () => response(500)) as unknown as typeof fetch })
    expect(failed?.status).toBe('failed')
  })

  it('bounds the batch and returns per-record statuses', async () => {
    const fetchImpl = vi.fn(async (url: string) => url.endsWith('/229') ? response(200, prPayload) : response(404))
    const result = await readEngineeringPrs('edwardemoryphotography/legacy-codex', Array.from({ length: 15 }, (_, index) => 200 + index), { fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(result?.records.length).toBe(10)
    expect(result?.policy).toEqual({ freshTtlMs: FRESH_TTL_MS, maxCachedAgeMs: CACHE_MAX_AGE_MS })
    expect(fetchImpl).toHaveBeenCalledTimes(10)
  })
})
