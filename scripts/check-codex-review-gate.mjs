import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CODEX_BOT_ID, evaluateCodexReview, evaluateMerge } from './codex-review-gate.mjs'

// Commit ids, timestamps and states below are the ones Codex really published
// on these pull requests (GitHub comment edit history, read 2026-12-22).
const HEAD_249 = '37191cd9cd6674f7bafdf9545608cd60ad6d8e58'
const HEAD_253 = '592af1d63315a2ae00e5d9572220121685a651ad'
const HEAD_254 = '1b6c5137a52c69c58d77214a29426dbb4af9e053'
const comment = (review, updated_at, id = CODEX_BOT_ID) => ({
  user: { id }, updated_at, editorId: CODEX_BOT_ID,
  body: `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review: review })} -->`,
})
const state = (commit_sha, status, found) => ({ commit_sha, has_any_findings: found, has_unresolved_findings: found, status })
const verdict = (comments, headSha, pr = {}) => evaluateCodexReview({ comments, headSha, draft: false, intoDefault: true, retargeted: false, ...pr }).state

test('#253: still running 18 seconds before it was merged, so it blocks', () => {
  assert.equal(verdict([comment(state(HEAD_253, 'running', null), '2026-12-22T18:45:56Z')], HEAD_253), 'pending')
})
test('#253: the finished review had a finding, so it still blocks', () => {
  assert.equal(verdict([comment(state(HEAD_253, 'completed', true), '2026-12-22T18:47:38Z')], HEAD_253), 'failure')
})
test('#249 and #254: finished with no findings on the exact head, so they pass', () => {
  assert.equal(verdict([comment(state(HEAD_249, 'completed', false), '2026-12-10T21:01:56Z')], HEAD_249), 'success')
  assert.equal(verdict([comment(state(HEAD_254, 'completed', false), '2026-12-22T19:26:39Z')], HEAD_254), 'success')
})

test('a clean review of another commit never carries over to a new head', () => {
  assert.equal(verdict([comment(state(HEAD_249, 'completed', false), '2026-12-10T21:01:56Z')], HEAD_254), 'pending')
})
test('the newest Codex state wins, whatever order GitHub returns', () => {
  const clean = comment(state(HEAD_254, 'completed', false), '2026-12-22T19:26:39Z')
  const rerun = comment(state(HEAD_254, 'running', null), '2026-12-22T19:30:00Z')
  assert.equal(verdict([rerun, clean], HEAD_254), 'pending')
  assert.equal(verdict([clean, rerun], HEAD_254), 'pending')
})
test('only the Codex bot counts, by numeric id', () => {
  assert.equal(verdict([comment(state(HEAD_254, 'completed', false), '2026-12-22T19:26:39Z', 1)], HEAD_254), 'pending')
})
const CLEAN_254 = comment(state(HEAD_254, 'completed', false), '2026-12-22T19:26:39Z')
test('a Codex comment that someone else edited never passes', () => {
  assert.equal(verdict([{ ...CLEAN_254, editorId: null }], HEAD_254), 'success')
  assert.equal(verdict([{ ...CLEAN_254, editorId: 42 }], HEAD_254), 'failure')
  assert.equal(verdict([{ ...CLEAN_254, editorId: undefined }], HEAD_254), 'failure')
})
test('#201: reviewed against a side branch, so it says nothing about main', () => {
  for (const intoDefault of [false, undefined]) assert.equal(verdict([CLEAN_254], HEAD_254, { intoDefault }), 'failure')
})
test('a pull request moved to main after a review elsewhere never passes', () => {
  for (const retargeted of [true, undefined]) assert.equal(verdict([CLEAN_254], HEAD_254, { retargeted }), 'failure')
})

const HEAD_234 = 'fea7e279c6c41c4ffb86ed88b1681956a55dfe10'
const CLEAN_234 = comment({ commit_sha: HEAD_234, has_any_findings: true, has_unresolved_findings: false, status: 'completed' }, '2026-12-01T16:43:22Z')
test('#234: findings fixed in earlier commits do not block a clean final review', () => {
  assert.equal(verdict([CLEAN_234], HEAD_234), 'success')
})
test('#234: marked ready at 18:59:36Z, so the 16:43Z review no longer counts', () => {
  assert.equal(verdict([CLEAN_234], HEAD_234, { readyAt: '2026-12-01T18:59:36Z' }), 'pending')
})
test('#254: its review finished after it was marked ready, so it passes', () => {
  assert.equal(verdict([comment(state(HEAD_254, 'completed', false), '2026-12-22T19:26:39Z')], HEAD_254, { readyAt: '2026-12-22T19:25:38Z' }), 'success')
})
test('a draft never passes, so no early pass is left on the commit when it is marked ready', () => {
  assert.equal(verdict([CLEAN_234], HEAD_234, { draft: true }), 'pending')
  assert.equal(verdict([CLEAN_234], HEAD_234, { draft: undefined }), 'pending')
})
test('anything missing, unknown or unreadable fails closed', () => {
  assert.notEqual(verdict([], HEAD_254), 'success')
  assert.notEqual(verdict([], undefined), 'success')
  for (const review of [null, 'completed', {}, state(HEAD_254, 'completed', null), state(HEAD_254, 'failed', false), state(HEAD_254, null, false), state(null, 'completed', false), { commit_sha: HEAD_254, status: 'completed' }]) {
    assert.notEqual(verdict([comment(review, '2026-12-22T19:26:39Z')], HEAD_254), 'success', JSON.stringify(review))
  }
  const broken = { user: { id: CODEX_BOT_ID }, updated_at: '2026-12-22T19:26:39Z', body: '<!-- codex-review-state:v1 {"code_review": -->' }
  assert.notEqual(verdict([broken], HEAD_254), 'success')
  const older = comment(state(HEAD_254, 'completed', false), '2026-12-22T19:00:00Z')
  assert.notEqual(verdict([older, broken], HEAD_254), 'success')
})

// The commit and state Codex published on #274 when it ran out of usage.
const HEAD_274 = '35764929c59f4c4d3cc40978a02aa9936f8a045c'
const READY = { headSha: HEAD_274, draft: false, intoDefault: true, retargeted: false, openFindings: 0, verify: ['success'] }
test('#274: Codex ran out of usage, so the merge may go ahead but is never recorded as reviewed', () => {
  assert.equal(evaluateMerge(READY).ok, true)
  assert.equal(verdict([comment(state(HEAD_274, 'failed', true), '2026-12-24T08:42:21Z')], HEAD_274), 'failure')
})
test('a merge still needs verify on this commit and no open Codex finding', () => {
  for (const change of [{ verify: ['success', 'failure'] }, { verify: ['failure', 'success'] }, { verify: [null] }, { verify: [] }, { verify: undefined }, { openFindings: 1 }, { openFindings: null }, { openFindings: undefined },
    { draft: true }, { draft: undefined }, { intoDefault: false }, { retargeted: true }, { retargeted: undefined }, { headSha: undefined }]) {
    assert.equal(evaluateMerge({ ...READY, ...change }).ok, false, JSON.stringify(change))
  }
})
