import { DEMO_LABEL, isLens, QUESTION_LIMIT, type HomeTool } from './homeRequest'
import type { ConversationTier } from './modelPreference'
export type LiveEntry = { /** Conversation it belongs to; absent means the active one. */ conversationId?: string; question: string; text: string; provider: string; actionTitle: string | null; finishWhen: string | null; saved?: boolean; /** A live answer with no completion boundary is retained honestly as partial. */ partial?: boolean; source?: 'delegated' | 'direct' }
export const LIVE_ENTRY_LIMIT = 40
export type HomeAttachmentMeta = { name: string; size: number; note?: string | null }
export type HomeReply = {
  routedMissionId?: string
  question: string
  text: string
  label: string
  provider: string
  actionTitle?: string | null
  attachments?: HomeAttachmentMeta[]
  selectionRationale?: string | null
  processingDisclosure?: string | null
  /** Stable identity of the conversation this exchange belongs to. Absent means
   *  the active conversation (replies are stamped when a new one starts). */
  conversationId?: string
  /** An interrupted voice answer: shown, never sent as a completed response. */
  partial?: boolean
}

/** Separates concise modal/card headings from expandable model-selection and
 *  file-processing disclosures (including legacy concatenated labels restored
 *  from sessionStorage). */
export function replyDisplayMeta(reply: HomeReply): {
  shortTitle: string
  isAttachment: boolean
  selectionRationale: string | null
  processingDisclosure: string | null
} {
  const hasAttachments = Boolean(reply.attachments && reply.attachments.length > 0)
  const rawLabel = (reply.label || '').trim()
  const looksLikeAttachment = hasAttachments || /^(Photo|Attachment) analysis\b/i.test(rawLabel)
  if (!looksLikeAttachment) {
    return {
      shortTitle: rawLabel || 'Full answer',
      isAttachment: false,
      selectionRationale: reply.selectionRationale ?? null,
      processingDisclosure: reply.processingDisclosure ?? null,
    }
  }
  const allImages = hasAttachments && reply.attachments!.every(item => /\.(jpe?g|png|gif|webp|heic|heif)$/i.test(item.name))
  const shortTitle = /^Photo analysis\b/i.test(rawLabel) || allImages ? 'Photo analysis' : 'Attachment analysis'
  let selectionRationale = reply.selectionRationale ?? null
  let processingDisclosure = reply.processingDisclosure ?? null
  // Gracefully unpack legacy multi-part labels saved in tab storage before this polish.
  if (!selectionRationale && !processingDisclosure && rawLabel.includes(' · ')) {
    const parts = rawLabel.split(' · ').slice(1).map(part => part.trim()).filter(Boolean)
    const filtered = parts.filter(part => !/^temporary files?\b/i.test(part))
    const disclosureIdx = filtered.findIndex(part => /processed once|stores only/i.test(part))
    if (disclosureIdx >= 0) {
      processingDisclosure = filtered.slice(disclosureIdx).join(' · ')
      const before = filtered.slice(0, disclosureIdx).join(' · ')
      if (before) selectionRationale = before
    } else if (filtered.length > 0) {
      selectionRationale = filtered.join(' · ')
    }
  }
  return { shortTitle, isAttachment: true, selectionRationale, processingDisclosure }
}
/** Account-scoped dialogue for this browser tab; never a saved action or lesson. */
export type HomeSession = { accountId: string | null; text: string; tool: HomeTool | null; history: HomeReply[]; reply: HomeReply | null; tier?: ConversationTier; liveEntries?: LiveEntry[]; conversationId?: string }
export function emptyHomeSession(accountId: string | null = null): HomeSession {
  return { accountId, text: '', tool: null, history: [], reply: null, liveEntries: [] }
}

// Only completed turns in this conversation can supply a project binding.
// An explicit route starts a new context boundary, even inside one chat.
function currentTurns(session: HomeSession) {
  return [...session.history, ...(session.reply ? [session.reply] : [])]
    .filter(reply => (reply.conversationId ?? session.conversationId) === session.conversationId)
    .filter(reply => reply.label !== DEMO_LABEL && !reply.partial && reply.question.trim() && reply.text.trim())
}

export function activeRoutedMissionId(session: HomeSession) {
  return currentTurns(session).reverse().find(turn => turn.routedMissionId)?.routedMissionId
}

export function recentConversation(session: HomeSession) {
  const turns = currentTurns(session)
  const missionId = activeRoutedMissionId(session)
  const boundary = missionId ? turns.map(turn => turn.routedMissionId !== missionId).lastIndexOf(true) : -1
  return turns.slice(boundary + 1).slice(-6)
    .flatMap(reply => {
      const attachmentPrefix = reply.attachments && reply.attachments.length > 0
        ? `[Temporary attachment analysis of ${reply.attachments.map(a => a.name).join(', ')}; original file(s) were not stored and are not re-read in follow-up turns]\n`
        : ''
      return [
        { role: 'user' as const, text: reply.question.slice(0, 4000) },
        { role: 'assistant' as const, text: `${attachmentPrefix}${reply.text}`.slice(0, 4000) },
      ]
    })
}

export function restoreHomeSession(accountId: string): HomeSession {
  try {
    const raw = sessionStorage.getItem(`codex-conversation:${accountId}`)
    if (!raw || raw.length > 1_000_000) return emptyHomeSession(accountId)
    const value = JSON.parse(raw)
    const attachmentMeta = (entry: unknown): entry is HomeAttachmentMeta => Boolean(
      entry && typeof entry === 'object' &&
      typeof (entry as { name?: unknown }).name === 'string' && (entry as { name: string }).name.length <= 400 &&
      typeof (entry as { size?: unknown }).size === 'number' && Number.isFinite((entry as { size: number }).size) && (entry as { size: number }).size >= 0 &&
      ((entry as { note?: unknown }).note === undefined || (entry as { note?: unknown }).note === null || (typeof (entry as { note?: unknown }).note === 'string' && (entry as { note: string }).note.length <= 240))
    )
    const reply = (item: unknown): item is HomeReply => Boolean(item && typeof item === 'object' &&
      ['question', 'text', 'label', 'provider'].every(key => typeof (item as Record<string, unknown>)[key] === 'string' && ((item as Record<string, string>)[key].length <= 100_000)) &&
      ((item as HomeReply).routedMissionId === undefined || (typeof (item as HomeReply).routedMissionId === 'string' && Boolean((item as HomeReply).routedMissionId?.trim()))) &&
      ((item as { actionTitle?: unknown }).actionTitle === undefined || (item as { actionTitle?: unknown }).actionTitle === null || (typeof (item as { actionTitle?: unknown }).actionTitle === 'string' && (item as { actionTitle: string }).actionTitle.length <= 240)) &&
      ((item as { selectionRationale?: unknown }).selectionRationale === undefined || (item as { selectionRationale?: unknown }).selectionRationale === null || (typeof (item as { selectionRationale?: unknown }).selectionRationale === 'string' && (item as { selectionRationale: string }).selectionRationale.length <= 1_000)) &&
      ((item as { processingDisclosure?: unknown }).processingDisclosure === undefined || (item as { processingDisclosure?: unknown }).processingDisclosure === null || (typeof (item as { processingDisclosure?: unknown }).processingDisclosure === 'string' && (item as { processingDisclosure: string }).processingDisclosure.length <= 1_000)) &&
      ((item as { attachments?: unknown }).attachments === undefined || (Array.isArray((item as { attachments?: unknown }).attachments) && (item as { attachments: unknown[] }).attachments.length <= 8 && (item as { attachments: unknown[] }).attachments.every(attachmentMeta))))
    if (value.accountId !== accountId || typeof value.text !== 'string' || value.text.length > QUESTION_LIMIT ||
        (!isLens(value.tool) && ![null, 'demo', 'brief', 'triage', 'ask', 'prompt'].includes(value.tool)) || !Array.isArray(value.history) || value.history.length > 6 ||
        !value.history.every(reply) || (value.reply !== null && !reply(value.reply))) return emptyHomeSession(accountId)
    const liveEntry = (item: unknown): item is LiveEntry => {
      if (!item || typeof item !== 'object') return false
      const entry = item as Partial<LiveEntry>
      return typeof entry.question === 'string' && entry.question.length <= 4_000 &&
        typeof entry.text === 'string' && entry.text.length <= 100_000 &&
        typeof entry.provider === 'string' && entry.provider.length <= 120 &&
        (entry.actionTitle === null || (typeof entry.actionTitle === 'string' && entry.actionTitle.length <= 240)) &&
        (entry.finishWhen === null || (typeof entry.finishWhen === 'string' && entry.finishWhen.length <= 300)) &&
        (entry.saved === undefined || typeof entry.saved === 'boolean') &&
        (entry.partial === undefined || typeof entry.partial === 'boolean') &&
        (entry.source === undefined || entry.source === 'delegated' || entry.source === 'direct')
    }
    // Drop only an invalid entry, never the whole retained voice conversation.
    const liveEntries = Array.isArray(value.liveEntries)
      ? (value.liveEntries as unknown[]).filter(liveEntry).slice(-LIVE_ENTRY_LIMIT) : []
    const tier = value.tier === 'deep' || value.tier === 'routine' ? value.tier : undefined
    const conversationId = typeof value.conversationId === 'string' ? value.conversationId : undefined
    return { accountId, text: value.text, tool: value.tool, history: value.history, reply: value.reply, liveEntries, ...(tier ? { tier } : {}), ...(conversationId ? { conversationId } : {}) }
  } catch { return emptyHomeSession(accountId) }
}
export function preserveHomeSession(session: HomeSession) {
  if (!session.accountId) return
  try { sessionStorage.setItem(`codex-conversation:${session.accountId}`, JSON.stringify({ ...session, history: session.history.slice(-6), liveEntries: (session.liveEntries ?? []).slice(-LIVE_ENTRY_LIMIT) })) } catch { /* Keep in-memory continuity when storage is unavailable. */ }
}

function newConversationId() {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID() : `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** Gives the active conversation (and its unstamped exchanges) a stable id. */
function stampActive(session: HomeSession): HomeSession & { conversationId: string } {
  const id = session.conversationId ?? newConversationId()
  const stamp = <T extends { conversationId?: string }>(entry: T): T => entry.conversationId ? entry : { ...entry, conversationId: id }
  return { ...session, conversationId: id, history: session.history.map(stamp), reply: session.reply ? stamp(session.reply) : null,
    liveEntries: (session.liveEntries ?? []).map(stamp) }
}

/**
 * Starts a clean conversation. The previous one moves into History, unchanged
 * and resumable; the draft, tool, tier and voice entries stay. Saved actions,
 * missions and lessons live elsewhere and are untouched.
 */
export function startNewConversation(session: HomeSession): HomeSession {
  const stamped = stampActive(session)
  const archived = stamped.reply ?? voiceOnlyReply(stamped)
  return { ...stamped, history: archived ? [...stamped.history, archived].slice(-6) : stamped.history,
    reply: null, conversationId: newConversationId() }
}

/**
 * A voice-only conversation (direct live exchanges, no Home reply) still needs
 * a History entry, or its retained transcript could never be resumed. The entry
 * is its own latest real exchange, labelled as voice; nothing is invented.
 */
function voiceOnlyReply(session: HomeSession & { conversationId: string }): HomeReply | null {
  if (session.history.some(reply => reply.conversationId === session.conversationId)) return null
  const last = activeLiveEntries(session).at(-1)
  if (!last) return null
  return { question: last.question, text: last.text, label: last.partial ? 'Voice conversation · interrupted' : 'Voice conversation', provider: last.provider,
    actionTitle: last.actionTitle, conversationId: session.conversationId, ...(last.partial ? { partial: true } : {}) }
}

/** Explicitly resumes an earlier conversation from History. */
export function resumeConversation(session: HomeSession, conversationId: string): HomeSession {
  const stamped = stampActive(session)
  if (stamped.conversationId === conversationId) return stamped
  const archived = stamped.reply ?? voiceOnlyReply(stamped)
  const history = archived ? [...stamped.history, archived] : [...stamped.history]
  const lastIndex = history.map(reply => reply.conversationId).lastIndexOf(conversationId)
  if (lastIndex < 0) return session
  const [reply] = history.splice(lastIndex, 1)
  return { ...stamped, history: history.slice(-6), reply, conversationId }
}

export function hasActiveExchanges(session: HomeSession): boolean {
  return [...session.history, ...(session.reply ? [session.reply] : []), ...(session.liveEntries ?? [])]
    .some(entry => (entry.conversationId ?? session.conversationId) === session.conversationId)
}

// A reload within this window of the page last being visible is treated as a
// refresh of the active conversation; anything else is a fresh open.
export const ACTIVE_CONVERSATION_WINDOW_MS = 30 * 60_000
type ConversationMeta = { conversationId?: string; lastActiveAt?: number }

export function preserveConversationMeta(accountId: string | null, conversationId: string | undefined, now = Date.now()) {
  if (!accountId) return
  try { sessionStorage.setItem(`codex-conversation-meta:${accountId}`, JSON.stringify({ conversationId, lastActiveAt: now })) } catch { /* in-memory only */ }
}

function restoreConversationMeta(accountId: string): ConversationMeta {
  try {
    const value = JSON.parse(sessionStorage.getItem(`codex-conversation-meta:${accountId}`) ?? 'null')
    if (!value || typeof value !== 'object') return {}
    return {
      ...(typeof value.conversationId === 'string' && value.conversationId.length <= 100 ? { conversationId: value.conversationId } : {}),
      ...(Number.isFinite(value.lastActiveAt) ? { lastActiveAt: value.lastActiveAt } : {}),
    }
  } catch { return {} }
}

/** True when the page has not been active within the window (or never recorded). */
export function conversationLapsed(accountId: string, now = Date.now()): boolean {
  const { lastActiveAt } = restoreConversationMeta(accountId)
  return lastActiveAt === undefined || now - lastActiveAt < 0 || now - lastActiveAt >= ACTIVE_CONVERSATION_WINDOW_MS
}

export type OpenKind = 'refresh' | 'fresh_open'

/**
 * Decides how a restored tab session opens. Only a reload of a recently
 * active page continues the visible conversation; a fresh open (new
 * navigation, or returning after the window) shows a clean surface with the
 * previous conversation in History. The unsent draft is recovered either way.
 */
export function openRestoredSession(restored: HomeSession, accountId: string, navigation: string | undefined, now = Date.now()): { session: HomeSession; kind: OpenKind } {
  const meta = restoreConversationMeta(accountId)
  const session = { ...restored, ...(meta.conversationId ? { conversationId: meta.conversationId } : {}) }
  if (navigation === 'reload' && !conversationLapsed(accountId, now)) return { session, kind: 'refresh' }
  return { session: hasActiveExchanges(session) ? startNewConversation(session) : session, kind: 'fresh_open' }
}

const inActive = (session: HomeSession) => (entry: { conversationId?: string }) =>
  (entry.conversationId ?? session.conversationId) === session.conversationId

/** Voice entries recovered into a live session: the active conversation's only. */
export function activeLiveEntries(session: HomeSession): LiveEntry[] {
  return (session.liveEntries ?? []).filter(inActive(session))
}

/** Replaces the active conversation's voice entries, keeping every other conversation's. */
export function withActiveLiveEntries(session: HomeSession, entries: LiveEntry[]): HomeSession {
  const others = (session.liveEntries ?? []).filter(entry => !inActive(session)(entry))
  return { ...session, liveEntries: [...others, ...entries.map(entry => ({ ...entry, conversationId: session.conversationId }))].slice(-LIVE_ENTRY_LIMIT) }
}
