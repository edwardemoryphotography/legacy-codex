/** Presentation-only tail of the existing caption. Never edits or persists speech. */
export function voiceDustWords(transcript: string): { offset: number; text: string }[] {
  return Array.from(transcript.matchAll(/\S+/gu), match => ({
    offset: match.index ?? 0,
    text: match[0],
  })).slice(-12)
}
