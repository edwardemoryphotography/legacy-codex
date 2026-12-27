import type { UIPrefs } from '@/types'

export const PREFS_KEY = 'nd_ux_prefs_v1' as const

export const DEFAULT_PREFS: UIPrefs = {
  density: 'comfortable',
  fontScale: 1.0,
  highContrast: false,
  reducedMotion: false,
  opaqueGlass: false,
}

const MIN_FONT_SCALE = 0.85
const MAX_FONT_SCALE = 1.5

export function normalizeUxPrefs(raw: unknown): UIPrefs {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PREFS }
  }

  const candidate = raw as Record<string, unknown>
  const density: UIPrefs['density'] =
    Object.hasOwn(candidate, 'density') && candidate.density === 'compact'
      ? 'compact'
      : 'comfortable'
  const rawScale = Object.hasOwn(candidate, 'fontScale') ? candidate.fontScale : undefined
  const fontScale =
    typeof rawScale === 'number' && Number.isFinite(rawScale)
      ? Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, rawScale))
      : DEFAULT_PREFS.fontScale

  return {
    density,
    fontScale,
    highContrast: Object.hasOwn(candidate, 'highContrast') && candidate.highContrast === true,
    reducedMotion: Object.hasOwn(candidate, 'reducedMotion') && candidate.reducedMotion === true,
    opaqueGlass: Object.hasOwn(candidate, 'opaqueGlass') && candidate.opaqueGlass === true,
  }
}

export function applyUxPrefs(prefs: UIPrefs, target?: HTMLElement | null): void {
  if (target === null) return
  const root = target ?? (typeof document !== 'undefined' ? document.documentElement : null)
  if (!root) return

  const safe = normalizeUxPrefs(prefs)
  root.style.setProperty('--nd-font-scale', String(safe.fontScale))
  root.setAttribute('data-density', safe.density)
  root.setAttribute('data-high-contrast', safe.highContrast ? 'true' : 'false')
  root.setAttribute('data-reduced-motion', safe.reducedMotion ? 'true' : 'false')
  root.setAttribute('data-glass-opaque', safe.opaqueGlass ? 'true' : 'false')

  if (safe.reducedMotion) {
    root.style.setProperty('--nd-motion', 'none')
  } else {
    root.style.removeProperty('--nd-motion')
  }
}

export function readStoredUxPrefs(storage?: Pick<Storage, 'getItem'> | null): UIPrefs {
  if (storage === null) return { ...DEFAULT_PREFS }

  try {
    const store =
      storage === undefined
        ? typeof window !== 'undefined'
          ? window.localStorage
          : null
        : storage
    if (!store) return { ...DEFAULT_PREFS }

    const raw = store.getItem(PREFS_KEY)
    if (!raw) return { ...DEFAULT_PREFS }
    return normalizeUxPrefs(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_PREFS }
  }
}
