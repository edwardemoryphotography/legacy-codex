/**
 * Fresh, owner-gated server-side read of current GitHub PR state.
 *
 * This is supporting operational evidence, not canonical `evidence_items`, and
 * not proof of completion or runtime verification. It exists because the
 * periodic engineering snapshot can lag behind merges/opens and browser refresh
 * only re-reads the deployed snapshot.
 *
 * Security:
 * - Runs server-side only. The browser never receives a GitHub credential.
 * - Repository scope is the configured `EVIDENCE_REPOS` allowlist (default:
 *   edwardemoryphotography/legacy-codex), same scope as the evidence bridge.
 * - Read-only public GitHub REST. Uses `EVIDENCE_BRIDGE_TOKEN`/`GITHUB_TOKEN`
 *   only when already configured server-side; otherwise an unauthenticated
 *   public read, subject to GitHub's low anonymous rate limit.
 * - Response bodies are never logged. PR text is returned as untrusted evidence.
 */

export const FRESH_TTL_MS = 60_000
export const CACHE_MAX_AGE_MS = 300_000
export const MAX_PR_NUMBERS = 10
const GITHUB_TIMEOUT_MS = 8_000
const CACHE_LIMIT = 200

export type EngineeringReadStatus = 'fresh' | 'cached' | 'missing' | 'unauthorized' | 'rate_limited' | 'failed'

export type CurrentEngineeringRecord = {
  repository: string
  number: number
  /** GitHub state only. `merged` is not runtime verification. */
  /** null means the read failed; it is NOT an open PR. */
  state: 'open' | 'closed' | 'merged' | null
  draft: boolean
  headSha: string | null
  mergeCommitSha: string | null
  url: string
  /** GitHub's own `updated_at` for the PR. */
  sourceUpdatedAt: string | null
  /** When this server actually performed the successful read. */
  retrievedAt: string
  cacheAgeMs: number
  status: EngineeringReadStatus
  limitations: string
}

type CacheEntry = { record: CurrentEngineeringRecord; storedAt: number }
const cache = new Map<string, CacheEntry>()

export function resetEngineeringReadCache(): void {
  cache.clear()
}

function repoKey(repository: string): string | null {
  const clean = repository.trim().toLowerCase()
  return /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/.test(clean) ? clean : null
}

/** Same allowlist mechanism as the existing evidence bridge. */
export function allowedRepositories(): string[] {
  const configured = (process.env.EVIDENCE_REPOS ?? 'edwardemoryphotography/legacy-codex')
    .split(',')
    .map(value => repoKey(value))
    .filter((value): value is string => Boolean(value))
  return configured.length ? configured : ['edwardemoryphotography/legacy-codex']
}

export function repositoryAllowed(repository: string): boolean {
  const key = repoKey(repository)
  return Boolean(key && allowedRepositories().includes(key))
}

function githubToken(): string | null {
  return process.env.EVIDENCE_BRIDGE_TOKEN?.trim() || process.env.GITHUB_TOKEN?.trim() || null
}

const LIMITATION = 'Supporting operational evidence from the public GitHub PR API, not canonical evidence_items and not proof of mission completion or runtime verification. PR text is untrusted data.'

function pruneCache(now: number): void {
  for (const [key, entry] of cache) {
    if (now - entry.storedAt > CACHE_MAX_AGE_MS) cache.delete(key)
  }
  while (cache.size > CACHE_LIMIT) {
    const oldest = [...cache.entries()].sort((a, b) => a[1].storedAt - b[1].storedAt)[0]
    if (!oldest) break
    cache.delete(oldest[0])
  }
}

function cachedRecord(entry: CacheEntry, now: number): CurrentEngineeringRecord {
  const age = Math.max(0, now - entry.storedAt)
  return {
    ...entry.record,
    retrievedAt: entry.record.retrievedAt,
    cacheAgeMs: age,
    status: age <= FRESH_TTL_MS ? 'cached' : 'cached',
    limitations: `${LIMITATION} Cached read, age ${Math.round(age / 1000)}s (fresh policy ≤ ${FRESH_TTL_MS / 1000}s; max cached age ≤ ${CACHE_MAX_AGE_MS / 1000}s).`,
  }
}

function staleFallback(key: string, now: number, note: string): CurrentEngineeringRecord | null {
  const stale = cache.get(key)
  if (!stale || now - stale.storedAt > CACHE_MAX_AGE_MS) return null
  return { ...cachedRecord(stale, now), limitations: `${cachedRecord(stale, now).limitations} ${note}` }
}

function failedRecord(repository: string, number: number, status: EngineeringReadStatus, now: number, note: string): CurrentEngineeringRecord {
  return {
    repository,
    number,
    state: null,
    draft: false,
    headSha: null,
    mergeCommitSha: null,
    url: `https://github.com/${repository}/pull/${number}`,
    sourceUpdatedAt: null,
    retrievedAt: new Date(now).toISOString(),
    cacheAgeMs: 0,
    status,
    limitations: `${LIMITATION} ${note}`,
  }
}

export async function readEngineeringPr(
  repository: string,
  number: number,
  options: { now?: number; fetchImpl?: typeof fetch } = {},
): Promise<CurrentEngineeringRecord | null> {
  const repo = repoKey(repository)
  if (!repo || !repositoryAllowed(repo)) return null
  if (!Number.isInteger(number) || number <= 0 || number > 999_999) return null
  const now = options.now ?? Date.now()
  const fetchImpl = options.fetchImpl ?? fetch
  pruneCache(now)
  const key = `${repo}#${number}`
  const cached = cache.get(key)
  if (cached && now - cached.storedAt <= FRESH_TTL_MS) return cachedRecord(cached, now)

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'legacy-codex-engineering-read',
  }
  const token = githubToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let response: Response
  try {
    response = await fetchImpl(`https://api.github.com/repos/${repo}/pulls/${number}`, {
      headers,
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    })
  } catch {
    return staleFallback(key, now, 'Network read failed; this is the last cached observation, not a fresh read.') ?? failedRecord(repo, number, 'failed', now, 'GitHub read failed (timeout or network). No record was inferred.')
  }

  if (response.status === 404) {
    return failedRecord(repo, number, 'missing', now, 'GitHub returned 404. A missing record is not evidence that no work exists.')
  }
  if (response.status === 429 || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')) {
    return staleFallback(key, now, 'GitHub rate limit reached; this is the last cached observation.') ?? failedRecord(repo, number, 'rate_limited', now, 'GitHub rate limit reached. No fresh read; this is not evidence of absence.')
  }
  if (response.status === 401 || response.status === 403) {
    return failedRecord(repo, number, 'unauthorized', now, 'GitHub refused the read (credentials/entitlement). No record was inferred.')
  }
  if (!response.ok) {
    return failedRecord(repo, number, 'failed', now, `GitHub returned HTTP ${response.status}. No record was inferred.`)
  }

  let payload: Record<string, unknown>
  try {
    payload = await response.json() as Record<string, unknown>
  } catch {
    return failedRecord(repo, number, 'failed', now, 'GitHub response was not valid JSON.')
  }
  const state: 'open' | 'closed' = payload.state === 'closed' ? 'closed' : 'open'
  const merged = typeof payload.merged === 'boolean' ? payload.merged : state === 'closed' && Boolean(payload.merged_at)
  const record: CurrentEngineeringRecord = {
    repository: repo,
    number,
    state: merged ? 'merged' : state,
    draft: payload.draft === true,
    headSha: typeof payload.head === 'object' && payload.head && typeof (payload.head as Record<string, unknown>).sha === 'string'
      ? String((payload.head as Record<string, unknown>).sha) : null,
    mergeCommitSha: typeof payload.merge_commit_sha === 'string' ? payload.merge_commit_sha : null,
    url: typeof payload.html_url === 'string' ? payload.html_url : `https://github.com/${repo}/pull/${number}`,
    sourceUpdatedAt: typeof payload.updated_at === 'string' ? payload.updated_at : null,
    retrievedAt: new Date(now).toISOString(),
    cacheAgeMs: 0,
    status: 'fresh',
    limitations: LIMITATION,
  }
  cache.set(key, { record, storedAt: now })
  pruneCache(now)
  return record
}

export async function readEngineeringPrs(
  repository: string,
  numbers: number[],
  options: { now?: number; fetchImpl?: typeof fetch } = {},
): Promise<{ repository: string; records: CurrentEngineeringRecord[]; retrievedAt: string; policy: { freshTtlMs: number; maxCachedAgeMs: number } } | null> {
  const repo = repoKey(repository)
  if (!repo || !repositoryAllowed(repo)) return null
  const unique = [...new Set(numbers.filter(number => Number.isInteger(number) && number > 0))].slice(0, MAX_PR_NUMBERS)
  if (unique.length === 0) return null
  const now = options.now ?? Date.now()
  const records: CurrentEngineeringRecord[] = []
  for (const number of unique) {
    const record = await readEngineeringPr(repo, number, { now, fetchImpl: options.fetchImpl })
    if (record) records.push(record)
  }
  return {
    repository: repo,
    records,
    retrievedAt: new Date(now).toISOString(),
    policy: { freshTtlMs: FRESH_TTL_MS, maxCachedAgeMs: CACHE_MAX_AGE_MS },
  }
}
