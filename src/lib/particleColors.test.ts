import { expect, it } from 'vitest'
import { PALETTES, type Appearance } from './appearance'
import { particleColors } from './particleColors'

const brightness = ([r, g, b]: number[]) => r * .2126 + g * .7152 + b * .0722

for (const palette of Object.keys(PALETTES) as Appearance['palette'][]) {
  it(`keeps ${palette} dimensional and darkens both surfaces in light mode`, () => {
    const dark = particleColors({ palette, mode: 'dark' })
    const light = particleColors({ palette, mode: 'light' })
    for (const colors of [dark, light]) {
      expect(brightness(colors.deepColor)).toBeLessThan(brightness(colors.midColor))
      expect(brightness(colors.midColor)).toBeLessThan(brightness(colors.crestColor))
      for (const rgb of Object.values(colors)) {
        expect(rgb.every(component => component >= 0 && component <= 1)).toBe(true)
        expect(rgb.map(c => Math.round(c * 255))).not.toEqual([255, 176, 92])
      }
    }
    expect(brightness(light.midColor)).toBeLessThan(brightness(dark.midColor))
    expect(brightness(light.colorHigh)).toBeLessThan(brightness(dark.colorHigh))
  })
}
