import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { unsupportedOutcomeAssertions, unsupportedOutcomeFindings, unsupportedReviewFindings } from './claimIntegrity'

// Real, committed source prose. No invented provider outputs, model completions,
// evidence rows or user projects are used for these language-boundary checks.
const continuity = readFileSync('docs/verification/builder-continuity-2026-10-31.md', 'utf8')
const ownership = readFileSync('docs/architecture/data-ownership.md', 'utf8')
const line = (file: string, words: string) => {
  const found = readFileSync(file, 'utf8').split('\n').find(text => text.includes(words))
  expect(found, `${file} still contains "${words}"`).toBeDefined()
  return found!
}

describe('review claim publication gate', () => {
  it('holds a documented assertion about CI success for authoritative evidence, even if a model repeats it', () => {
    const observed = continuity.split('\n').find(line => line.includes('passed every gate'))
    expect(observed).toBeDefined()
    // Remove Markdown link syntax; preserve the actual published words.
    const readable = observed!.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    expect(unsupportedOutcomeAssertions(readable)).not.toHaveLength(0)
  })

  it('does not turn an explicit limit on verification into an affirmative completion claim', () => {
    const observed = continuity.split('\n').find(line => line.includes('not a real person'))
    expect(observed).toBeDefined()
    expect(unsupportedOutcomeAssertions(observed!)).toHaveLength(0)
  })

  it('leaves the actual canonical ownership boundary intact', () => {
    const rule = ownership.split('\n').find(line => line.includes('Merged != Deployed'))
    expect(rule).toBeDefined()
    expect(unsupportedOutcomeAssertions(rule!)).toHaveLength(0)
  })

  it('does not treat an actual user-workflow limitation as a completed result', () => {
    const rule = continuity.split('\n').find(line => line.includes('No mission, action or lesson was submitted.'))
    expect(rule).toBeDefined()
    expect(unsupportedOutcomeAssertions(rule!)).toHaveLength(0)
  })

  // Genuine repository prose the gate used to block. Each is uncertainty, a
  // condition, an indirect question, correlative negation or a quoted mention:
  // the cognition the review prompt asks for, not an outcome assertion.
  it.each([
    ['docs/verification/model-accountability-transparency-2026-11-02.md', 'whether the correction was verified'],
    ['AGENTS.md', 'A bug-fix request is done when the bug is fixed and verified'],
    ['docs/verification/lesson-delivery-economy-2026-11-29.md', 'A shared helper is premature until'],
    ['docs/boomerangs/README.md', 'when this feature is deployed'],
    ['STATE.md', 'Neither model critique nor human confirmation is verified evidence'],
    ['docs/visualizations/legacy-codex-origin/research-notes.md', 'without pretending every connected-looking capability is live'],
    ['docs/requirements/ai-claim-accountability-and-investigation-2026-11-02.md', 'an actual executed test result for'],
  ])('does not block uncertainty or a condition in %s', (file, words) => {
    expect(unsupportedOutcomeAssertions(line(file, words))).toHaveLength(0)
  })

  // Genuine affirmative outcome reports. A model repeating any of them as its
  // own claim must still be held, whatever else the sentence contains.
  it.each([
    ['docs/patches/README.md', 'The fix was verified and **deployed live**'],
    ['docs/verification/project-status-2026-09-07.md', 'Mission save/resume is shipped on this SHA'],
    ['docs/verification/mission-reply-overlap-2026-11-04.md', '635 Vitest tests passed'],
    ['docs/verification/lesson-delivery-economy-2026-11-29.md', 'The local fix is verified.'],
  ])('still blocks the affirmative outcome claim in %s', (file, words) => {
    expect(unsupportedOutcomeAssertions(line(file, words))).not.toHaveLength(0)
  })

  it('scopes an exemption to its own clause, so a hedge cannot launder a claim', () => {
    const affirmed = line('docs/verification/project-status-2026-09-07.md', 'Mission save/resume is shipped on this SHA')
      .slice(line('docs/verification/project-status-2026-09-07.md', 'Mission save/resume is shipped on this SHA').indexOf('Mission save/resume'))
    // The same real claim, preceded by a separate conditional clause or followed
    // by a question in another clause, is still the model asserting it.
    expect(unsupportedOutcomeAssertions(`If the owner asks, ${affirmed}`)).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions(`${affirmed.replace(/[.\s]+$/, '')}, so what is next?`)).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions(`It is unclear what comes next, but ${affirmed}`)).not.toHaveLength(0)
    // An exempted first match does not shield a later one, and attribution
    // covers only the clause it introduces.
    expect(unsupportedOutcomeAssertions(`Whether the change is deployed is unknown, but ${affirmed}`)).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions(`According to the notes, the blocker is unclear, but ${affirmed}`)).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions(`Whether the change is deployed is unknown but ${affirmed}`)).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions('According to the snapshot, the change was deployed.')).toHaveLength(0)
    // A reporting colon carries its attribution into that clause only.
    expect(unsupportedOutcomeAssertions('The saved note says: the change is deployed.')).toHaveLength(0)
    // 'and' after a complete clause starts an independent assertion; between noun phrases it does not.
    expect(unsupportedOutcomeAssertions('Whether the change is deployed is unknown and tests passed.')).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions('Hold until the restore and count findings are fixed.')).toHaveLength(0)
    expect(unsupportedOutcomeAssertions('The note says the change is deployed and is verified.')).toHaveLength(0)
    expect(unsupportedOutcomeAssertions('The note says that the change is deployed and that tests passed.')).toHaveLength(0)
    expect(unsupportedOutcomeAssertions('Whether the change is deployed is unknown and that build passed.')).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions('Whether the change is deployed is unknown and is verified.')).toHaveLength(0)
    // A subordinator used as a noun or adverb does not make the outcome conditional.
    expect(unsupportedOutcomeAssertions('The once broken feature is fixed.')).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions('The if statement is fixed.')).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions('The feature was once broken and is fixed.')).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions('According to the notes, the blocker is unclear but the change is deployed.')).not.toHaveLength(0)
    // A closed parenthetical keeps the surrounding attribution; a claim inside one is still checked.
    expect(unsupportedOutcomeAssertions('The note says the change (v2) is deployed.')).toHaveLength(0)
    expect(unsupportedOutcomeAssertions('The note says the change is pending (the build passed).')).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions('The note says the change (v2) is pending, but the change is deployed.')).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions(`The saved note says: the change is pending, but ${affirmed}`)).not.toHaveLength(0)
    // Uncertainty or a source verb must govern the outcome, not merely precede it.
    expect(unsupportedOutcomeAssertions(`The previously unknown ${affirmed.charAt(0).toLowerCase()}${affirmed.slice(1)}`)).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions('The snapshot records that the change was deployed.')).toHaveLength(0)
    // A modal hedges only its own verb, not a complement clause.
    expect(unsupportedOutcomeAssertions(`You should know ${affirmed.charAt(0).toLowerCase()}${affirmed.slice(1)}`)).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions('The upload might have been deployed.')).toHaveLength(0)
    expect(unsupportedOutcomeAssertions(`The snapshot records no blocker, and ${affirmed}`)).not.toHaveLength(0)
    expect(unsupportedOutcomeAssertions(`Whether ${affirmed.charAt(0).toLowerCase()}${affirmed.slice(1)}`)).toHaveLength(0)
  })

  // The first sentence is the one Codex reported on PR #231, reproduced on main
  // on 2026-12-22: "that change" is a demonstrative, not an open that-clause.
  it.each([
    'Whether that change is deployed is unknown and that build passed.',
    'Whether that change is deployed is unknown or that build passed.',
    'If that change is deployed is unclear and that build passed.',
    'It is unclear whether that change is live and that build passed.',
    'Whether that one is live is unknown and that fix is deployed.',
    'Whether that change is deployed is unknown and that deployment has been verified.',
    'Whether the change that you made is deployed is unknown and that build passed.',
    'Whether the note says that the change is live is unknown and that build passed.',
    'Whether it is known that the change is live is unclear and that build passed.',
  ])('does not let an earlier "that" shield an independent claim: %s', sentence => {
    expect(unsupportedOutcomeAssertions(sentence)).not.toHaveLength(0)
  })

  it.each([
    'The snapshot records that the change was deployed and that the build passed.',
    'The report states that CI passed and that the fix is deployed.',
    'No source shows that the change is deployed and that tests passed.',
    'Not known that CI ran and that tests passed.',
    'No proof that it is live and that CI passed.',
    'It is unknown whether the change is deployed and whether that build passed.',
    'Whether that change is deployed is unknown.',
  ])('still allows a parallel that-clause under one governing word: %s', sentence => {
    expect(unsupportedOutcomeAssertions(sentence)).toHaveLength(0)
  })

  it('names the blocked field and a fixed rule code, never the sentence', () => {
    const claim = line('docs/verification/mission-reply-overlap-2026-11-04.md', '635 Vitest tests passed')
    expect(unsupportedOutcomeFindings(claim)[0].rule).toBe('checks_passed')
    const findings = unsupportedReviewFindings({ biggerPicture: '', why: '', overlooked: '', selfCheck: '', unknowns: ['', claim], alternatives: [] })
    expect(findings).toEqual([{ field: 'unknowns[1]', rule: 'checks_passed' }])
    expect(JSON.stringify(findings)).not.toContain('Vitest')
  })
})
