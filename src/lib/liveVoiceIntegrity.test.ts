import { expect, it } from 'vitest'
import { continuesVersion, voiceActionTitle, parseVoiceAction } from './liveVoiceAction'

it('keeps the recorded version suffix in the same spoken turn', () => {
  expect(continuesVersion("What the fuck? You're supposed to be GPT Live 1", '.2')).toBe(true)
  expect(continuesVersion('.2', "Hello Can you confirm what model I'm talking to")).toBe(false)
})

it('requires a separate action title for a voice save', () => {
  expect(voiceActionTitle(null)).toBeNull()
  const title = 'Text Beau and Bear https://legacy-codex.vercel.app/ and ask each to try it on one real problem in their business.'
  expect(voiceActionTitle(title)).toBe(title)
  const answer = parseVoiceAction(
    "I'm Claude, made by Anthropic. I can't confirm the exact model version from what I've been given here.",
    "Hello Can you confirm what model I'm talking to",
    'Economy · Claude · claude-sonnet-5-6',
  )
  expect(answer.actionTitle).toBeNull()
  expect(answer.text).toContain('gpt-live-1.2')
  expect(answer.text).toContain('claude-sonnet-5-6')
})
