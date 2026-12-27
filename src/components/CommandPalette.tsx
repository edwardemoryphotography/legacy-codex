'use client'

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import type { TabId } from '@/types'
import { acquireOverlayLock } from '@/lib/overlayLock'
import styles from './CommandPalette.module.css'

export interface CommandPaletteItem {
  id: string
  label: string
  detail: string
  group: 'Primary' | 'Doctrine & Reference' | 'Library & Tools' | 'Actions'
  keywords: string[]
  /** True when executing this item immediately opens another modal/drawer. */
  handsOffFocus?: boolean
  /** Shown but not runnable; `detail` says why. */
  disabled?: boolean
  run: () => void
}

export default function CommandPalette({
  open,
  activeTab,
  onClose,
  onSelectTab,
  onOpenCodexEntry,
  onOpenCapture,
  onOpenLibrary,
  onNewConversation,
  conversationLock = null,
  returnFocusRef,
}: {
  open: boolean
  activeTab: TabId
  onClose: () => void
  onSelectTab: (id: TabId) => void
  onOpenCodexEntry: (entryId: string) => void
  onOpenCapture: () => void
  onOpenLibrary: () => void
  onNewConversation: () => void
  conversationLock?: 'voice' | 'busy' | null
  returnFocusRef?: { current: HTMLElement | null }
}) {
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const onCloseRef = useRef(onClose)
  const suppressReturnFocusRef = useRef(false)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  const items = useMemo<CommandPaletteItem[]>(() => [
    {
      id: 'nav-now',
      label: 'Now',
      detail: 'Strategic Delta, active move, and Codex composer',
      group: 'Primary',
      keywords: ['home', 'now', 'strategic delta', 'focus', 'next move'],
      run: () => onSelectTab('home'),
    },
    {
      id: 'nav-missions',
      label: 'Missions',
      detail: 'Active commitments, saved actions, lessons, and external handoff',
      group: 'Primary',
      keywords: ['mission', 'missions', 'actions', 'lessons', 'project review', 'handoff'],
      run: () => onSelectTab('mission'),
    },
    {
      id: 'nav-territory',
      label: 'Territory',
      detail: 'Saved entities, relationships, and candidate boomerangs',
      group: 'Primary',
      keywords: ['territory', 'map', 'graph', 'connections', 'boomerang'],
      run: () => onSelectTab('territory'),
    },
    {
      id: 'action-capture',
      label: '+ Capture',
      detail: 'Save a verbatim note or markdown entry to your inbox',
      group: 'Primary',
      keywords: ['capture', 'inbox', 'note', 'quick capture', 'markdown'],
      handsOffFocus: true,
      run: () => onOpenCapture(),
    },
    {
      id: 'doctrine-goose',
      label: 'North Star — Goose Cookbook',
      detail: 'Foundational reasoning doctrine and primary-source links',
      group: 'Doctrine & Reference',
      keywords: ['goose', 'cookbook', 'doctrine', 'north star', 'masterchef', 'boomerang'],
      run: () => onOpenCodexEntry('root.north-star'),
    },
    {
      id: 'doctrine-casebook',
      label: 'Boomerang Casebook',
      detail: '34 source-backed historical catches and Gate 4 evidence standard',
      group: 'Doctrine & Reference',
      keywords: ['boomerang', 'casebook', 'history', 'transfer', 'gate 4'],
      run: () => onOpenCodexEntry('root.boomerang-casebook'),
    },
    {
      id: 'lib-codex',
      label: 'Codex',
      detail: 'Foundational doctrine, personal reference, and confirmed lessons',
      group: 'Doctrine & Reference',
      keywords: ['codex', 'library', 'reference', 'doctrine', 'lessons'],
      run: () => onSelectTab('codex'),
    },
    {
      id: 'lib-origin',
      label: 'Origin Atlas',
      detail: 'System architecture and human-intent loop map',
      group: 'Doctrine & Reference',
      keywords: ['origin', 'atlas', 'architecture', 'map'],
      run: () => onSelectTab('origin'),
    },
    {
      id: 'lib-brief',
      label: 'Brief',
      detail: 'Daily brief and mission triage view',
      group: 'Doctrine & Reference',
      keywords: ['brief', 'daily', 'triage'],
      run: () => onSelectTab('brief'),
    },
    {
      id: 'lib-resumption-log',
      label: 'Resumption Log',
      detail: 'Stateless continuation checkpoints and handoff notes',
      group: 'Library & Tools',
      keywords: ['resumption', 'log', 'resume', 'checkpoint', 'history'],
      run: () => onSelectTab('resumption-log'),
    },
    {
      id: 'lib-sprint-linker',
      label: 'Sprint Linker',
      detail: 'Link active sprint checkpoints and external references',
      group: 'Library & Tools',
      keywords: ['sprint', 'linker', 'checkpoint'],
      run: () => onSelectTab('sprint-linker'),
    },
    {
      id: 'lib-overview',
      label: 'Overview',
      detail: 'System principles and operational summary',
      group: 'Library & Tools',
      keywords: ['overview', 'principles', 'summary'],
      run: () => onSelectTab('overview'),
    },
    {
      id: 'lib-protocols',
      label: 'Protocols',
      detail: 'Execution protocols and recovery checklists',
      group: 'Library & Tools',
      keywords: ['protocols', 'checklist', 'debug', 'recovery'],
      run: () => onSelectTab('protocols'),
    },
    {
      id: 'lib-controls',
      label: 'Controls',
      detail: 'Account sign-in, sync status, capture inbox, and accessibility',
      group: 'Library & Tools',
      keywords: ['controls', 'settings', 'account', 'sign in', 'sync', 'accessibility', 'contrast'],
      run: () => onSelectTab('controls'),
    },
    {
      id: 'lib-biometrics',
      label: 'Biometrics',
      detail: 'Readiness, sleep debt, and capacity calibration',
      group: 'Library & Tools',
      keywords: ['biometrics', 'readiness', 'sleep', 'capacity', 'recovery'],
      run: () => onSelectTab('biometrics'),
    },
    {
      id: 'lib-constraint-validator',
      label: 'Constraint Validator',
      detail: 'Validate drafts and artifacts against canonical constraints',
      group: 'Library & Tools',
      keywords: ['constraint', 'validator', 'artifact', 'analyze'],
      run: () => onSelectTab('constraint-validator'),
    },
    {
      id: 'act-new-conversation',
      label: 'Start new conversation',
      detail: conversationLock === 'voice' ? 'End live voice first'
        : conversationLock === 'busy' ? 'Wait for the current answer to finish'
          : 'Move the current thread to History and start fresh on Now',
      disabled: conversationLock !== null,
      group: 'Actions',
      keywords: ['new', 'conversation', 'chat', 'reset', 'ask'],
      run: () => onNewConversation(),
    },
    {
      id: 'act-library',
      label: 'Open Library & Tools menu',
      detail: 'Browse secondary tools and appearance controls',
      group: 'Actions',
      keywords: ['menu', 'library', 'tools', 'theme', 'appearance', 'light', 'dark'],
      handsOffFocus: true,
      run: () => onOpenLibrary(),
    },
  ], [onSelectTab, onOpenCodexEntry, onOpenCapture, onOpenLibrary, onNewConversation, conversationLock])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter(item =>
      item.label.toLowerCase().includes(q)
      || item.detail.toLowerCase().includes(q)
      || item.group.toLowerCase().includes(q)
      || item.keywords.some(kw => kw.includes(q))
    )
  }, [items, query])

  const activeIndex = filtered.length === 0 ? -1 : Math.min(selectedIndex, filtered.length - 1)
  const activeOptionId = activeIndex >= 0 && filtered[activeIndex] ? `codex-palette-opt-${filtered[activeIndex].id}` : undefined

  useEffect(() => {
    if (!open) return
    suppressReturnFocusRef.current = false
    const returnTarget = returnFocusRef?.current ?? null
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      if (dialog.showModal) dialog.showModal()
      else dialog.open = true
    }
    const release = acquireOverlayLock('command-palette')
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0)
    const onGlobalKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
      }
    }
    document.addEventListener('keydown', onGlobalKey)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', onGlobalKey)
      dialog?.close?.()
      release()
      if (!suppressReturnFocusRef.current) {
        returnTarget?.focus?.()
      }
    }
  }, [open, returnFocusRef])

  useEffect(() => {
    if (!open || !activeOptionId) return
    const activeEl = listRef.current?.querySelector<HTMLElement>(`#${CSS.escape(activeOptionId)}`)
    activeEl?.scrollIntoView?.({ block: 'nearest' })
  }, [open, activeOptionId])

  if (!open || typeof document === 'undefined') return null

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (filtered.length > 0) setSelectedIndex(idx => (idx + 1) % filtered.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (filtered.length > 0) setSelectedIndex(idx => (idx - 1 + filtered.length) % filtered.length)
    } else if (event.key === 'Enter' && activeIndex >= 0 && filtered[activeIndex]) {
      event.preventDefault()
      const chosen = filtered[activeIndex]
      if (chosen.disabled) return
      if (chosen.handsOffFocus) suppressReturnFocusRef.current = true
      onClose()
      chosen.run()
    }
  }

  const groups: CommandPaletteItem['group'][] = ['Primary', 'Doctrine & Reference', 'Library & Tools', 'Actions']
  let runningIndex = -1

  return createPortal(
    <dialog ref={dialogRef} data-shell-dialog="" className={styles.overlay}
      aria-label="Quick jump"
      onCancel={event => { event.preventDefault(); onClose() }} onClick={onClose}>
      <div
        id="codex-command-palette"
        aria-label="Quick jump"
        className={styles.dialog}
        onClick={event => event.stopPropagation()}
      >
        <div className={styles.searchRow}>
          <svg className={styles.searchIcon} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            role="searchbox"
            aria-autocomplete="list"
            aria-controls="codex-palette-listbox"
            aria-activedescendant={activeOptionId}
            className={styles.input}
            value={query}
            onChange={event => { setQuery(event.target.value); setSelectedIndex(0) }}
            onKeyDown={onInputKeyDown}
            placeholder="Jump to screens, Goose Cookbook…"
            aria-label="Search destinations and actions"
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className={styles.closeBtn} aria-label="Close quick jump" onClick={onClose}>
            ✕
          </button>
        </div>

        <div ref={listRef} id="codex-palette-listbox" className={styles.results} role="listbox" aria-label="Destinations">
          {filtered.length === 0 ? (
            <p className={styles.empty}>No matching screens or actions.</p>
          ) : (
            groups.map(groupName => {
              const groupItems = filtered.filter(item => item.group === groupName)
              if (groupItems.length === 0) return null
              return (
                <div key={groupName} className={styles.group}>
                  <p className={styles.groupHeading}>{groupName}</p>
                  {groupItems.map(item => {
                    runningIndex += 1
                    const idx = runningIndex
                    const isSelected = idx === activeIndex
                    const isCurrent =
                      (item.id === 'nav-now' && activeTab === 'home')
                      || (item.id === 'nav-missions' && activeTab === 'mission')
                      || (item.id === 'nav-territory' && activeTab === 'territory')
                      || (item.id === `lib-${activeTab}`)
                    return (
                      <button
                        key={item.id}
                        id={`codex-palette-opt-${item.id}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        aria-disabled={item.disabled || undefined}
                        data-selected={isSelected ? 'true' : undefined}
                        className={styles.item}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={() => {
                          if (item.disabled) return
                          if (item.handsOffFocus) suppressReturnFocusRef.current = true
                          onClose()
                          item.run()
                        }}
                      >
                        <span className={styles.itemMain}>
                          <span className={styles.itemLabel}>{item.label}</span>
                          <span className={styles.itemDetail}>{item.detail}</span>
                        </span>
                        {isCurrent && <span className={styles.currentTag}>Here</span>}
                      </button>
                    )
                  })}
                </div>
              )
            })
          )}
        </div>

        <footer className={styles.footer}>
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <kbd className={styles.kbd}>⌘K / Ctrl+K</kbd>
        </footer>
      </div>
    </dialog>,
    document.body,
  )
}
