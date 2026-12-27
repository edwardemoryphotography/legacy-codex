import { describe, it, expect, beforeEach } from 'vitest'
import {
  PREFS_KEY,
  DEFAULT_PREFS,
  normalizeUxPrefs,
  applyUxPrefs,
  readStoredUxPrefs,
} from './uxPrefs'

describe('uxPrefs', () => {
  beforeEach(() => {
    localStorage.clear()
    const root = document.documentElement
    root.removeAttribute('data-density')
    root.removeAttribute('data-high-contrast')
    root.removeAttribute('data-reduced-motion')
    root.removeAttribute('data-glass-opaque')
    root.style.removeProperty('--nd-font-scale')
    root.style.removeProperty('--nd-motion')
  })

  it('normalizes missing, partial, and out-of-range preference payloads safely', () => {
    expect(normalizeUxPrefs(null)).toEqual(DEFAULT_PREFS)
    expect(normalizeUxPrefs('bad')).toEqual(DEFAULT_PREFS)
    expect(normalizeUxPrefs({ density: 'invalid', fontScale: NaN, highContrast: 'yes' })).toEqual(DEFAULT_PREFS)
    expect(normalizeUxPrefs({ density: 'compact', fontScale: 99, highContrast: true, reducedMotion: true, opaqueGlass: true })).toEqual({
      density: 'compact',
      fontScale: 1.5,
      highContrast: true,
      reducedMotion: true,
      opaqueGlass: true,
    })
    expect(normalizeUxPrefs({ fontScale: 0.1 })).toEqual({
      ...DEFAULT_PREFS,
      fontScale: 0.85,
    })
  })

  it('applies all 6 DOM attributes & CSS variables and cleans up --nd-motion when disabled', () => {
    applyUxPrefs({
      density: 'compact',
      fontScale: 1.2,
      highContrast: true,
      reducedMotion: true,
      opaqueGlass: true,
    })

    const root = document.documentElement
    expect(root.style.getPropertyValue('--nd-font-scale')).toBe('1.2')
    expect(root.getAttribute('data-density')).toBe('compact')
    expect(root.getAttribute('data-high-contrast')).toBe('true')
    expect(root.getAttribute('data-reduced-motion')).toBe('true')
    expect(root.getAttribute('data-glass-opaque')).toBe('true')
    expect(root.style.getPropertyValue('--nd-motion')).toBe('none')

    applyUxPrefs(DEFAULT_PREFS)
    expect(root.style.getPropertyValue('--nd-font-scale')).toBe('1')
    expect(root.getAttribute('data-density')).toBe('comfortable')
    expect(root.getAttribute('data-high-contrast')).toBe('false')
    expect(root.getAttribute('data-reduced-motion')).toBe('false')
    expect(root.getAttribute('data-glass-opaque')).toBe('false')
    expect(root.style.getPropertyValue('--nd-motion')).toBe('')
  })

  it('reads stored preferences from localStorage and falls back cleanly on corrupt JSON', () => {
    expect(readStoredUxPrefs()).toEqual(DEFAULT_PREFS)

    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({ density: 'compact', fontScale: 1.15, opaqueGlass: true }),
    )
    expect(readStoredUxPrefs()).toEqual({
      density: 'compact',
      fontScale: 1.15,
      highContrast: false,
      reducedMotion: false,
      opaqueGlass: true,
    })

    localStorage.setItem(PREFS_KEY, '{not-json')
    expect(readStoredUxPrefs()).toEqual(DEFAULT_PREFS)
  })

  it('returns DEFAULT_PREFS without throwing when window.localStorage getter throws SecurityError', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage')
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Blocked', 'SecurityError')
      },
    })

    try {
      expect(readStoredUxPrefs()).toEqual(DEFAULT_PREFS)
      expect(readStoredUxPrefs(null)).toEqual(DEFAULT_PREFS)
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, 'localStorage', originalDescriptor)
      }
    }
  })

  it('ignores inherited prototype properties during normalization', () => {
    const inherited = Object.create({
      density: 'compact',
      fontScale: 1.4,
      highContrast: true,
      reducedMotion: true,
      opaqueGlass: true,
    })
    expect(normalizeUxPrefs(inherited)).toEqual(DEFAULT_PREFS)
  })

  it('treats explicit null target in applyUxPrefs as a no-op without mutating documentElement', () => {
    const root = document.documentElement
    applyUxPrefs(
      {
        density: 'compact',
        fontScale: 1.3,
        highContrast: true,
        reducedMotion: true,
        opaqueGlass: true,
      },
      null,
    )

    expect(root.getAttribute('data-density')).toBeNull()
    expect(root.getAttribute('data-high-contrast')).toBeNull()
    expect(root.getAttribute('data-reduced-motion')).toBeNull()
    expect(root.getAttribute('data-glass-opaque')).toBeNull()
    expect(root.style.getPropertyValue('--nd-font-scale')).toBe('')
    expect(root.style.getPropertyValue('--nd-motion')).toBe('')
  })
})
