// AGENTS.md rule 5. Since 2026-12-24 (owner decision, Codex was out of usage) a
// merge no longer waits for Codex. It needs a passing `verify` on the exact commit
// and no open Codex finding. The `codex-review` status keeps reporting what Codex
// really did, so a commit it never reviewed is never recorded as reviewed.
//
//   node scripts/codex-review-gate.mjs <pr>            check only (exit 0 or 1)
//   node scripts/codex-review-gate.mjs <pr> --merge    check, then merge that exact commit
//   node scripts/codex-review-gate.mjs <pr> --status   check, then post the `codex-review` commit status (CI)
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// chatgpt-codex-connector[bot]. The numeric id, because a login can be imitated.
export const CODEX_BOT_ID = 199175422
export const STATUS_CONTEXT = 'codex-review'
const BASE_CHANGES = ['base_ref_changed', 'automatic_base_change_succeeded']
const STATE = /<!-- codex-review-state:v1 (\{.*?\}) -->/s
const short = sha => String(sha).slice(0, 7)

/**
 * @param {{ comments: any[], headSha?: string, draft: boolean, intoDefault: boolean, retargeted: boolean, readyAt?: string | null }} pr
 *   comments: each with `editorId`, the id of its last editor, null when never edited
 *   intoDefault: whether the pull request targets the default branch
 *   retargeted: whether its base branch was ever changed
 *   readyAt: the latest time the pull request was marked ready for review
 * @returns {{ state: 'success' | 'pending' | 'failure', reason: string }}
 */
export function evaluateCodexReview({ comments, headSha, draft, intoDefault, retargeted, readyAt = null }) {
  if (!/^[0-9a-f]{40}$/.test(headSha ?? '')) return { state: 'failure', reason: 'The pull request head commit could not be read.' }
  if (draft !== false) return { state: 'pending', reason: 'Still a draft. Marking it ready starts the Codex review that counts.' }
  // A status belongs to the commit, not the pull request. Reviewed against a side
  // branch, a commit can carry changes Codex never saw, and still be pushed to main.
  if (intoDefault !== true) return { state: 'failure', reason: 'This pull request does not target the default branch, so its review does not cover everything main would receive.' }
  if (retargeted !== false) return { state: 'failure', reason: 'The base branch was changed, so the review may cover another diff. Open a new pull request.' }
  const latest = comments
    .filter(comment => comment?.user?.id === CODEX_BOT_ID && comment.body?.includes('codex-review-state:'))
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))[0]
  if (!latest) return { state: 'pending', reason: `No Codex review yet for ${short(headSha)}.` }

  // Anyone with write access can edit this comment, and it still shows Codex as
  // its author. Only a comment last edited by Codex, or never edited, counts.
  if (latest.editorId !== null && latest.editorId !== CODEX_BOT_ID) return { state: 'failure', reason: 'The Codex review comment was edited by someone else, or its editor could not be read.' }

  // Marking a pull request ready starts a new review about ten seconds later.
  // #225, #232 and #234 merged on an earlier clean review inside that gap, and
  // the new review then found problems.
  if (readyAt && !(Date.parse(latest.updated_at) > Date.parse(readyAt))) return { state: 'pending', reason: 'Codex has not reviewed this since it was marked ready.' }

  let review
  try { review = JSON.parse(latest.body.match(STATE)[1]).code_review } catch { /* unreadable state is not a pass */ }
  if (!review || typeof review !== 'object') return { state: 'failure', reason: 'The Codex review state could not be read.' }

  if (review.commit_sha !== headSha) return { state: 'pending', reason: `Codex reviewed ${short(review.commit_sha)}; the head is ${short(headSha)}. Ask for a new review.` }
  if (review.status === 'running') return { state: 'pending', reason: `Codex is still reviewing ${short(headSha)}.` }
  if (review.status !== 'completed') return { state: 'failure', reason: `Codex review status is "${review.status}", not completed.` }
  // `has_any_findings` covers the whole pull request and stays true after fixes
  // (#234), so only the unresolved flag, set when a review completes, decides.
  if (review.has_unresolved_findings !== false) return { state: 'failure', reason: `Codex has open findings as of ${short(headSha)}. Fix them, resolve the threads, then ask for a new review.` }
  return { state: 'success', reason: `Codex finished on ${short(headSha)} with no open findings.` }
}

/**
 * Whether a merge may go ahead. Codex having reviewed is not required; anything it
 * did find must be resolved. Unknown or unreadable values block.
 * @param {{ headSha?: string, draft: boolean, intoDefault: boolean, retargeted: boolean, openFindings: number | null, verify: (string | null)[] }} pr
 *   openFindings: unresolved review threads started by Codex, null when unreadable
 *   verify: conclusion of every current `verify` run on the head commit. GitHub keeps
 *     one per trigger, so a newer manual pass must not hide a failed pull request run
 * @returns {{ ok: boolean, reason: string }}
 */
export function evaluateMerge({ headSha, draft, intoDefault, retargeted, openFindings, verify }) {
  const no = reason => ({ ok: false, reason })
  if (!/^[0-9a-f]{40}$/.test(headSha ?? '')) return no('The pull request head commit could not be read.')
  if (draft !== false) return no('Still a draft.')
  if (intoDefault !== true) return no('This pull request does not target the default branch.')
  if (retargeted !== false) return no('The base branch was changed, so the checks may cover another diff. Open a new pull request.')
  if (openFindings !== 0) return no(openFindings > 0 ? `Codex has ${openFindings} open finding(s). Fix them and resolve the threads.` : 'Codex findings could not be read.')
  if (!Array.isArray(verify) || !verify.length) return no(`verify has not run on ${short(headSha)}.`)
  const bad = verify.find(conclusion => conclusion !== 'success')
  if (bad !== undefined) return no(`A verify run on ${short(headSha)} is "${bad ?? 'not finished'}", not success.`)
  return { ok: true, reason: `verify passed on ${short(headSha)} and Codex has no open findings.` }
}

// Body and editor come from one response, so an edit cannot slip in between them.
const COMMENTS = `query($owner: String!, $repo: String!, $number: Int!, $endCursor: String) {
  repository(owner: $owner, name: $repo) { pullRequest(number: $number) { comments(first: 100, after: $endCursor) {
    pageInfo { hasNextPage endCursor }
    nodes { body updatedAt lastEditedAt author { ... on Bot { databaseId } } editor { ... on Bot { databaseId } ... on User { databaseId } } }
  } } }
}`

const THREADS = `query($owner: String!, $repo: String!, $number: Int!, $endCursor: String) {
  repository(owner: $owner, name: $repo) { pullRequest(number: $number) { reviewThreads(first: 100, after: $endCursor) {
    pageInfo { hasNextPage endCursor }
    nodes { isResolved comments(first: 1) { nodes { author { ... on Bot { databaseId } } } } }
  } } }
}`

const GITHUB_ACTIONS_APP_ID = 15368
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

function main([number, action]) {
  if (!/^\d+$/.test(number ?? '') || ![undefined, '--merge', '--status'].includes(action)) {
    console.error('Usage: node scripts/codex-review-gate.mjs <pr number> [--merge | --status]')
    return 2
  }
  const pages = (...args) => JSON.parse(gh('api', '--paginate', '--slurp', ...args))
  const { head: { sha: headSha }, base, draft } = JSON.parse(gh('api', `repos/{owner}/{repo}/pulls/${number}`))
  const query = text => pages('graphql', '-F', 'owner={owner}', '-F', 'repo={repo}', '-F', `number=${number}`, '-f', `query=${text}`)
  const comments = query(COMMENTS)
    .flatMap(page => page.data.repository.pullRequest.comments.nodes)
    .map(node => ({ user: { id: node.author?.databaseId }, body: node.body, updated_at: node.updatedAt, editorId: node.lastEditedAt ? node.editor?.databaseId : null }))
  const events = pages(`repos/{owner}/{repo}/issues/${number}/events?per_page=100`).flat()
  const pr = {
    headSha, draft,
    intoDefault: base.ref === base.repo.default_branch,
    retargeted: events.some(event => BASE_CHANGES.includes(event.event)),
  }
  const { state, reason } = evaluateCodexReview({
    ...pr, comments,
    readyAt: events.filter(event => event.event === 'ready_for_review').map(event => event.created_at).sort().at(-1) ?? null,
  })
  console.log(`Codex review: ${state.toUpperCase()} · PR ${number} · ${headSha}\n${reason}`)

  if (action === '--status') {
    gh('api', '--method', 'POST', `repos/{owner}/{repo}/statuses/${headSha}`,
      '-f', `state=${state}`, '-f', `context=${STATUS_CONTEXT}`, '-f', `description=${reason.slice(0, 140)}`)
    return 0 // the status carries the verdict; a red job would only repeat it
  }
  const openFindings = query(THREADS)
    .flatMap(page => page.data.repository.pullRequest.reviewThreads.nodes)
    .filter(thread => !thread.isResolved && thread.comments.nodes[0]?.author?.databaseId === CODEX_BOT_ID).length
  const runs = JSON.parse(gh('api', `repos/{owner}/{repo}/commits/${headSha}/check-runs?check_name=verify&filter=latest&per_page=100&app_id=${GITHUB_ACTIONS_APP_ID}`))
    .check_runs
  const merge = evaluateMerge({ ...pr, openFindings, verify: runs.map(run => run.conclusion) })
  console.log(`Merge: ${merge.ok ? 'ALLOWED' : 'BLOCKED'}\n${merge.reason}`)
  if (!merge.ok) return 1
  // The commit that was checked is the only commit GitHub may merge.
  if (action === '--merge') console.log(gh('pr', 'merge', number, '--squash', '--match-head-commit', headSha))
  return 0
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2))
