import { unsupportedOutcomeAssertions } from './claimIntegrity'
import type { EvidenceRecord } from '@/types'
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { codexReviewAtMerge, mergeEvidenceSnapshot, pullRequestRecord, refreshRequestedRecords } from '../../scripts/evidence-snapshot.mjs'
import { compactEvidenceSources, evidenceControl, inspectReviewPacket } from './reviewPacket'
import { STALE_AFTER_HOURS } from './evidence'
import { ENGINEERING_DIGEST_CHARS, ENGINEERING_EVIDENCE_SOURCE_ID, engineeringEvidenceDigest, engineeringFreshnessWarning, withCurrentFreshness, type BridgeSnapshot } from './engineeringEvidence'
import { loadProjectContext, type projectUserClient } from './projectReviewServer'
import type { ProjectSource } from './projectReview'

vi.mock('./projectLessonsServer', () => ({ loadConfirmedLessons: vi.fn(async () => []) }))

// Genuine data only: the committed bridge snapshot, and PR #221 exactly as the
// GitHub API returned it (trimmed fixture, captured 2026-11-30).
// Frozen copy of the committed snapshot at 4ebb31f: the live file is rewritten by
// the bridge every few hours, so assertions on it drift as PRs age out.
const snapshot = JSON.parse(readFileSync('src/lib/__fixtures__/evidence-snapshot-4ebb31f.json', 'utf8')) as BridgeSnapshot
const captured = JSON.parse(readFileSync('src/lib/__fixtures__/github-pr-221.json', 'utf8'))
const repo = 'edwardemoryphotography/legacy-codex'
const passed = captured.checkRuns.every((run: { conclusion: string }) => run.conclusion === 'success')
const pr221 = pullRequestRecord(repo, captured.pr, { status: passed ? 'verified' : 'conflict',
  claim: `${captured.checkRuns.length} check run(s), ${captured.checkRuns.length} passing.` }, '2026-11-30T10:53:00.000Z') as EvidenceRecord
const withPr221: BridgeSnapshot = { ...snapshot, generatedAt: '2026-11-30T10:53:00.000Z',
  records: [pr221, ...snapshot.records.filter(record => record.id !== pr221.id)] }
const NOW = Date.parse('2026-11-30T11:00:00Z')

describe('bridge record identity (real PR #221)', () => {
  it('keeps the merge commit that production deployed, and the reviewed head', () => {
    expect(pr221).toMatchObject({ kind: 'merged_pr', status: 'verified', prNumber: 221, state: 'merged',
      mergeCommitSha: 'e0f771fbd59c524ab3943dea522699b348d1511e', headSha: '053083722dcbaac8d55f8d933f803bc7639042cb',
      mergedAt: '2026-11-30T07:06:56Z', url: 'https://github.com/edwardemoryphotography/legacy-codex/pull/221' })
  })
  it('is accepted by the snapshot merge, so the new fields survive the next poll', () => {
    const merged = mergeEvidenceSnapshot(snapshot, [pr221], [repo], [])
    expect(merged.records.find((record: EvidenceRecord) => record.id === pr221.id)).toEqual(pr221)
  })
})

describe('codex-review at merge (real statuses of PRs #267 and #268)', () => {
  const real = JSON.parse(readFileSync('src/lib/__fixtures__/github-codex-review-statuses.json', 'utf8'))
  const at = (n: number, mergedAt = real[n].mergedAt, statuses = real[n].statuses) => codexReviewAtMerge(statuses, mergedAt)

  it('says #268 merged while its review check was failing, in the claim and in the digest', () => {
    expect(at(267).state).toBe('success')
    const record = pullRequestRecord(repo, { ...captured.pr, number: 268 },
      { status: 'verified', claim: '2 check run(s), 2 passing.', codexReview: at(268) }, '2026-12-24T01:16:29.241Z') as EvidenceRecord
    expect(record.claim).toContain("2 passing. codex-review check at merge: failure (Codex review status is 'failed', not completed.)")
    const text = engineeringEvidenceDigest({ ...snapshot, records: [record] }, 'm', NOW)!.source.text
    expect(text).toMatch(/#268 merged .* checks recorded passing · codex-review failure/)
    expect(text).toContain('1 with passing check runs, 1 without a passing codex-review')
    expect(text).toContain(captured.pr.title.slice(0, 40))
    expect(text).not.toContain('not completed')
    for (const line of text.split('\n')) expect(unsupportedOutcomeAssertions(line), line).toEqual([])
  })
  it('ignores a pass posted after the merge, or by anyone but GitHub Actions', () => {
    expect(at(267, '2026-12-23T23:54:00Z').state).toBe('pending')
    const pass = { context: 'codex-review', state: 'success', created_at: '2026-12-24T01:15:00Z', creator: { id: 1 } }
    expect(at(268, undefined, [pass, ...real[268].statuses]).state).toBe('failure')
  })
  it('says not recorded when there was no review check, never a pass', () => {
    expect(at(268, undefined, []).state).toBe('not recorded')
    expect(pr221.claim).not.toContain('codex-review')
  })
})

describe('check-run read failure after a merge (real PR #221)', () => {
  it('keeps the PR identity from the successful read and marks only the checks stale', () => {
    const before = pullRequestRecord(repo, { ...captured.pr, merged_at: null, merge_commit_sha: null, state: 'open', head: { sha: 'a'.repeat(40) } },
      { status: 'unverified', claim: '' }, '2026-11-29T10:00:00.000Z') as EvidenceRecord
    const merged = mergeEvidenceSnapshot({ ...snapshot, records: [before] }, [pr221], [repo], [], [pr221.id])
    const row = merged.records.find((record: EvidenceRecord) => record.id === pr221.id)
    expect(row).toMatchObject({ status: 'stale', kind: 'merged_pr', state: 'merged', headSha: '053083722dcbaac8d55f8d933f803bc7639042cb',
      mergeCommitSha: 'e0f771fbd59c524ab3943dea522699b348d1511e', mergedAt: '2026-11-30T07:06:56Z' })
    expect(row.previousCheckObservation.claim).toBe(before.claim)
  })
})

describe('named PR coverage on the archived November 30 snapshot', () => {
  const now = Date.parse(snapshot.generatedAt)
  const older = snapshot.records.find(record => record.source.endsWith('#199'))!
  const focus = older.source.slice('github:'.length)
  const original = engineeringEvidenceDigest(snapshot, '', now)!
  const inspected = engineeringEvidenceDigest(snapshot, '', now, focus)!

  it('uses a separate PR read only when named, absent and already observed', () => {
    const key = pr221.source.slice('github:'.length)
    const direct = engineeringEvidenceDigest({ ...snapshot, requestedRecords: [pr221] }, '', NOW, key)!
    expect(direct.source.text).toBe(original.source.text)
    expect(direct.coverage).toEqual([{ key, state: 'outside recent window' }])
    expect(direct.supplement).toContain(pr221.source)
    // A re-poll of the same state must not invalidate a saved review.
    const repolled = { ...pr221, fetchedAt: new Date(NOW).toISOString() }
    expect(engineeringEvidenceDigest({ ...snapshot, requestedRecords: [repolled] }, '', NOW, key)!.supplement).toBe(direct.supplement)
    expect(engineeringEvidenceDigest({ ...snapshot, requestedRecords: [pr221] }, '', NOW, '')!.supplement).toBeNull()
    expect(engineeringEvidenceDigest({ ...snapshot, requestedRecords: [pr221] }, '', now, key)!.supplement).toBeNull()
    expect(engineeringEvidenceDigest({ ...withPr221, requestedRecords: [pr221] }, '', NOW, key)!.supplement).toBeNull()
  })

  it('refreshes a requested PR outside the window on each poll, so the lookup does not expire', async () => {
    const ref = pr221.source.slice('github:'.length)
    const DAY = 86_400_000
    const later = { ...snapshot, generatedAt: new Date(NOW + 2 * DAY).toISOString() }
    const reread = { ...pr221, fetchedAt: later.generatedAt }
    const state = (rows: EvidenceRecord[]) => engineeringEvidenceDigest({ ...later, requestedRecords: rows }, '', NOW + 2 * DAY, ref)!.coverage[0].state
    expect(state([pr221])).toBe('stale or partial read')
    expect(state(await refreshRequestedRecords([ref], [pr221], later.records, async () => reread))).toBe('outside recent window')
    // A failed read keeps the last observation and its date, so it still expires.
    const failed = await refreshRequestedRecords([ref], [pr221], later.records, async () => { throw new Error('offline') })
    expect(failed).toEqual([pr221])
    expect(state(failed)).toBe('stale or partial read')
    expect(await refreshRequestedRecords([ref], [], later.records, async () => { throw new Error('offline') })).toEqual([])
    // The rolling window owns a PR it already holds; one no longer requested is dropped.
    expect(await refreshRequestedRecords([ref], [pr221], [pr221], async () => reread)).toEqual([])
    expect(await refreshRequestedRecords([], [pr221], later.records, async () => reread)).toEqual([])
  })

  it('identifies an omitted row without rewriting the stock summary', () => {
    expect(inspected.source.text).toEqual(original.source.text)
    expect(inspected.excluded).toContain(older.source)
    expect(inspected.coverage).toEqual([{ key: focus, state: 'omitted by summary limit' }])
    expect(inspected.supplement).toContain(older.source)
    expect(original.supplement).toBeNull()
  })

  it('keeps the omission visible and disables comparison without a confirmed lesson', () => {
    const sources = [inspected.source]
    const packet = compactEvidenceSources(sources).sources
    const summary = { included: inspected.included, excluded: inspected.excluded, requested: inspected.coverage }
    const receipt = inspectReviewPacket({ sources, summary }, packet)
    expect(receipt.summary?.requested).toEqual(inspected.coverage)
    expect(receipt.blocked).toBeUndefined()
    expect(evidenceControl(receipt, packet)).toBeNull()
    expect(packet.map(source => source.id)).toEqual([ENGINEERING_EVIDENCE_SOURCE_ID])
  })

  it('does not promote stale rows or infer that an absent PR is open', () => {
    const stale = engineeringEvidenceDigest(snapshot, '', Date.parse(captured.pr.merged_at) + 86_400_000, focus)!
    expect(stale.coverage[0].state).toBe('stale or partial read')
    expect(stale.supplement).toBeNull()
    const absent = engineeringEvidenceDigest(snapshot, '', now, captured.pr.html_url)!
    expect(absent.coverage[0].state).toBe('missing or ambiguous')
    expect(absent.supplement).toBeNull()
  })
})

describe('engineering digest', () => {
  const digest = engineeringEvidenceDigest(withPr221, 'm1', NOW)!
  it('names PR #221 as merged with passing checks and its merge commit', () => {
    expect(digest.source.text).toContain('#221 merged 2026-11-30 · checks recorded passing · merge e0f771f, head 0530837')
  })
  // The review must be able to restate its own evidence. The digest once wrote
  // "checks passed", the very phrase the claim gate holds as an assertion.
  it('can be restated line by line without tripping the claim publication gate', () => {
    for (const line of digest.source.text.split('\n')) expect(unsupportedOutcomeAssertions(line), line).toEqual([])
  })
  it('keeps merged, unmerged and legacy-unrecorded states distinguishable', () => {
    expect(digest.source.text).toMatch(/#216 merged · checks recorded passing/)
    // Committed records predate `state`; the digest refuses to call them open.
    expect(digest.source.text).toContain('#219 not merged (open/closed not recorded)')
    expect(digest.source.text).toContain('Older records do not distinguish open from closed-unmerged.')
    const closed = pullRequestRecord(repo, { ...captured.pr, number: 999, merged_at: null, state: 'closed' }, { status: 'unverified', claim: '' }, '2026-11-30T10:53:00.000Z') as EvidenceRecord
    expect(engineeringEvidenceDigest({ ...withPr221, records: [closed] }, 'm1', NOW)!.source.text).toContain('#999 closed without merging')
  })
  it('never presents a merge as mission completion or claims deployment', () => {
    expect(digest.source.text).toContain('A merged PR is engineering progress, not mission completion; an open PR is not done.')
    expect(digest.source.text).toContain('Not observed by this bridge: code review outcome, deployment, runtime verification.')
    expect(digest.source.status).toContain('not mission completion')
  })
  it('fits the Economy evidence allowance whole and discloses omitted records', () => {
    expect(digest.source.text.length).toBeLessThanOrEqual(ENGINEERING_DIGEST_CHARS)
    expect(digest.source.text).toMatch(/\(\d+ older PR records? omitted\.\)$/)
  })
  it('does not change when GitHub activity moves updated_at without a state change', () => {
    const commented = { ...withPr221, records: withPr221.records.map(record => ({ ...record, observedAt: '2026-12-01T09:00:00Z' })) }
    expect(engineeringEvidenceDigest(commented, 'm1', NOW)!.source).toEqual(digest.source)
  })
  it('does not change when only the poll time changes, but freshness does', () => {
    const repolled = { ...withPr221, generatedAt: '2026-12-02T10:53:00.000Z',
      records: withPr221.records.map(record => ({ ...record, fetchedAt: '2026-12-02T10:53:00.000Z' })) }
    const later = engineeringEvidenceDigest(repolled, 'm1', NOW)!
    expect(later.source).toEqual(digest.source)
    expect(digest.freshness.stale).toBe(false)
    expect(engineeringEvidenceDigest(withPr221, 'm1', Date.parse('2026-12-02T11:00:00Z'))!.freshness.stale).toBe(true)
    expect(engineeringFreshnessWarning(engineeringEvidenceDigest(withPr221, 'm1', Date.parse('2026-12-02T11:00:00Z'))!.freshness)).toContain('STALE')
  })
})

describe('cached review freshness', () => {
  it('replaces the stored freshness disclosure with the current one and keeps every other warning', () => {
    const fresh = engineeringEvidenceDigest(withPr221, 'm1', NOW)!.freshness
    const stale = engineeringEvidenceDigest(withPr221, 'm1', Date.parse('2026-12-02T11:00:00Z'))!.freshness
    const stored = ['Economy: bounded evidence packet.', engineeringFreshnessWarning(fresh)]
    const shown = withCurrentFreshness(stored, stale)
    expect(shown).toEqual(['Economy: bounded evidence packet.', engineeringFreshnessWarning(stale)])
    expect(shown[1]).toContain('STALE')
    expect(withCurrentFreshness(stored, null)).toEqual(['Economy: bounded evidence packet.'])
  })
})

describe('Economy packet with the digest (Gate 2 packet shape)', () => {
  it('keeps the digest whole alongside the sources the 2026-11-30 review received', () => {
    const digest = engineeringEvidenceDigest(withPr221, 'm1', NOW)!.source
    const text = (n: number) => 'x'.repeat(n)
    // Lengths of the six sources the production Economy packet carried.
    const sources: ProjectSource[] = [
      { id: 'mission:m1', label: 'm', kind: 'mission', status: '', text: text(552) },
      { id: 'action:a1', label: 'a', kind: 'commitment', status: '', text: text(1_200), truncated: true },
      { id: 'lesson:l1', label: 'l', kind: 'lesson', status: '', text: text(1_557) },
      { id: 'event:e1', label: 'n', kind: 'human_note', status: '', text: text(160) },
      { id: 'event:e2', label: 'n', kind: 'human_note', status: '', text: text(188) },
      digest,
      { id: 'evidence:other-1', label: 'o', kind: 'evidence', status: '', text: text(1_500) },
      { id: 'action:a2', label: 'a', kind: 'commitment', status: '', text: text(1_200), truncated: true },
    ]
    const packed = compactEvidenceSources(sources)
    expect(packed.sources.find(source => source.id === ENGINEERING_EVIDENCE_SOURCE_ID)).toEqual({ ...digest, truncated: false })
    expect(packed.droppedLessons).toBe(0)
    expect(packed.sources.reduce((sum, source) => sum + source.text.length, 0)).toBeLessThanOrEqual(12_000)
  })
})

function client(owned: boolean, evidenceRows: unknown[] = []) {
  const target = { id: 'm1', title: 'Primary', finish_line: 'Done', why: '', updated_at: '2026-10-04T00:00:00Z' }
  return { from(table: string) {
    const query = {
      select() { return query }, eq() { return query }, neq() { return query }, in() { return query },
      order() { return query }, limit() { return query },
      single: async () => owned ? { data: target, error: null } : { data: null, error: { message: 'not found' } },
      then(resolve: (value: unknown) => void) { resolve({ data: table === 'evidence_snapshots' ? evidenceRows : [], error: null, count: 0 }) },
    }
    return query
  } } as unknown as ReturnType<typeof projectUserClient>
}

describe('Economy budget nearly spent', () => {
  it('omits the digest whole rather than cutting it', () => {
    const digest = engineeringEvidenceDigest(withPr221, 'm1', NOW)!.source
    const filler = (id: string, n: number): ProjectSource => ({ id, label: 'f', kind: 'correction', status: '', text: 'x'.repeat(n) })
    // 11,750 characters consumed leaves less than the digest's length.
    const packed = compactEvidenceSources([filler('c1', 1_400), filler('c2', 1_400), filler('c3', 1_400),
      { id: 'mission:m1', label: 'm', kind: 'mission', status: '', text: 'x'.repeat(2_600) },
      { id: 'action:a1', label: 'a', kind: 'commitment', status: '', text: 'x'.repeat(1_200) },
      { id: 'action:a2', label: 'a', kind: 'commitment', status: '', text: 'x'.repeat(1_200) },
      { id: 'event:e1', label: 'n', kind: 'human_note', status: '', text: 'x'.repeat(1_200) },
      { id: 'event:e2', label: 'n', kind: 'human_note', status: '', text: 'x'.repeat(1_200) },
      { id: 'repo:r1', label: 'r', kind: 'repository', status: '', text: 'x'.repeat(150) }, digest])
    expect(packed.sources.reduce((sum, source) => sum + source.text.length, 0)).toBe(11_750)
    expect(packed.sources.some(source => source.id === ENGINEERING_EVIDENCE_SOURCE_ID)).toBe(false)
  })
})

describe('reserved place for the digest', () => {
  afterEach(() => vi.unstubAllEnvs())
  it('reaches the Economy packet even when the mission already has three evidence rows', async () => {
    vi.stubEnv('CODEX_ENGINEERING_EVIDENCE_MISSION_ID', 'm1')
    const rows = [1, 2, 3].map(n => ({ id: `row-${n}`, source: 'bridge', status: 'verified', claim: 'x'.repeat(1_900), observed_at: '2026-11-01T00:00:00Z', fetched_at: '2026-11-01T00:00:00Z' }))
    const context = await loadProjectContext(client(true, rows), 'u1', 'm1')
    expect(context.sources.find(source => source.id === ENGINEERING_EVIDENCE_SOURCE_ID)?.truncated).toBe(false)
    const packed = compactEvidenceSources(context.sources)
    expect(packed.sources.filter(source => source.kind === 'evidence')[0].id).toBe(ENGINEERING_EVIDENCE_SOURCE_ID)
  })
})

describe('mission association', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers() })
  it('reaches only the mission configured server-side', async () => {
    vi.stubEnv('CODEX_ENGINEERING_EVIDENCE_MISSION_ID', 'm1')
    const context = await loadProjectContext(client(true), 'u1', 'm1')
    expect(context.sources.some(source => source.id === ENGINEERING_EVIDENCE_SOURCE_ID)).toBe(true)
    // The server reads the bundled live snapshot, not the frozen fixture.
    expect(context.engineeringFreshness?.generatedAt).toBe(JSON.parse(readFileSync('public/notes/evidence-snapshot.json', 'utf8')).generatedAt)
  })
  it('is absent for any other mission and when nothing is configured', async () => {
    vi.stubEnv('CODEX_ENGINEERING_EVIDENCE_MISSION_ID', 'another-mission')
    expect((await loadProjectContext(client(true), 'u1', 'm1')).sources.some(source => source.id === ENGINEERING_EVIDENCE_SOURCE_ID)).toBe(false)
    vi.stubEnv('CODEX_ENGINEERING_EVIDENCE_MISSION_ID', '')
    const unset = await loadProjectContext(client(true), 'u1', 'm1')
    expect(unset.sources.some(source => source.id === ENGINEERING_EVIDENCE_SOURCE_ID)).toBe(false)
    expect(unset.engineeringFreshness).toBeNull()
  })
  it('gives an account that does not own the configured mission nothing', async () => {
    vi.stubEnv('CODEX_ENGINEERING_EVIDENCE_MISSION_ID', 'm1')
    await expect(loadProjectContext(client(false), 'someone-else', 'm1')).rejects.toThrow('unavailable in this account')
  })
  it('keeps the context key stable as the snapshot ages', async () => {
    vi.stubEnv('CODEX_ENGINEERING_EVIDENCE_MISSION_ID', 'm1')
    vi.useFakeTimers({ toFake: ['Date'] })
    // Anchor to the live bridge file's generatedAt so periodic snapshot
    // rewrites (which skip CI) do not freeze this clock in the past.
    const generatedAt = Date.parse(
      JSON.parse(readFileSync('public/notes/evidence-snapshot.json', 'utf8')).generatedAt,
    )
    expect(Number.isFinite(generatedAt)).toBe(true)
    const freshNow = generatedAt + 60_000
    vi.setSystemTime(freshNow)
    const now = await loadProjectContext(client(true), 'u1', 'm1')
    expect(now.engineeringFreshness?.stale).toBe(false)
    vi.setSystemTime(freshNow + (STALE_AFTER_HOURS + 1) * 3_600_000)
    const later = await loadProjectContext(client(true), 'u1', 'm1')
    expect(later.contextKey).toBe(now.contextKey)
    expect(later.engineeringFreshness?.stale).toBe(true)
  })
})
