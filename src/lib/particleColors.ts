import { normalizeAppearance, PALETTES, type Appearance } from './appearance'

type RGB = [number, number, number]

function rgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

function mix(a: RGB, b: RGB, amount: number): RGB {
  return a.map((channel, i) => channel + (b[i] - channel) * amount) as RGB
}

// Work in the same 0–1 channels that the shaders and Canvas2D renderer use.
// A dark ridge on paper should stand out like a luminous ridge against ink.
export function particleColors({ palette, mode }: Pick<Appearance, 'palette' | 'mode'>) {
  const swatch = PALETTES[palette]
  const primary = rgb(swatch.primary)
  const secondary = rgb(swatch.secondary)
  const ink = rgb(swatch.lightAccent)
  const light = mode === 'light'
  // Keep Aurora's violet body distinct from the adjacent blue Ocean
  // swatch. Its turquoise second stop comes through at the crests.
  const violet = palette === 'aurora'
  const body = violet ? mix(primary, secondary, .18) : mix(primary, secondary, .68)
  const white: RGB = [1, 1, 1]
  const shadow: RGB = [0, 0, 0]
  return {
    deepColor: mix(primary, shadow, light ? .54 : .23),
    midColor: light ? mix(body, ink, .36) : body,
    crestColor: mix(secondary, white, light ? .26 : .68),
    haloColor: light ? mix(primary, ink, .4) : primary,
    colorLow: light ? mix(ink, primary, .52) : mix(primary, secondary, .24),
    colorHigh: light ? mix(ink, primary, .3) : mix(violet ? body : secondary, white, .23),
  }
}

export function currentParticleColors() {
  const root = typeof document === 'undefined' ? undefined : document.documentElement.dataset
  return particleColors(normalizeAppearance({ palette: root?.palette, mode: root?.theme }))
}
