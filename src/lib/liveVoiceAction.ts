export const LIVE_MODEL = 'gpt-live-1.2'

// A decimal suffix can arrive after the first audio output delta.
export function continuesVersion(input: string, delta: string) {
  return /\d$/.test(input.trimEnd()) && /^\.\d/.test(delta)
}

export function voiceActionTitle(title?: string | null) {
  return title?.trim().slice(0, 240) || null
}

export interface ParsedVoiceAnswer {
  text: string
  actionTitle: string | null
}

/**
 * The live-voice directive asks the model to end with one machine-readable
 * action line. If it does not, do not invent a commitment from prose: the
 * caller shows the answer without a save control.
 */
export function parseVoiceAction(raw: string, question = '', provider = ''): ParsedVoiceAnswer {
  // A delegated model can identify itself without knowing the voice transport.
  // Keep this narrow so mixed questions still get their substantive answer.
  const identity = question.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
  if (/^(?:(?:hello|hey|hi) )?(?:(?:can you confirm|tell me) )?(?:what|which) (?:voice )?model (?:im talking to|am i talking to|are you|is this)$/.test(identity)) {
    return {
      text: `Voice requests OpenAI ${LIVE_MODEL}. This turn was delegated to ${provider || 'the Codex backend'} for reasoning.`,
      actionTitle: null,
    }
  }
  const lines = raw.replace(/\r\n/g, '\n').split('\n')
  let actionTitle: string | null = null
  const kept: string[] = []
  for (const line of lines) {
    const match = line.match(/^\s*NEXT ACTION:\s*(.*?)\s*$/i)
    if (!match) { kept.push(line); continue }
    const value = match[1].trim()
    if (!actionTitle && value && !/^none$/i.test(value)) actionTitle = value.slice(0, 240)
  }
  return { text: kept.join('\n').replace(/\n{3,}/g, '\n\n').trim(), actionTitle }
}

/**
 * Extracts an explicit observable finish condition only when the model wrote
 * one (e.g. "Finish when: ..." or "Done when: ..."). Never invents one.
 */
export function extractFinishCondition(text: string): string | null {
  if (!text) return null
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  for (const rawLine of lines) {
    const cleaned = rawLine.replace(/\*\*|__/g, '').replace(/^\s*[-*•]\s+/, '').trim()
    const match = cleaned.match(/^(?:finish\s+when|done\s+when|finish\s+condition|observable\s+finish)\s*:\s*(.+)$/i)
    if (match) {
      const value = match[1].trim()
      if (value && !/^none$/i.test(value)) return value.slice(0, 260)
    }
  }
  return null
}
