import { afterEach, describe, expect, it } from 'vitest'
import {
  ACTIVE_CONVERSATION_WINDOW_MS, activeLiveEntries, withActiveLiveEntries, conversationLapsed, emptyHomeSession, openRestoredSession, preserveConversationMeta,
  preserveHomeSession, recentConversation, restoreHomeSession, resumeConversation, startNewConversation, type HomeReply, type HomeSession,
} from './homeSession'

// Session-state transitions only; real iPhone Safari behaviour still needs
// the owner's device check.
const first: HomeReply = { question: 'Where is the print list?', text: 'In Mission, saved yesterday.', label: 'Ask Codex', provider: 'p', actionTitle: 'Open the saved print list' }
const second: HomeReply = { question: 'And the frames?', text: 'Not recorded yet.', label: 'Ask Codex', provider: 'p' }
const NOW = Date.parse('2026-11-30T12:00:00Z')
const base: HomeSession = { ...emptyHomeSession('a'), text: 'unsent draft', tool: 'ask', tier: 'deep', history: [first], reply: second,
  liveEntries: [{ question: 'q', text: 't', provider: 'p', actionTitle: null, finishWhen: null }] }
const asked = (session: HomeSession) => recentConversation(session).filter(turn => turn.role === 'user').map(turn => turn.text)
afterEach(() => sessionStorage.clear())

describe('new conversation', () => {
  it('starts clean without injecting the previous conversation, keeping draft, tool, tier and voice entries', () => {
    const next = startNewConversation(base)
    expect(next.reply).toBeNull()
    expect(asked(next)).toEqual([])
    expect(next).toMatchObject({ text: 'unsent draft', tool: 'ask', tier: 'deep' })
    // Voice entries stay in the tab but are not recovered into the new conversation's voice session.
    expect(next.liveEntries?.map(({ conversationId: id, ...entry }) => ({ ...entry, kept: Boolean(id) }))).toEqual(base.liveEntries!.map(entry => ({ ...entry, kept: true })))
    expect(activeLiveEntries(next)).toEqual([])
    // The earlier exchanges stay readable, unchanged except for their identity.
    expect(next.history).toEqual([first, second].map(reply => ({ ...reply, conversationId: expect.any(String) })))
  })
  it('sends only exchanges made after the new start', () => {
    const next = startNewConversation(base)
    const followUp = { ...next, reply: { ...second, question: 'A new topic' } }
    expect(asked(followUp)).toEqual(['A new topic'])
  })
})

describe('resume from History', () => {
  it('brings back exactly the chosen conversation as context', () => {
    const earlier = startNewConversation(base)
    const current = { ...earlier, reply: { ...second, question: 'A new topic' } }
    const resumed = resumeConversation(current, earlier.history[0].conversationId!)
    expect(resumed.reply?.question).toBe('And the frames?')
    expect(asked(resumed)).toEqual(['Where is the print list?', 'And the frames?'])
    // The conversation it left is preserved and resumable in turn.
    expect(resumed.history.some(reply => reply.question === 'A new topic' && reply.conversationId)).toBe(true)
  })
  it('recovers only the resumed conversation\'s voice entries', () => {
    const earlier = startNewConversation(base)
    const later = withActiveLiveEntries(earlier, [{ question: 'new voice', text: 't', provider: 'p', actionTitle: null, finishWhen: null }])
    expect(activeLiveEntries(later).map(entry => entry.question)).toEqual(['new voice'])
    const resumed = resumeConversation({ ...later, reply: { ...second, question: 'A new topic' } }, earlier.history[0].conversationId!)
    expect(activeLiveEntries(resumed).map(entry => entry.question)).toEqual(['q'])
    expect(resumed.liveEntries).toHaveLength(2)
  })
  it('keeps a voice-only conversation resumable from History', () => {
    const voiceOnly: HomeSession = { ...emptyHomeSession('a'), liveEntries: [{ question: 'spoken q', text: 'spoken a', provider: 'p', actionTitle: null, finishWhen: null, source: 'direct' }] }
    const next = startNewConversation(voiceOnly)
    expect(next.history).toEqual([expect.objectContaining({ question: 'spoken q', text: 'spoken a', label: 'Voice conversation' })])
    expect(activeLiveEntries(next)).toEqual([])
    const resumed = resumeConversation(next, next.history[0].conversationId!)
    expect(activeLiveEntries(resumed).map(entry => entry.question)).toEqual(['spoken q'])
  })
  it('keeps a voice-only conversation resumable after switching to another one', () => {
    const earlier = startNewConversation(base)
    const voiceOnly = withActiveLiveEntries(earlier, [{ question: 'spoken q', text: 'spoken a', provider: 'p', actionTitle: null, finishWhen: null, source: 'direct' }])
    const switched = resumeConversation(voiceOnly, earlier.history[0].conversationId!)
    const voiceEntry = switched.history.find(reply => reply.label === 'Voice conversation')
    expect(voiceEntry).toMatchObject({ question: 'spoken q', conversationId: voiceOnly.conversationId })
    expect(activeLiveEntries(resumeConversation(switched, voiceEntry!.conversationId!)).map(entry => entry.question)).toEqual(['spoken q'])
  })
  it('keeps an interrupted voice answer partial and out of the reasoning context after resuming', () => {
    const voiceOnly: HomeSession = { ...emptyHomeSession('a'), liveEntries: [{ question: 'spoken q', text: 'cut off mid', provider: 'p', actionTitle: null, finishWhen: null, source: 'direct', partial: true }] }
    const next = startNewConversation(voiceOnly)
    expect(next.history[0]).toMatchObject({ partial: true, label: 'Voice conversation · interrupted' })
    const resumed = resumeConversation(next, next.history[0].conversationId!)
    expect(resumed.reply?.partial).toBe(true)
    expect(recentConversation(resumed)).toEqual([])
    preserveHomeSession(resumed)
    expect(restoreHomeSession('a').reply?.partial).toBe(true)
  })
  it('ignores an unknown conversation rather than guessing', () => {
    expect(resumeConversation(base, 'missing')).toBe(base)
  })
})

describe('opening a restored tab', () => {
  const stored = () => { preserveHomeSession(base); return restoreHomeSession('a') }
  it('fresh open: shows a clean surface, keeps the draft, and keeps the conversation in History', () => {
    const { session, kind } = openRestoredSession(stored(), 'a', 'navigate', NOW)
    expect(kind).toBe('fresh_open')
    expect(session.reply).toBeNull()
    expect(session.text).toBe('unsent draft')
    expect(session.history.map(reply => reply.question)).toEqual(['Where is the print list?', 'And the frames?'])
    expect(asked(session)).toEqual([])
  })
  it('refresh of an active conversation continues it', () => {
    preserveConversationMeta('a', undefined, NOW - 60_000)
    const { session, kind } = openRestoredSession(stored(), 'a', 'reload', NOW)
    expect(kind).toBe('refresh')
    expect(session.reply).toEqual(second)
    expect(asked(session)).toEqual(['Where is the print list?', 'And the frames?'])
  })
  it('a reload after the window lapsed (an evicted phone tab) is a fresh open', () => {
    preserveConversationMeta('a', undefined, NOW - ACTIVE_CONVERSATION_WINDOW_MS - 1)
    expect(conversationLapsed('a', NOW)).toBe(true)
    expect(openRestoredSession(stored(), 'a', 'reload', NOW).kind).toBe('fresh_open')
  })
  it('keeps conversation identity across a refresh, so History stays separable', () => {
    const next = startNewConversation(base)
    preserveHomeSession({ ...next, reply: { ...second, question: 'A new topic' } })
    preserveConversationMeta('a', next.conversationId, NOW - 60_000)
    const { session } = openRestoredSession(restoreHomeSession('a'), 'a', 'reload', NOW)
    expect(asked(session)).toEqual(['A new topic'])
  })
  it('recovers an unsent draft even with no conversation to restore', () => {
    preserveHomeSession({ ...emptyHomeSession('a'), text: 'half a question' })
    expect(openRestoredSession(restoreHomeSession('a'), 'a', 'navigate', NOW).session.text).toBe('half a question')
  })
  it('leaves an unfinished action reference in the reply untouched', () => {
    const { session } = openRestoredSession(stored(), 'a', 'navigate', NOW)
    expect(session.history.find(reply => reply.question === first.question)?.actionTitle).toBe('Open the saved print list')
  })
})
