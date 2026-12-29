import { describe, expect, it } from 'vitest'
import { voiceDustWords } from './voiceDust'

describe('voiceDustWords', () => {
  it('never invents words for silence', () => {
    expect(voiceDustWords('  \n ')).toEqual([])
  })
  it('uses only the current transcript, preserving offsets when words append', () => {
    const first = voiceDustWords('Quick direct')
    const next = voiceDustWords('Quick direct question')
    expect(next.map(word => word.text)).toEqual(['Quick', 'direct', 'question'])
    expect(next.slice(0, 2)).toEqual(first)
  })
  it('bounds the decorative caption to the twelve latest words', () => {
    const text = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen'
    const words = voiceDustWords(text)
    expect(words).toHaveLength(12)
    expect(words[0].text).toBe('three')
    expect(words.at(-1)?.text).toBe('fourteen')
  })
})
