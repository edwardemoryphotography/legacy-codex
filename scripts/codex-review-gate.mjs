// AGENTS.md rule 5: do not merge until the Codex review has finished, with no
// open findings, on the exact commit being merged. PR #253 merged 29 seconds after
// it was marked ready, by an agent that had the rule in context. This reads the
// state Codex publishes and fails closed on anything else.
//
//   node scripts/codex-review-gate.mjs <pr>            check only (exit 0 or 1)
//   node scripts/codex-review-gate.mjs <pr> --merge    check, then merge that exact commit
//   node scripts/codex-review-gate.mjs <pr> --status   check, then post the `codex-review` commit status (CI)
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// chatgpt-codex-connector[bot]. The numeric id, because a login can be imitated.
export const CODEX_BOT_ID = 199175422
export const STATUS_CONTEXT = 'codex-review'
const STATE = /<!-- codex-review-state:v1 (\{.*?\}) -->/s
const short = sha => String(sha).slice(0, 7)

/**
 * @param {{ comments: any[], editors?: Map<number, number | null>, headSha?: string, draft: boolean, readyAt?: string | null }} pr
 *   editors: comment id to the id of its last editor, null when never edited
 *   readyAt: the latest time the pull request was marked ready for review
 * @returns {{ state: 'success' | 'pending' | 'failure', reason: string }}
 */
export function evaluateCodexReview({ comments, editors, headSha, draft, readyAt = null }) {
  if (!/^[0-9a-f]{40}$/.test(headSha ?? '')) return { state: 'failure', reason: 'The pull request head commit could not be read.' }
  if (draft !== false) return { state: 'pending', reason: 'Still a draft. Marking it ready starts the Codex review that counts.' }
  const latest = comments
    .filter(comment => comment?.user?.id === CODEX_BOT_ID && comment.body?.includes('codex-review-state:'))
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))[0]
  if (!latest) return { state: 'pending', reason: `No Codex review yet for ${short(headSha)}.` }

  // Anyone with write access can edit this comment, and it still shows Codex as
  // its author. Only a comment last edited by Codex, or never edited, counts.
  const editor = editors?.get(latest.id)
  if (editor !== null && editor !== CODEX_BOT_ID) return { state: 'failure', reason: 'The Codex review comment was edited by someone else, or its editor could not be read.' }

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

const EDITORS = `query($owner: String!, $repo: String!, $number: Int!, $endCursor: String) {
  repository(owner: $owner, name: $repo) { pullRequest(number: $number) { comments(first: 100, after: $endCursor) {
    pageInfo { hasNextPage endCursor }
    nodes { databaseId lastEditedAt editor { ... on Bot { databaseId } ... on User { databaseId } } }
  } } }
}`

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

function main([number, action]) {
  if (!/^\d+$/.test(number ?? '') || ![undefined, '--merge', '--status'].includes(action)) {
    console.error('Usage: node scripts/codex-review-gate.mjs <pr number> [--merge | --status]')
    return 2
  }
  const all = path => JSON.parse(gh('api', '--paginate', '--slurp', `repos/{owner}/{repo}/issues/${number}/${path}?per_page=100`)).flat()
  const { head: { sha: headSha }, draft } = JSON.parse(gh('api', `repos/{owner}/{repo}/pulls/${number}`))
  const readyAt = all('events').filter(event => event.event === 'ready_for_review').map(event => event.created_at).sort().at(-1) ?? null
  const editors = new Map(JSON.parse(gh('api', 'graphql', '--paginate', '--slurp', '-F', 'owner={owner}', '-F', 'repo={repo}', '-F', `number=${number}`, '-f', `query=${EDITORS}`))
    .flatMap(page => page.data.repository.pullRequest.comments.nodes)
    .map(node => [node.databaseId, node.lastEditedAt ? node.editor?.databaseId : null]))
  const { state, reason } = evaluateCodexReview({ comments: all('comments'), editors, headSha, draft, readyAt })
  console.log(`${state.toUpperCase()} · PR ${number} · ${headSha}\n${reason}`)

  if (action === '--status') {
    gh('api', '--method', 'POST', `repos/{owner}/{repo}/statuses/${headSha}`,
      '-f', `state=${state}`, '-f', `context=${STATUS_CONTEXT}`, '-f', `description=${reason.slice(0, 140)}`)
    return 0 // the status carries the verdict; a red job would only repeat it
  }
  if (state !== 'success') return 1
  // The commit that passed is the only commit GitHub may merge.
  if (action === '--merge') console.log(gh('pr', 'merge', number, '--squash', '--match-head-commit', headSha))
  return 0
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2))
