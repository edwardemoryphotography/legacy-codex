import { afterEach, expect, it } from 'vitest'
import { emptyHomeSession, preserveHomeSession, restoreHomeSession, type LiveEntry } from './homeSession'

afterEach(() => sessionStorage.clear())

const entry = (text: string): LiveEntry => ({ question: 'Q', text, provider: 'Claude', actionTitle: null, finishWhen: null })

it('keeps the voice conversation when one answer is longer than 8,000 characters', () => {
  const liveEntries = [entry('Earlier answer'), entry('x'.repeat(30_000))]
  preserveHomeSession({ ...emptyHomeSession('a'), liveEntries })
  expect(restoreHomeSession('a').liveEntries).toEqual(liveEntries)
})

it('drops only a malformed voice entry, not the whole conversation', () => {
  const good = entry('Valid answer')
  sessionStorage.setItem('codex-conversation:a', JSON.stringify({ ...emptyHomeSession('a'), liveEntries: [good, { question: 1 }] }))
  expect(restoreHomeSession('a').liveEntries).toEqual([good])
})
