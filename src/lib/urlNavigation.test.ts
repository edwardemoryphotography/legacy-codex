import { describe, it, expect, beforeEach } from 'vitest'
import {
  VALID_TAB_IDS,
  isValidTabId,
  parseTabFromLocation,
  syncTabHash,
} from './urlNavigation'

describe('urlNavigation', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('validates all 13 canonical TabIds and rejects unknown strings', () => {
    expect(VALID_TAB_IDS).toHaveLength(13)
    for (const id of VALID_TAB_IDS) {
      expect(isValidTabId(id)).toBe(true)
    }
    expect(isValidTabId('unknown')).toBe(false)
    expect(isValidTabId(null)).toBe(false)
  })

  it('prioritizes ?relay= to mission over hash fragments', () => {
    expect(parseTabFromLocation('?relay=abc123', '#tab=territory')).toEqual({ tab: 'mission' })
    expect(parseTabFromLocation('?relay=1', '#codex=root.north-star')).toEqual({ tab: 'mission' })
  })

  it('parses #codex=<entryId>, #tab=<validTab>, and falls back to home', () => {
    expect(parseTabFromLocation('', '#codex=root.north-star')).toEqual({
      tab: 'codex',
      codexEntryId: 'root.north-star',
    })
    expect(parseTabFromLocation('', '#codex=root%2Fnorth-star')).toEqual({
      tab: 'codex',
      codexEntryId: 'root/north-star',
    })
    expect(parseTabFromLocation('', '#tab=territory')).toEqual({ tab: 'territory' })
    expect(parseTabFromLocation('', '#tab=controls')).toEqual({ tab: 'controls' })
    expect(parseTabFromLocation('', '#tab=nonexistent')).toEqual({ tab: 'home' })
    expect(parseTabFromLocation('', '')).toEqual({ tab: 'home' })
  })

  it('syncs tab hashes via history.replaceState without clobbering #codex= deep links', () => {
    syncTabHash('territory')
    expect(window.location.hash).toBe('#tab=territory')

    syncTabHash('codex', 'root.north-star')
    expect(window.location.hash).toBe('#codex=root.north-star')

    // Calling syncTabHash('codex') with no explicit entry preserves existing #codex=<id>
    syncTabHash('codex')
    expect(window.location.hash).toBe('#codex=root.north-star')

    // Navigating back to home clears the hash cleanly
    syncTabHash('home')
    expect(window.location.hash).toBe('')

    // Switching to codex from non-codex sets #tab=codex
    syncTabHash('codex')
    expect(window.location.hash).toBe('#tab=codex')
  })
})
