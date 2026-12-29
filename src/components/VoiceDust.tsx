'use client'

import { type CSSProperties } from 'react'
import { voiceDustWords } from '@/lib/voiceDust'
import styles from './VoiceDust.module.css'

/**
 * Visual consumer only: the existing voice session owns the mic, meter,
 * transcript and controls. CSS reads its normalized --codex-voice-level.
 */
export default function VoiceDust({
  variant,
  theme,
  accentColor,
  transcript,
  listening,
}: {
  variant: 'dots'
  theme: 'dark'
  accentColor: string
  transcript: string
  listening: boolean
}) {
  const words = voiceDustWords(transcript)
  return (
    <div
      className={styles.root}
      data-voice-dust=""
      data-variant={variant}
      data-theme={theme}
      data-listening={listening ? 'true' : 'false'}
      style={{ '--voice-dust-accent': accentColor } as CSSProperties}
      role="group"
      aria-label="Live input visualizer"
    >
      <p className={styles.words} aria-live="off">
        {words.map((word, index) => (
          <span key={word.offset} className={styles.word}>
            <span aria-hidden="true" className={styles.lift} />
            {word.text}{index < words.length - 1 ? ' ' : ''}
          </span>
        ))}
      </p>
      <div className={styles.crest} aria-hidden="true">
        {Array.from({ length: 27 }, (_, index) => {
          const taper = Math.sin((index / 26) * Math.PI)
          return (
            <span
              key={index}
              className={styles.column}
              style={{ '--rise': Math.round(4 + taper * 21) } as CSSProperties}
            >
              <i /><i /><i />
            </span>
          )
        })}
      </div>
    </div>
  )
}
