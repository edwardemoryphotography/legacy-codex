import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SNAPSHOT, snapshotProblem } from './publish-evidence-snapshot.mjs'

const line = (path = SNAPSHOT, from = '100644', to = '100644', kind = 'M') => `:${from} ${to} aaaaaaa bbbbbbb ${kind}\t${path}`
const text = readFileSync(SNAPSHOT, 'utf8')
const good = { rawDiff: line(), parents: ['base'], base: 'base', text, current: text }
const refused = change => assert.notEqual(snapshotProblem({ ...good, ...change }), null, JSON.stringify(change).slice(0, 120))

test('the committed snapshot, changed alone, qualifies', () => assert.equal(snapshotProblem(good), null))
test('any other changed file loses the exemption', () => {
  refused({ rawDiff: '' })
  refused({ rawDiff: line('src/app/page.tsx') })
  refused({ rawDiff: `${line()}\n${line('.github/workflows/ci.yml')}` })
  refused({ rawDiff: line(`${SNAPSHOT}.mjs`) })
})
test('a link, an executable, a new file or a deletion loses the exemption', () => {
  refused({ rawDiff: line(SNAPSHOT, '100644', '120000', 'T') })
  refused({ rawDiff: line(SNAPSHOT, '100644', '100755') })
  refused({ rawDiff: line(SNAPSHOT, '000000', '100644', 'A') })
  refused({ rawDiff: line(SNAPSHOT, '100644', '000000', 'D') })
})
test('hidden extra commits or a merge lose the exemption', () => {
  refused({ parents: ['other'] })
  refused({ parents: ['base', 'other'] })
})
test('content that is not a bounded snapshot loses the exemption', () => {
  for (const text of ['', 'null', '[]', '{}', '{"records":[]}', '{"records":{},"generatedAt":"2026-12-23T00:00:00Z"}', `"${'x'.repeat(1024 * 1024)}"`]) refused({ text })
})

test('an older snapshot never replaces a newer one', () => {
  const at = generatedAt => JSON.stringify({ records: [], generatedAt })
  refused({ text: at('2026-12-23T08:00:00Z'), current: at('2026-12-23T12:00:00Z') })
  assert.equal(snapshotProblem({ ...good, text: at('2026-12-23T12:00:00Z'), current: at('2026-12-23T08:00:00Z') }), null)
})

const workflow = readFileSync('.github/workflows/evidence-bridge.yml', 'utf8')
test('only a run from main can reach the secrets or the write access', () => {
  const [build, publish] = workflow.split(/^ {2}publish:$/m)
  assert.match(build, /if: github\.ref == 'refs\/heads\/main'/)
  assert.match(publish, /if: github\.ref == 'refs\/heads\/main'/)
  assert.doesNotMatch(build, /: write/)
  assert.doesNotMatch(publish, /secrets\./)
})
