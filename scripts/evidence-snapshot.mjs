// Preserve real observations across partial source outages. Never refresh the
// timestamps of a record that could not be read during this poll.
function validRecord(r) {
  return r && typeof r === 'object' && typeof r.id === 'string' &&
    (r.missionId === null || typeof r.missionId === 'string') &&
    typeof r.source === 'string' && r.source.trim() &&
    ['merged_pr', 'live_deployment', 'published_artifact', 'confirmed_action', 'custom'].includes(r.kind) &&
    ['verified', 'unverified', 'conflict', 'stale'].includes(r.status) &&
    typeof r.claim === 'string' && typeof r.observedAt === 'string' &&
    Number.isFinite(Date.parse(r.observedAt)) && typeof r.fetchedAt === 'string' && Number.isFinite(Date.parse(r.fetchedAt))
}
export function mergeEvidenceSnapshot(previous, observations, repos, failedRepos, failedRecordIds = []) {
  if (!previous || !Number.isFinite(Date.parse(previous.generatedAt)) ||
      !Array.isArray(previous.records) || !previous.records.every(validRecord) ||
      !Array.isArray(observations) || !observations.every(validRecord)) {
    throw new Error('Invalid evidence snapshot; refusing to replace existing observations.')
  }
  const failedIds = new Set(failedRecordIds)
  const previousIds = new Set(previous.records.map(row => row.id))
  const fresh = observations.filter(row => !failedIds.has(row.id) || !previousIds.has(row.id))
  const failed = new Set(failedRepos)
  const successful = repos.filter(repo => !failed.has(repo))
  const retained = previous.records.filter(row => failedIds.has(row.id) || !successful.some(repo => row.source.startsWith(`github:${repo}#`)))
    .map(row => {
      if (failedIds.has(row.id)) {
        const current = observations.find(observation => observation.id === row.id)
        if (current?.prReadSucceeded) {
          // PR state was read successfully while check state was not. Preserve
          // the old check observation and timestamps without hiding a merge.
          const previousCheckObservation = row.previousCheckObservation ?? {
            status: row.status, claim: row.claim, observedAt: row.observedAt, fetchedAt: row.fetchedAt,
          }
          // PR identity fields come from this successful read, not the old record.
          const { prNumber, state, headSha, mergeCommitSha, mergedAt, url } = current
          return { ...row, kind: current.kind, status: 'stale', prNumber, state, headSha, mergeCommitSha, mergedAt, url,
            claim: `PR state observed ${current.observedAt}, read ${current.fetchedAt}: ${current.claim} Previous evidence observation (not current): ${previousCheckObservation.claim}`,
            prObservedAt: current.observedAt, prFetchedAt: current.fetchedAt, previousCheckObservation }
        }
        return { ...row, status: 'stale' }
      }
      return failedRepos.some(repo => row.source.startsWith(`github:${repo}#`)) ? { ...row, status: 'stale' } : row
    })
  const freshIds = new Set(fresh.map(row => row.id))
  return { generatedAt: new Date().toISOString(), unavailableSources: [...failedRepos.map(repo => `github:${repo}`), ...failedRecordIds.map(id => `check-runs:${id}`)],
    records: [...fresh, ...retained.filter(row => !freshIds.has(row.id))] }
}

// Named PRs that have left the rolling window, read again on every poll. Kept apart
// from `records`, whose counts describe the window. A failed read keeps the last
// observation and its own `fetchedAt`, so it goes stale instead of looking fresh.
export async function refreshRequestedRecords(refs, previous, windowRecords, read) {
  const rows = []
  for (const ref of refs) {
    const source = `github:${ref}`
    if (windowRecords.some(row => row.source === source)) continue
    try {
      rows.push(await read(ref))
    } catch (err) {
      console.error(`Failed to read requested ${ref}:`, err.message)
      const last = previous.find(row => validRecord(row) && row.source === source)
      if (last) rows.push(last)
    }
  }
  return rows
}

// `codex-review` is a commit status, which GitHub leaves out of check runs. Codex can
// also finish after a merge, so this is the state when the merge happened. Only
// GitHub Actions posts the real one; anyone with write access can post a lookalike.
const GITHUB_ACTIONS_BOT_ID = 41898282
export function codexReviewAtMerge(statuses, mergedAt) {
  return statuses
    .filter(s => s.context === 'codex-review' && s.creator?.id === GITHUB_ACTIONS_BOT_ID && Date.parse(s.created_at) <= Date.parse(mergedAt))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0] ?? { state: 'not recorded' }
}

// One GitHub pull request as an EvidenceRecord. Commit identity, merge time and
// URL are public repository metadata kept so a reader can tell which commit a
// merge produced. Deployment and runtime state are not observed here.
export function pullRequestRecord(repo, pr, checks, fetchedAt) {
  const merged = Boolean(pr.merged_at)
  // "failure" alone reads as a rejection; Codex may never have finished. Readers
  // find the title by its double quotes, so the reason must not add any.
  const review = checks.codexReview
  const reason = review?.state !== 'success' && review?.description ? ` (${review.description.replaceAll('"', "'")})` : ''
  return {
    id: `github-pr-${repo}-${pr.number}`,
    missionId: null,
    source: `github:${repo}#${pr.number}`,
    kind: merged ? 'merged_pr' : 'custom',
    status: merged ? checks.status : 'unverified',
    claim: merged
      ? `PR #${pr.number} "${pr.title}" merged. ${checks.claim}${review ? ` codex-review check at merge: ${review.state}${reason}.` : ''}`
      : `PR #${pr.number} "${pr.title}" ${pr.state === 'closed' ? 'closed without merging' : 'open, not yet merged'}.`,
    observedAt: pr.updated_at,
    fetchedAt,
    prReadSucceeded: true,
    prNumber: pr.number,
    state: merged ? 'merged' : pr.state === 'closed' ? 'closed' : pr.draft ? 'draft' : 'open',
    headSha: pr.head?.sha ?? null,
    mergeCommitSha: merged ? pr.merge_commit_sha ?? null : null,
    mergedAt: pr.merged_at ?? null,
    codexReview: merged ? review?.state ?? null : null,
    url: pr.html_url ?? null,
  }
}
