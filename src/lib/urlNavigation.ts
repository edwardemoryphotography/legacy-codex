import type { TabId } from '@/types'

export const VALID_TAB_IDS: readonly TabId[] = [
  'home',
  'mission',
  'overview',
  'protocols',
  'sprint-linker',
  'resumption-log',
  'biometrics',
  'constraint-validator',
  'codex',
  'controls',
  'brief',
  'origin',
  'territory',
] as const

const VALID_TAB_SET: ReadonlySet<string> = new Set(VALID_TAB_IDS)

export interface ParsedLocationNavigation {
  tab: TabId
  codexEntryId?: string
}

export function isValidTabId(value: unknown): value is TabId {
  return typeof value === 'string' && VALID_TAB_SET.has(value)
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export function parseTabFromLocation(search: string, hash: string): ParsedLocationNavigation {
  const params = new URLSearchParams(search)
  if (params.has('relay')) {
    return { tab: 'mission' }
  }

  const trimmedHash = hash.replace(/^#/, '').trim()
  if (trimmedHash.startsWith('codex=')) {
    const entryId = safeDecode(trimmedHash.slice('codex='.length)).trim()
    return entryId ? { tab: 'codex', codexEntryId: entryId } : { tab: 'codex' }
  }

  if (trimmedHash.startsWith('tab=')) {
    const candidate = safeDecode(trimmedHash.slice('tab='.length)).trim()
    if (isValidTabId(candidate)) {
      return { tab: candidate }
    }
  }

  return { tab: 'home' }
}

export function syncTabHash(tab: TabId, codexEntryId?: string): void {
  if (typeof window === 'undefined') return

  const url = new URL(window.location.href)
  const existingHash = window.location.hash.replace(/^#/, '')

  if (tab === 'codex') {
    const trimmedEntry = codexEntryId?.trim()
    if (trimmedEntry) {
      url.hash = `codex=${encodeURIComponent(trimmedEntry)}`
    } else if (existingHash.startsWith('codex=') && existingHash.slice('codex='.length).trim()) {
      // Preserve an existing #codex=<entryId> deep link when switching to Codex without an explicit entry override.
      return
    } else {
      url.hash = 'tab=codex'
    }
  } else if (tab === 'home') {
    url.hash = ''
  } else {
    url.hash = `tab=${tab}`
  }

  const nextUrl = `${url.pathname}${url.search}${url.hash}`
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`
  if (nextUrl !== currentUrl) {
    window.history.replaceState(null, '', nextUrl)
  }
}
