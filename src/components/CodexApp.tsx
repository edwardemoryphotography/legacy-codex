'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import type { TabId, UIPrefs } from '@/types'
import MissionTab from './tabs/MissionTab'
import OverviewTab from './tabs/OverviewTab'
import ProtocolsTab from './tabs/ProtocolsTab'
import SprintLinkerTab from './tabs/SprintLinkerTab'
import ResumptionLogTab from './tabs/ResumptionLogTab'
import BiometricsTab from './tabs/BiometricsTab'
import ConstraintValidatorTab from './tabs/ConstraintValidatorTab'
import CodexTab from './tabs/CodexTab'
import ControlsTab from './tabs/ControlsTab'
import BriefTab from './tabs/BriefTab'
import OriginTab from './tabs/OriginTab'
import TerritoryTab from './tabs/TerritoryTab'
import HomeTab, { type ConversationLock } from './tabs/HomeTab'
import { transportBillingSummary, type LiveVoiceSnapshot } from './CodexLiveVoice'
import { OrbSizeProvider, WorkspaceOrb } from './OrbControl'
import { OrbHostProvider, PersistentOrb } from './OrbHost'
import { AppDataProvider } from './AppDataContext'
import ParticleLandscape from './ParticleLandscape'
import ThemeReview from './ThemeReview'
import CommandPalette from './CommandPalette'
import CaptureDrawer from './CaptureDrawer'
import { supabase } from '@/lib/supabase/client'
import { acquireOverlayLock } from '@/lib/overlayLock'
import { useTypingGuard } from '@/hooks/useTypingGuard'
import { emptyHomeSession, restoreHomeSession, preserveHomeSession, openRestoredSession, preserveConversationMeta, conversationLapsed, hasActiveExchanges, startNewConversation } from '@/lib/homeSession'

interface Tab {
  id: TabId
  label: string
}

interface MenuSection {
  title: string
  ariaLabel: string
  secondary?: boolean
  tabs: Tab[]
}

const PRIMARY_TABS: Array<{ id: 'home' | 'mission' | 'territory'; label: string }> = [
  { id: 'home', label: 'Now' },
  { id: 'mission', label: 'Missions' },
  { id: 'territory', label: 'Territory' },
]

const LIBRARY_SECTIONS: MenuSection[] = [
  {
    title: 'Reference & Doctrine',
    ariaLabel: 'Reference and doctrine',
    tabs: [
      { id: 'codex', label: 'Codex' },
      { id: 'origin', label: 'Origin Atlas' },
      { id: 'brief', label: 'Brief' },
    ],
  },
  {
    title: 'Execution & Continuity',
    ariaLabel: 'Execution history and guides',
    secondary: true,
    tabs: [
      { id: 'resumption-log', label: 'Resumption Log' },
      { id: 'sprint-linker', label: 'Sprint Linker' },
      { id: 'overview', label: 'Overview' },
      { id: 'protocols', label: 'Protocols' },
    ],
  },
  {
    title: 'System & Diagnostics',
    ariaLabel: 'Controls and diagnostics',
    secondary: true,
    tabs: [
      { id: 'controls', label: 'Controls' },
      { id: 'biometrics', label: 'Biometrics' },
      { id: 'constraint-validator', label: 'Constraint Validator' },
    ],
  },
]

const ALL_TABS: Tab[] = [
  ...PRIMARY_TABS,
  ...LIBRARY_SECTIONS.flatMap(section => section.tabs),
]

const LIBRARY_TAB_IDS = new Set<TabId>(LIBRARY_SECTIONS.flatMap(section => section.tabs.map(t => t.id)))

function hasCodexLink() {
  return new URLSearchParams(window.location.hash.slice(1)).has('codex')
}

function replaceHash(hash: string) {
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hash}`)
}

function PrimaryIcon({ id }: { id: 'home' | 'mission' | 'territory' | 'capture' }) {
  if (id === 'home') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" />
        <path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8Z" />
      </svg>
    )
  }
  if (id === 'mission') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 6h14M5 12h14M5 18h9" />
      </svg>
    )
  }
  if (id === 'territory') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="6.5" cy="7.5" r="2.5" />
        <circle cx="17.5" cy="7.5" r="2.5" />
        <circle cx="12" cy="17.5" r="2.5" />
        <path d="M8.8 8.6 15.2 8.6M7.8 9.7l3 5.6M16.2 9.7l-3 5.6" />
      </svg>
    )
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export default function CodexApp() {
  useTypingGuard()
  const [activeTab, setActiveTab] = useState<TabId>('home')
  const [missionRevision, setMissionRevision] = useState(0)
  const refreshConversationProject = useCallback(() => setMissionRevision(value => value + 1), [])
  const [menuOpen, setMenuOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [captureOpen, setCaptureOpen] = useState(false)
  const [signInRequested, setSignInRequested] = useState(false)
  const [missionTalkOpen, setMissionTalkOpen] = useState(false)
  const [homeSession, setHomeSession] = useState(emptyHomeSession)
  const [liveVoice, setLiveVoice] = useState<LiveVoiceSnapshot>({
    active: false, phase: 'idle', transportState: 'idle', connected: false, muted: false, micState: 'unavailable', micLive: false,
    label: '', detail: '', hasProposal: false, turnCount: 0,
    retainedExchanges: 0, suppliedMessages: 0, recoveredExchanges: 0, directRecoveryAdvisorySent: false,
  })
  const [liveVoiceControls, setLiveVoiceControls] = useState<{ mute: () => void; end: () => void } | null>(null)
  const [conversationLock, setConversationLock] = useState<ConversationLock>(null)
  const lastTriggerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (typeof supabase.auth.onAuthStateChange !== 'function') return
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      const id = session?.user.id ?? null
      setHomeSession(current => {
        if (current.accountId === id) return current
        if (!id) return emptyHomeSession()
        // Restoration is explicit: only a refresh of a recently active page
        // continues the visible conversation. A fresh open starts clean, with
        // the earlier conversation kept (and resumable) in History.
        const navigation = (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.type
        const { session: restored } = openRestoredSession(restoreHomeSession(id), id, navigation)
        // The first session read can establish an anonymous account after the
        // person has already started typing. Keep that draft; do not carry a
        // previous account's reply history across the identity change.
        return {
          ...restored,
          text: current.text || restored.text,
          tool: current.tool ?? restored.tool,
          history: restored.history,
          reply: restored.reply,
        }
      })
    })
    return () => subscription.unsubscribe()
  }, [])
  useEffect(() => { preserveHomeSession(homeSession) }, [homeSession])

  // When the page was last active, so a later reload can tell a refresh of an
  // active conversation from returning to an old tab.
  const conversationMeta = useRef({ accountId: homeSession.accountId, conversationId: homeSession.conversationId })
  useEffect(() => {
    conversationMeta.current = { accountId: homeSession.accountId, conversationId: homeSession.conversationId }
    preserveConversationMeta(homeSession.accountId, homeSession.conversationId)
  }, [homeSession])
  useEffect(() => {
    const mark = () => preserveConversationMeta(conversationMeta.current.accountId, conversationMeta.current.conversationId)
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') { mark(); return }
      const { accountId } = conversationMeta.current
      if (accountId && conversationLapsed(accountId)) {
        setHomeSession(current => current.accountId === accountId && hasActiveExchanges(current) ? startNewConversation(current) : current)
      }
      mark()
    }
    window.addEventListener('pagehide', mark)
    document.addEventListener('visibilitychange', onVisibility)
    return () => { window.removeEventListener('pagehide', mark); document.removeEventListener('visibilitychange', onVisibility) }
  }, [])

  useEffect(() => {
    // Apply all saved accessibility and readability preferences before Controls is opened.
    try {
      const raw = localStorage.getItem('nd_ux_prefs_v1')
      if (!raw) return
      const prefs = JSON.parse(raw) as Partial<UIPrefs>
      const root = document.documentElement
      root.setAttribute('data-high-contrast', prefs.highContrast ? 'true' : 'false')
      root.setAttribute('data-reduced-motion', prefs.reducedMotion ? 'true' : 'false')
      root.setAttribute('data-glass-opaque', prefs.opaqueGlass ? 'true' : 'false')
      if (prefs.density) root.setAttribute('data-density', prefs.density)
      if (prefs.fontScale) root.style.setProperty('--nd-font-scale', String(prefs.fontScale))
    } catch { /* keep the system defaults */ }
  }, [])

  const [headerSlot, setHeaderSlot] = useState<HTMLSpanElement | null>(null)
  const workspace = activeTab !== 'home'
  const shellRef = useRef<HTMLDivElement>(null)
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  const menuSheetRef = useRef<HTMLDivElement>(null)
  const activeTabMeta = ALL_TABS.find(tab => tab.id === activeTab)

  // A shared lesson opens the existing Mission workflow, never a new app or
  // an automatic save. A copied #codex= link opens that entry directly.
  useEffect(() => {
    const openLinkedEntry = () => {
      if (hasCodexLink()) {
        setActiveTab('codex')
        setMenuOpen(false)
        setPaletteOpen(false)
        setCaptureOpen(false)
      }
    }
    if (new URLSearchParams(window.location.search).has('relay')) setActiveTab('mission')
    else openLinkedEntry()
    window.addEventListener('hashchange', openLinkedEntry)
    return () => window.removeEventListener('hashchange', openLinkedEntry)
  }, [])

  // Leaving Codex removes the entry hash so a later reload does not jump back;
  // returning to Codex restores the reader's place.
  const lastCodexHash = useRef('')
  const leaveCodex = useCallback(() => {
    if (!hasCodexLink()) return
    lastCodexHash.current = window.location.hash
    replaceHash('')
  }, [])

  const closeMenu = useCallback(() => { setMenuOpen(false) }, [])
  const closePalette = useCallback(() => { setPaletteOpen(false) }, [])
  const closeCapture = useCallback(() => { setCaptureOpen(false) }, [])

  const selectTab = useCallback((id: TabId) => {
    setActiveTab(id)
    setMenuOpen(false)
    setPaletteOpen(false)
    setCaptureOpen(false)
    if (id !== 'codex') leaveCodex()
    else if (!hasCodexLink() && lastCodexHash.current) replaceHash(lastCodexHash.current)
    if (id !== 'controls') setSignInRequested(false)
    if (id !== 'mission') setMissionTalkOpen(false)
  }, [leaveCodex])

  const openCodexEntry = useCallback((entryId: string) => {
    const nextHash = `#codex=${encodeURIComponent(entryId)}`
    lastCodexHash.current = nextHash
    replaceHash(nextHash)
    setActiveTab('codex')
    setMenuOpen(false)
    setPaletteOpen(false)
    setCaptureOpen(false)
    window.dispatchEvent(new Event('hashchange'))
  }, [])

  const openCapture = useCallback((trigger?: HTMLElement | null) => {
    setCaptureOpen(wasOpen => {
      if (!wasOpen) {
        const candidate = trigger ?? (document.activeElement as HTMLElement | null)
        if (candidate && !candidate.closest('#codex-command-palette, #codex-menu, #codex-capture-drawer')) {
          lastTriggerRef.current = candidate
        }
      }
      return true
    })
    setMenuOpen(false)
    setPaletteOpen(false)
  }, [])

  const openPalette = useCallback((trigger?: HTMLElement | null) => {
    setMenuOpen(false)
    setCaptureOpen(false)
    setPaletteOpen(wasOpen => {
      if (!wasOpen) {
        const candidate = trigger ?? (document.activeElement as HTMLElement | null)
        if (candidate && !candidate.closest('#codex-command-palette, #codex-menu, #codex-capture-drawer')) {
          lastTriggerRef.current = candidate
        }
      }
      return !wasOpen
    })
  }, [])

  const openLibrary = useCallback((trigger?: HTMLElement | null) => {
    setPaletteOpen(false)
    setCaptureOpen(false)
    setMenuOpen(wasOpen => {
      if (!wasOpen) {
        const candidate = trigger ?? menuTriggerRef.current
        if (candidate && !candidate.closest('#codex-command-palette, #codex-menu, #codex-capture-drawer')) {
          lastTriggerRef.current = candidate
        }
      }
      return !wasOpen
    })
  }, [])

  const requestSignIn = useCallback(() => {
    setSignInRequested(true)
    leaveCodex()
    setActiveTab('controls')
    setMenuOpen(false)
    setPaletteOpen(false)
    setCaptureOpen(false)
  }, [leaveCodex])

  const handleNewConversation = useCallback(() => {
    if (conversationLock) return
    setHomeSession(previous => hasActiveExchanges(previous) ? startNewConversation(previous) : previous)
    selectTab('home')
  }, [conversationLock, selectTab])

  // Global Cmd+K / Ctrl+K shortcut for desktop Command Palette.
  // Ignore when a native top-layer <dialog open> (voice transcript, reader,
  // handoff sheet) is active so the palette never opens invisibly behind it.
  useEffect(() => {
    const onGlobalKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'c' && !event.altKey) {
        if (document.querySelector('dialog[open]:not([data-shell-dialog])')) return
        event.preventDefault()
        openCapture()
        return
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !event.altKey) {
        if (document.querySelector('dialog[open]:not([data-shell-dialog])')) return
        event.preventDefault()
        setMenuOpen(false)
        setCaptureOpen(false)
        setPaletteOpen(wasOpen => {
          if (!wasOpen) {
            const active = document.activeElement as HTMLElement | null
            if (active && !active.closest('#codex-command-palette, #codex-menu, #codex-capture-drawer')) {
              lastTriggerRef.current = active
            }
          }
          return !wasOpen
        })
      }
    }
    window.addEventListener('keydown', onGlobalKeyDown)
    return () => window.removeEventListener('keydown', onGlobalKeyDown)
  }, [openCapture])

  // Escape closes Library & Tools, background shell is inert and scroll-locked
  // while open (refcounted across overlays), and focus returns to the trigger.
  useEffect(() => {
    if (!menuOpen) return
    const releaseLock = acquireOverlayLock('menu')
    const triggerEl = lastTriggerRef.current ?? menuTriggerRef.current
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu()
    }
    document.addEventListener('keydown', onKeyDown)
    const sheet = menuSheetRef.current
    ;(sheet?.querySelector<HTMLButtonElement>('[aria-current="page"]') ?? sheet?.querySelector<HTMLButtonElement>('[data-menu-item]'))?.focus()
    return () => {
      releaseLock()
      document.removeEventListener('keydown', onKeyDown)
      triggerEl?.focus()
    }
  }, [menuOpen, closeMenu])

  const voiceImmersive = liveVoice.active && activeTab === 'home'
  const isLibraryTab = LIBRARY_TAB_IDS.has(activeTab)

  return (
    <AppDataProvider key={homeSession.accountId ?? 'unresolved'}>
    <OrbSizeProvider>
    <OrbHostProvider placed={activeTab === 'home'}>
      <ParticleLandscape />
    {/* The only page title: one in the layout's metadata overwrites it on a direct link. */}
    <title>{activeTab === 'home' || !activeTabMeta ? 'Legacy Codex' : `${activeTabMeta.label} · Legacy Codex`}</title>
      <div className="codex-frame" data-screen={activeTab} data-voice-immersive={voiceImmersive ? 'true' : undefined}>
        {/* Desktop persistent primary rail (>= 1024px) */}
        <aside className="codex-rail" aria-label="Primary navigation">
          <div className="codex-rail-brand">
            <span className="codex-rail-mark" aria-hidden="true">◎</span>
            <span className="codex-rail-title">Codex</span>
          </div>
          <nav className="codex-rail-nav" aria-label="Primary destinations">
            {PRIMARY_TABS.map(tab => (
              <button
                key={tab.id}
                type="button"
                className="codex-rail-btn"
                aria-current={activeTab === tab.id ? 'page' : undefined}
                onClick={() => selectTab(tab.id)}
              >
                <PrimaryIcon id={tab.id} />
                <span>{tab.label}</span>
              </button>
            ))}
            <button
              type="button"
              className="codex-rail-btn codex-rail-capture"
              aria-haspopup="dialog"
              aria-expanded={captureOpen}
              aria-controls="codex-capture-drawer"
              onClick={event => openCapture(event.currentTarget)}
            >
              <PrimaryIcon id="capture" />
              <span>Capture</span>
            </button>
          </nav>

          <div className="codex-rail-footer">
            <button
              type="button"
              className="codex-rail-btn codex-rail-utility"
              aria-haspopup="dialog"
              aria-expanded={paletteOpen}
              aria-controls="codex-command-palette"
              onClick={event => openPalette(event.currentTarget)}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <span>Quick jump</span>
              <kbd className="codex-rail-kbd">⌘K</kbd>
            </button>
            <button
              type="button"
              className="codex-rail-btn codex-rail-utility"
              data-active={isLibraryTab ? 'true' : undefined}
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              aria-controls="codex-menu"
              onClick={event => openLibrary(event.currentTarget)}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M5 8h14M5 13h10M5 18h14" />
              </svg>
              <span>Library &amp; Tools</span>
            </button>
          </div>
        </aside>

        <div ref={shellRef} className="codex-shell" data-screen={activeTab} data-voice-immersive={voiceImmersive ? 'true' : undefined}>
          <div className="glass-aurora" aria-hidden="true">
            <div className="glass-blob glass-b1" /><div className="glass-blob glass-b2" /><div className="glass-blob glass-b3" />
          </div>
          <header className="glass-top">
            <button
              ref={menuTriggerRef}
              type="button"
              className="glass-round glass"
              aria-label="Library & Tools"
              title="Library & Tools"
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              aria-controls="codex-menu"
              data-active={isLibraryTab ? 'true' : undefined}
              onClick={event => openLibrary(event.currentTarget)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 9h14M5 15h9" /></svg>
            </button>
            <div id="now-mobile-presence">{workspace && <WorkspaceOrb onSlot={setHeaderSlot} />}</div>
            <h1 className="glass-wordmark">
              {activeTab === 'home' ? 'Codex' : activeTabMeta?.label ?? 'Codex'}
            </h1>
            <button
              type="button"
              className="glass-round glass codex-jump-trigger"
              aria-label="Quick jump"
              title="Quick jump (Cmd/Ctrl+K)"
              aria-haspopup="dialog"
              aria-expanded={paletteOpen}
              aria-controls="codex-command-palette"
              onClick={event => openPalette(event.currentTarget)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </button>
          </header>

          {/* Rendered once, as a direct child of the shell, so no screen change
              ever re-parents or remounts it. It positions itself. */}
          <PersistentOrb headerSlot={workspace ? headerSlot : null} />

          <main className="codex-main">
            {liveVoice.active && activeTab !== 'home' && (
              <div className="voice-continuity-bar glass" role="region" aria-label="Active live voice session">
                <div className="voice-continuity-status">
                  <span className="voice-continuity-dot" data-phase={liveVoice.phase} aria-hidden="true" />
                  <span>Live voice · {liveVoice.label || 'Connected'}{liveVoice.muted ? ' · muted' : ''}</span>
                  {liveVoice.hasProposal && <span className="voice-continuity-badge">Proposal ready</span>}
                </div>
                <p className="voice-continuity-meta" role="status">
                  {liveVoice.micState === 'live' ? 'Microphone live' : liveVoice.micState === 'muted' ? 'Microphone muted' : 'Microphone unavailable'} ·
                  {' '}{transportBillingSummary(liveVoice.transportState)} ·
                  {' '}{liveVoice.retainedExchanges} exchange{liveVoice.retainedExchanges === 1 ? '' : 's'} retained ·
                  {' '}{liveVoice.suppliedMessages} message{liveVoice.suppliedMessages === 1 ? '' : 's'} supplied to backend reasoning
                  {liveVoice.recoveredExchanges > 0 ? ` · ${liveVoice.recoveredExchanges} recovered` : ''}
                </p>
                <div className="voice-continuity-actions">
                  <button type="button" className="voice-continuity-return" aria-pressed={liveVoice.muted} onClick={liveVoiceControls?.mute}>
                    {liveVoice.muted ? 'Unmute' : 'Mute'}
                  </button>
                  <button type="button" className="voice-continuity-return" onClick={() => selectTab('home')}>Return to voice</button>
                  <button type="button" className="voice-continuity-return" onClick={liveVoiceControls?.end}>End</button>
                </div>
              </div>
            )}
            {activeTab === 'mission' && (
              <div className="mission-conversation-bar">
                <button type="button" className="glass-chip glass" aria-expanded={missionTalkOpen} aria-controls="home-conversation" onClick={() => setMissionTalkOpen(open => !open)}>
                  {missionTalkOpen ? 'Hide conversation' : 'Continue conversation with Codex'}
                </button>
              </div>
            )}
            {(activeTab === 'home' || activeTab === 'mission' || liveVoice.active) && (
              <div id="home-conversation" hidden={activeTab !== 'home' && (activeTab !== 'mission' || !missionTalkOpen)}>
                <HomeTab
                  key={homeSession.accountId}
                  variant={activeTab === 'home' ? 'home' : 'mission'}
                  projectRevision={missionRevision}
                  onProjectChange={refreshConversationProject}
                  onNavigate={selectTab}
                  onSignIn={requestSignIn}
                  session={homeSession}
                  onSessionChange={setHomeSession}
                  onLiveVoiceStateChange={setLiveVoice}
                  onLiveVoiceControls={setLiveVoiceControls}
                  onConversationLockChange={setConversationLock}
                />
              </div>
            )}
            {activeTab !== 'home' && <div
              className="panel-enter"
              key={activeTab}
              id={`panel-${activeTab}`}
              role="region"
              aria-label={activeTabMeta?.label}
              tabIndex={-1}
            >
              {activeTab === 'mission' && <MissionTab onMissionChange={refreshConversationProject} externalRevision={missionRevision} />}
              {activeTab === 'overview' && <OverviewTab />}
              {activeTab === 'protocols' && <ProtocolsTab />}
              {activeTab === 'sprint-linker' && <SprintLinkerTab />}
              {activeTab === 'resumption-log' && <ResumptionLogTab />}
              {activeTab === 'biometrics' && <BiometricsTab />}
              {activeTab === 'constraint-validator' && <ConstraintValidatorTab />}
              {activeTab === 'codex' && <CodexTab onOpenControls={() => selectTab('controls')} />}
              {activeTab === 'controls' && <ControlsTab key={signInRequested ? 'signin' : 'default'} initialAccountFlow={signInRequested ? 'signin' : 'attach'} />}
              {activeTab === 'brief' && <BriefTab onOpenMission={() => selectTab('mission')} />}
              {activeTab === 'territory' && <TerritoryTab onOpenMission={() => selectTab('mission')} />}
              {activeTab === 'origin' && <OriginTab />}
            </div>}
          </main>
        </div>

        {/* Mobile persistent primary bottom bar (< 1024px) */}
        <nav className="codex-bottom-nav" aria-label="Mobile primary navigation">
          {PRIMARY_TABS.map(tab => (
            <button
              key={tab.id}
              type="button"
              className="codex-bottom-btn"
              aria-current={activeTab === tab.id ? 'page' : undefined}
              onClick={() => selectTab(tab.id)}
            >
              <PrimaryIcon id={tab.id} />
              <span>{tab.label}</span>
            </button>
          ))}
          <button
            type="button"
            className="codex-bottom-btn codex-bottom-capture"
            aria-haspopup="dialog"
            aria-expanded={captureOpen}
            aria-controls="codex-capture-drawer"
            onClick={event => openCapture(event.currentTarget)}
          >
            <PrimaryIcon id="capture" />
            <span>Capture</span>
          </button>
        </nav>
      </div>

      {/* Rendered on the body: the Home shell is transformed and clipped, so an
          overlay inside it cannot cover the window. */}
      {menuOpen && createPortal(
        <div className="glass-menu-overlay" data-screen={activeTab} data-voice-immersive={voiceImmersive ? 'true' : undefined} onClick={closeMenu}>
          <div
            ref={menuSheetRef}
            id="codex-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Library & Tools"
            className="glass-menu glass"
            onClick={event => event.stopPropagation()}
          >
            <div className="glass-menu-header">
              <span>Library &amp; Tools</span>
              <button type="button" className="glass-round glass" aria-label="Close Library & Tools" onClick={closeMenu}>✕</button>
            </div>
            <ThemeReview />
            <nav aria-label="Library and Tools">
              {LIBRARY_SECTIONS.map(section => (
                <div key={section.title} className="glass-menu-group" role="group" aria-label={section.ariaLabel}>
                  <p className="glass-menu-heading">{section.title}</p>
                  {section.tabs.map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      data-menu-item
                      aria-current={activeTab === tab.id ? 'page' : undefined}
                      onClick={() => selectTab(tab.id)}
                      className={`glass-menu-item ${section.secondary ? 'glass-menu-item-secondary' : ''}`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              ))}
            </nav>
          </div>
        </div>,
        document.body,
      )}

      <CommandPalette
        key={paletteOpen ? 'palette-open' : 'palette-closed'}
        open={paletteOpen}
        activeTab={activeTab}
        onClose={closePalette}
        onSelectTab={selectTab}
        onOpenCodexEntry={openCodexEntry}
        onOpenCapture={() => openCapture(lastTriggerRef.current)}
        onOpenLibrary={() => openLibrary(lastTriggerRef.current)}
        onNewConversation={handleNewConversation}
        conversationLock={conversationLock}
        returnFocusRef={lastTriggerRef}
      />

      <CaptureDrawer
        open={captureOpen}
        onClose={closeCapture}
        returnFocusRef={lastTriggerRef}
      />
    </OrbHostProvider>
    </OrbSizeProvider>
    </AppDataProvider>
  )
}
