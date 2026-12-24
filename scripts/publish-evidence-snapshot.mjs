// Lands a refreshed evidence snapshot on `main` without bypassing the required
// checks. The commit goes to a temporary branch and the real `verify` job runs on it.
// GitHub does not count a job started by workflow_dispatch toward a required check,
// so once it passes, the result is posted as a `verify` status linking to that run.
// `codex-review` is posted only for a commit that changes the snapshot and nothing
// else. `main` then moves to that exact commit. Never a force-push.
//
//   node scripts/publish-evidence-snapshot.mjs <new snapshot file>
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const SNAPSHOT = 'public/notes/evidence-snapshot.json'
const MAX_BYTES = 1024 * 1024
const ATTEMPTS = 3
const VERIFY_MINUTES = 20

/**
 * Why a commit may not use the snapshot exemption, or null when it may.
 * @param {{ rawDiff: string, parents: string[], base: string, text: string, current: string }} commit
 *   current: the snapshot on main now
 *   rawDiff: `git diff --raw --no-renames` between base and the commit
 */
export function snapshotProblem({ rawDiff, parents, base, text, current }) {
  if (parents.length !== 1 || parents[0] !== base) return 'The commit is not a single step on top of main.'
  const changes = rawDiff.split('\n').filter(Boolean)
  if (changes.length !== 1) return `Expected 1 changed file, found ${changes.length}.`
  const match = /^:(\d{6}) (\d{6}) \S+ \S+ ([A-Z])\d*\t(.+)$/.exec(changes[0])
  if (!match || match[4] !== SNAPSHOT) return 'A file other than the snapshot changed.'
  if (match[1] !== '100644' || match[2] !== '100644' || match[3] !== 'M') return 'The snapshot must stay an ordinary, existing file.'
  if (Buffer.byteLength(text) > MAX_BYTES) return 'The snapshot is larger than 1 MB.'
  let data
  try { data = JSON.parse(text) } catch { return 'The snapshot is not valid JSON.' }
  if (!data || !Array.isArray(data.records) || !Number.isFinite(Date.parse(data.generatedAt))) return 'The snapshot has no records list or valid date.'
  // Re-running an old failed job would otherwise put its saved, older snapshot back.
  if (Date.parse(data.generatedAt) < Date.parse(JSON.parse(current).generatedAt)) return 'main already has a newer snapshot.'
  return null
}

const run = (command, ...args) => execFileSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim()
const git = (...args) => run('git', ...args)
const gh = (...args) => run('gh', ...args)
const sleep = seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000))

/** The address of the `verify` run that passed on this commit, or null. */
async function verifiedRun(sha) {
  for (const end = Date.now() + VERIFY_MINUTES * 60_000; Date.now() < end; await sleep(15)) {
    const { check_runs: runs } = JSON.parse(gh('api', `repos/{owner}/{repo}/commits/${sha}/check-runs?check_name=verify&filter=latest`))
    if (runs[0]?.status === 'completed') return runs[0].conclusion === 'success' ? runs[0].html_url : null
  }
  return null
}

const pass = (sha, context, description, ...rest) => gh('api', '--method', 'POST', `repos/{owner}/{repo}/statuses/${sha}`,
  '-f', 'state=success', '-f', `context=${context}`, '-f', `description=${description}`, ...rest)

async function main([file]) {
  const next = readFileSync(file, 'utf8')
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    git('fetch', '--quiet', 'origin', 'main')
    const base = git('rev-parse', 'FETCH_HEAD')
    git('checkout', '--quiet', '--force', '--detach', base)
    writeFileSync(SNAPSHOT, next)
    git('add', '--', SNAPSHOT)
    if (!git('diff', '--cached', '--name-only')) { console.log('No evidence changes.'); return 0 }
    git('commit', '--quiet', '-m', 'chore: update evidence snapshot')
    const sha = git('rev-parse', 'HEAD')

    const problem = snapshotProblem({
      rawDiff: git('diff', '--raw', '--no-renames', base, sha),
      parents: git('show', '-s', '--format=%P', sha).split(' '), base, text: git('show', `${sha}:${SNAPSHOT}`), current: git('show', `${base}:${SNAPSHOT}`),
    })
    if (problem) { console.error(problem); return 1 }

    const branch = `evidence-snapshot-${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}-${attempt}`
    git('push', '--quiet', 'origin', `${sha}:refs/heads/${branch}`)
    try {
      gh('workflow', 'run', 'ci.yml', '--ref', branch)
      const verifyRun = await verifiedRun(sha)
      if (!verifyRun) { console.error(`verify did not pass on ${sha}.`); return 1 }
      pass(sha, 'verify', 'The verify job passed on this commit.', '-f', `target_url=${verifyRun}`)
      pass(sha, 'codex-review', 'Not reviewed by Codex: only the evidence snapshot changed.')
      try {
        git('push', 'origin', `${sha}:refs/heads/main`)
        console.log(`Published ${sha}.`)
        return 0
      } catch (error) {
        git('fetch', '--quiet', 'origin', 'main')
        if (git('rev-parse', 'FETCH_HEAD') === base) throw error // refused, not overtaken
        console.log(`main moved during attempt ${attempt}.`)
      }
    } finally {
      try { git('push', '--quiet', 'origin', '--delete', branch) } catch { console.warn(`Could not delete ${branch}.`) }
    }
  }
  console.error(`main kept moving. Gave up after ${ATTEMPTS} attempts.`)
  return 1
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2))
