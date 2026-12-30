import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Badges (`Badge`, `Tag` in ui.tsx) print a tone on its own soft tint. Light
// theme only: the dark tones are a separate block and are not asserted here.
const css = (name: string) => readFileSync(`${process.cwd()}/src/app/${name}`, 'utf8')
const lightBlock = (name: string) => css(name).match(/:root\[data-theme="light"\] \{([^}]*)\}/)![1]

const token = (block: string, name: string) => block.match(new RegExp(`--${name}:\\s*([^;]+);`))![1].trim()
const hex = (value: string) => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16))
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('light theme badge text', () => {
  const tones = lightBlock('globals.css')
  // control-panel.css loads later and owns the light surfaces.
  const ground = hex(token(lightBlock('control-panel.css'), 'surface-strong'))

  it.each(['teal', 'amber', 'error', 'success'])('%s stays readable (4.5:1) on its own tint', tone => {
    const [r, g, b, alpha] = token(tones, `${tone}-soft`).match(/[\d.]+/g)!.map(Number)
    const tint = [r, g, b].map((v, i) => v * alpha + ground[i] * (1 - alpha))
    expect(contrast(hex(token(tones, tone)), tint)).toBeGreaterThanOrEqual(4.5)
  })

  it('gives light badges a solid base over the page background', () => {
    expect(token(tones, 'badge-base')).toBe('var(--surface)')
  })
})
