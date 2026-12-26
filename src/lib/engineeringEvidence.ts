import { extractCoordinationReferences } from './coordination'
import { isStale, STALE_AFTER_HOURS } from './evidence'
import type { EvidenceRecord } from '@/types'
import type { ProjectSource } from './projectReview'

// Engineering evidence from the GitHub bridge (scripts/evidence-bridge.mjs).
// The snapshot is public repository metadata; what stays private is which
// mission it belongs to. That association lives only in a server-side
// setting, is applied only to a mission already loaded for its owner, and is
// never written to a public file. evidence_items remains canonical evidence
// truth: this is a labelled read model, not a second evidence system.

// Uses the evidence: prefix so model prose citing it is humanized (readableProvenance).
export const ENGINEERING_EVIDENCE_SOURCE_ID = 'evidence:engineering-github'
// Fits the Economy evidence allowance whole, so the disclosure header is never
// what a packet cut removes.
export const ENGINEERING_DIGEST_CHARS = 1_200

type BridgeRecord = EvidenceRecord & {
  prReadSucceeded?: boolean
  prNumber?: number; state?: 'open' | 'draft' | 'closed' | 'merged'; headSha?: string | null; mergeCommitSha?: string | null; mergedAt?: string | null; codexReview?: string | null; url?: string
}

export type BridgeSnapshot = { generatedAt: string; records: EvidenceRecord[]; requestedRecords?: EvidenceRecord[]; unavailableSources?: string[] }

export interface EngineeringFreshness { generatedAt: string; ageHours: number; stale: boolean; unavailableSources: string[] }

function prNumber(record: BridgeRecord): number | null {
  if (typeof record.prNumber === 'number') return record.prNumber
  const match = /#(\d+)$/.exec(record.source)
  return match ? Number(match[1]) : null
}

// Records written before the bridge kept `state` cannot tell a closed,
// unmerged PR from an open one; their claim text said "open" either way.
function prState(record: BridgeRecord): 'open' | 'draft' | 'closed' | 'merged' | 'unmerged' {
  if (record.kind === 'merged_pr') return 'merged'
  if (record.state) return record.state
  return /closed without merging/.test(record.claim) ? 'closed' : 'unmerged'
}

function lifecycle(record: BridgeRecord): string {
  const state = prState(record)
  if (state === 'closed') return 'closed without merging'
  if (state === 'unmerged') return 'not merged (open/closed not recorded)'
  if (state !== 'merged') return `${state} · not done`
  const checks = record.status === 'verified' ? 'checks recorded passing' : record.status === 'conflict' ? 'checks failing'
    : record.status === 'stale' ? 'check state stale' : 'checks unverified'
  return `merged${record.mergedAt ? ` ${record.mergedAt.slice(0, 10)}` : ''} · ${checks}${record.codexReview ? ` · codex-review ${record.codexReview}` : ''}`
}

function title(record: BridgeRecord): string {
  const quoted = /"(.*)"/.exec(record.claim)?.[1] ?? record.claim
  return quoted.length > 56 ? `${quoted.slice(0, 55)}…` : quoted
}

function row(record: BridgeRecord): string {
  const n = prNumber(record)
  const shas = [record.mergeCommitSha && `merge ${record.mergeCommitSha.slice(0, 7)}`, record.headSha && `head ${record.headSha.slice(0, 7)}`].filter(Boolean)
  return `- #${n ?? '?'} ${lifecycle(record)}${shas.length ? ` · ${shas.join(', ')}` : ''} · ${title(record)}`
}

/**
 * One bounded, state-based source. It deliberately excludes fetch times: a
 * snapshot that only re-polled the same state must not change the review
 * context key (and so must not invalidate a saved review). Freshness is
 * returned separately for an unhashed, request-time warning.
 */
export function engineeringEvidenceDigest(snapshot: BridgeSnapshot, missionId: string, now: number,
  focus = '') {
  const records = (snapshot.records as BridgeRecord[]).filter(record => record.source.startsWith('github:') && prNumber(record) !== null)
  const merged = records.filter(record => record.kind === 'merged_pr')
  const closed = records.filter(record => prState(record) === 'closed')
  // Rows are cut for length; this count is not.
  const unpassed = merged.filter(record => record.codexReview && !['success', 'not recorded', 'unavailable'].includes(record.codexReview)).length
  const unmerged = records.length - merged.length - closed.length
  const legacy = records.some(record => record.kind !== 'merged_pr' && !record.state && prState(record) !== 'closed')
  // Ordered and dated by state (PR number, merge time), never by GitHub's
  // updated_at, which moves on every comment and would churn the context key.
  const ordered = [...records].sort((a, b) => (prNumber(b) ?? 0) - (prNumber(a) ?? 0))
  const lastMerge = merged.map(record => record.mergedAt).filter((value): value is string => Boolean(value)).sort().at(-1)
  const repos = [...new Set(records.map(record => record.source.replace(/^github:/, '').replace(/#\d+$/, '')))]
  // Resolve only direct task references. Never let PR titles, old reviews or
  // the lesson's own examples nominate records for the current decision.
  const qualified = focus.replace(/https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)\b/gi, '$1#$2')
  const requests = extractCoordinationReferences(qualified).prRefs
  if (!records.length && !requests.length) return null
  const wanted = requests.map(ref => {
    const key = ref.repository ? ref.repository + '#' + ref.number : '#' + ref.number
    const matches = records.filter(record => prNumber(record) === ref.number &&
      (!ref.repository || record.source.toLowerCase() === 'github:' + key))
    // A direct GitHub read can fill a gap outside the rolling window only
    // for the named repo. Never replace observations already in the feed.
    if (!matches.length && (ref.repository || repos.length === 1)) {
      const expected = 'github:' + (ref.repository || repos[0]) + '#' + ref.number
      matches.push(...((snapshot.requestedRecords ?? []) as BridgeRecord[]).filter(item => item.source.toLowerCase() === expected.toLowerCase() &&
        repos.includes(item.source.slice(7).split('#')[0]) && prNumber(item) === ref.number))
    }
    const record = matches.length === 1 && (ref.repository || repos.length === 1) ? matches[0] : undefined
    return { key, record }
  })
  const header = [
    `Engineering evidence for this project: GitHub pull requests in ${repos.join(', ')} (public repository metadata, read by the evidence bridge; not canonical evidence_items).`,
    `Observed in the ${records.length} most recently updated PRs: ${merged.length} merged (${merged.filter(r => r.status === 'verified').length} with passing check runs${unpassed ? `, ${unpassed} without a passing codex-review` : ''}), ${unmerged} not merged${closed.length ? `, ${closed.length} closed unmerged` : ''}.${
      legacy ? ' Older records do not distinguish open from closed-unmerged.' : ''}`,
    'Not observed by this bridge: code review outcome, deployment, runtime verification. codex-review is only the check as it stood at merge. A merged PR is engineering progress, not mission completion; an open PR is not done.',
  ].join('\n')
  const lines: string[] = []
  let length = header.length + 40
  for (const record of ordered) {
    const line = repos.length > 1 ? row(record).replace('- #', '- ' + record.source.slice(7).split('#')[0] + '#') : row(record)
    if (length + line.length + 1 > ENGINEERING_DIGEST_CHARS) break
    lines.push(line)
    length += line.length + 1
  }
  const omitted = ordered.length - lines.length
  const text = `${header}\n${lines.join('\n')}${omitted ? `\n(${omitted} older PR record${omitted === 1 ? '' : 's'} omitted.)` : ''}`
  const generatedAt = snapshot.generatedAt
  const stale = !records.length || !Number.isFinite(Date.parse(generatedAt)) || Date.parse(generatedAt) > now || isStale(generatedAt, new Date(now).toISOString())
  const included = ordered.slice(0, lines.length)
  const coverage = wanted.map(({ key, record }) => {
    if (!record) return { key, state: 'missing or ambiguous' }
    if (!records.includes(record)) {
      const fetched = Date.parse(record.fetchedAt)
      if (!record.prReadSucceeded || !Number.isFinite(fetched) || fetched > now ||
          isStale(record.fetchedAt, new Date(now).toISOString())) return { key, state: 'stale or partial read' }
    }
    if (record.prReadSucceeded === false || snapshot.unavailableSources?.length || stale || record.status === 'stale') {
      return { key, state: 'stale or partial read' }
    }
    if (!records.includes(record)) return { key, state: 'outside recent window' }
    return { key, state: included.includes(record) ? 'included' : 'omitted by summary limit' }
  })
  // Keep the ordinary digest identical in both arms. Only the missing,
  // unambiguously resolved rows are eligible for a separate bounded source.
  const recovered = wanted.flatMap(({ record }, index) =>
    record && ['omitted by summary limit', 'outside recent window'].includes(coverage[index].state) ? [record] : [])
  // No exact read time: it moves on every poll and would churn the context key.
  const supplement = recovered.length ? recovered.map(record =>
    record.source + ' · ' + row(record).slice(2) + (records.includes(record) ? '' : ` · read directly within the last ${STALE_AFTER_HOURS} hours`)).join('\n') : null
  const source: ProjectSource = { id: ENGINEERING_EVIDENCE_SOURCE_ID, label: 'GitHub engineering evidence', kind: 'evidence', missionId,
    ...(lastMerge ? { recordedAt: lastMerge } : {}),
    status: 'External engineering read model (merged/open PR state and checks only); not canonical evidence, not mission completion',
    text, truncated: false }
  return {
    source, coverage, supplement, included: included.map(record => record.source),
    excluded: ordered.slice(lines.length).map(record => record.source),
    freshness: { generatedAt, ageHours: Math.max(0, Math.round((now - Date.parse(generatedAt)) / 36e5)),
      stale, unavailableSources: snapshot.unavailableSources ?? [] },
  }
}

export function engineeringFreshnessWarning(freshness: EngineeringFreshness): string {
  const age = `${freshness.ageHours} hour${freshness.ageHours === 1 ? '' : 's'}`
  return `Engineering evidence snapshot generated ${freshness.generatedAt} (${age} old)${freshness.stale ? ' — STALE: newer merges or PRs may be missing' : ''}.${
    freshness.unavailableSources.length ? ` Unavailable at last poll: ${freshness.unavailableSources.join(', ')}.` : ''}`
}

const FRESHNESS_PREFIX = 'Engineering evidence snapshot generated '

/**
 * Freshness is a request-time disclosure outside the context key, so a cached
 * review must show the current one, not the one stored when it was generated.
 */
export function withCurrentFreshness(warnings: string[], freshness: EngineeringFreshness | null | undefined): string[] {
  const kept = warnings.filter(warning => !warning.startsWith(FRESHNESS_PREFIX))
  return freshness ? [...kept, engineeringFreshnessWarning(freshness)] : kept
}

/** The configured association, read server-side only. */
export function engineeringEvidenceMissionId(): string | null {
  const value = process.env.CODEX_ENGINEERING_EVIDENCE_MISSION_ID?.trim()
  return value || null
}
