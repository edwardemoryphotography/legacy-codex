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
import HomeTab from './tabs/HomeTab'
import { transportBillingSummary, type LiveVoiceSnapshot } from './CodexLiveVoice'
import { OrbHostProvider, PersistentOrb } from './OrbHost'
import ThemeReview from './ThemeReview'
import { supabase } from '@/lib/supabase/client'
import { acquireOverlayLock } from '@/lib/overlayLock'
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

const MENU_SECTIONS: MenuSection[] = [
  {
    title: 'Now',
    ariaLabel: 'Primary loop',
    tabs: [
      { id: 'home',      label: 'Home' },
      { id: 'mission',   label: 'Mission' },
      { id: 'brief',     label: 'Brief' },
    ],
  },
  {
    title: 'Work',
    ariaLabel: 'Projects and territory',
    tabs: [
      { id: 'codex',     label: 'Codex' },
      { id: 'territory', label: 'Territory' },
      { id: 'origin',    label: 'Origin Atlas' },
    ],
  },
  {
    title: 'History & Guides',
    ariaLabel: 'Execution history and guides',
    secondary: true,
    tabs: [
      { id: 'sprint-linker',        label: 'Sprint Linker' },
      { id: 'resumption-log',       label: 'Resumption Log' },
      { id: 'overview',             label: 'Overview' },
      { id: 'protocols',            label: 'Protocols' },
    ],
  },
  {
    title: 'System & Controls',
    ariaLabel: 'Controls and diagnostics',
    secondary: true,
    tabs: [
      { id: 'controls',             label: 'Controls' },
      { id: 'biometrics',           label: 'Biometrics' },
      { id: 'constraint-validator', label: 'Constraint Validator' },
    ],
  },
]

const TABS: Tab[] = MENU_SECTIONS.flatMap(section => section.tabs)

function hasCodexLink() {
  return new URLSearchParams(window.location.hash.slice(1)).has('codex')
}

function replaceHash(hash: string) {
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hash}`)
}

// One menu, opened from the top-left button, holds every screen; Home is the
// Codex Glass screen and the default (Eddie, 2026-10-30). Nothing else sits in
// fixed chrome, so the home stays as simple as the board.
export default function CodexApp() {
  const [activeTab, setActiveTab] = useState<TabId>('home')
  const [missionRevision, setMissionRevision] = useState(0)
  const refreshConversationProject = useCallback(() => setMissionRevision(value => value + 1), [])
  const [menuOpen, setMenuOpen] = useState(false)
  const [signInRequested, setSignInRequested] = useState(false)
  const [missionTalkOpen, setMissionTalkOpen] = useState(false)
  const [homeSession, setHomeSession] = useState(emptyHomeSession)
  const [liveVoice, setLiveVoice] = useState<LiveVoiceSnapshot>({
    active: false, phase: 'idle', transportState: 'idle', connected: false, muted: false, micState: 'unavailable', micLive: false,
    label: '', detail: '', hasProposal: false, turnCount: 0,
    retainedExchanges: 0, suppliedMessages: 0, recoveredExchanges: 0, directRecoveryAdvisorySent: false,
  })
  const [liveVoiceControls, setLiveVoiceControls] = useState<{ mute: () => void; end: () => void } | null>(null)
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
      // Returning to a tab the browser kept alive is also a fresh open once
      // the window has lapsed: the visible conversation moves to History.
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
  const shellRef = useRef<HTMLDivElement>(null)
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  const menuSheetRef = useRef<HTMLDivElement>(null)
  const activeTabMeta = TABS.find(tab => tab.id === activeTab)
  useEffect(() => {
    document.title = activeTab === 'home' || !activeTabMeta ? 'Legacy Codex' : `${activeTabMeta.label} · Legacy Codex`
  }, [activeTab, activeTabMeta])

  // A shared lesson opens the existing Mission workflow, never a new app or
  // an automatic save. A copied #codex= link opens that entry directly.
  useEffect(() => {
    // A copied Codex link opens its entry, on load or pasted into an open tab.
    // CodexTab reads the entry id from the hash itself.
    const openLinkedEntry = () => {
      if (hasCodexLink()) {
        setActiveTab('codex')
        setMenuOpen(false)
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

  const closeMenu = useCallback(() => setMenuOpen(false), [])

  const selectTab = useCallback((id: TabId) => {
    setActiveTab(id)
    setMenuOpen(false)
    if (id !== 'codex') leaveCodex()
    else if (!hasCodexLink() && lastCodexHash.current) replaceHash(lastCodexHash.current)
    if (id !== 'controls') setSignInRequested(false)
    if (id !== 'mission') setMissionTalkOpen(false)
  }, [leaveCodex])
  const requestSignIn = useCallback(() => {
    setSignInRequested(true)
    leaveCodex()
    setActiveTab('controls')
    setMenuOpen(false)
  }, [leaveCodex])

  // Escape closes the menu, background shell is inert and scroll-locked while
  // open (refcounted across overlays), and focus returns to the trigger on close.
  useEffect(() => {
    if (!menuOpen) return
    const releaseLock = acquireOverlayLock('menu')
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu()
    }
    document.addEventListener('keydown', onKeyDown)
    const sheet = menuSheetRef.current
    const trigger = menuTriggerRef.current
    ;(sheet?.querySelector<HTMLButtonElement>('[aria-current="page"]') ?? sheet?.querySelector<HTMLButtonElement>('[data-menu-item]'))?.focus()
    return () => {
      releaseLock()
      document.removeEventListener('keydown', onKeyDown)
      // The shell is no longer inert here, so its button can take focus.
      trigger?.focus()
    }
  }, [menuOpen, closeMenu])

  const voiceImmersive = liveVoice.active && activeTab === 'home'

  return (
    <OrbHostProvider placed={activeTab === 'home' || activeTab === 'mission'}>
    <div ref={shellRef} className="codex-shell" inert={menuOpen} data-screen={activeTab} data-voice-immersive={voiceImmersive ? 'true' : undefined}>
      <div className="glass-aurora" aria-hidden="true">
        <div className="glass-blob glass-b1" /><div className="glass-blob glass-b2" /><div className="glass-blob glass-b3" />
      </div>
      <header className="glass-top">
        <button
          ref={menuTriggerRef}
          type="button"
          className="glass-round glass"
          aria-label="Menu"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          aria-controls="codex-menu"
          onClick={() => setMenuOpen(open => !open)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 9h14M5 15h9" /></svg>
        </button>
        <h1 className="glass-wordmark">Codex</h1>
        <span className="glass-top-spacer" aria-hidden="true" />
      </header>
      {/* Rendered once, as a direct child of the shell, so no screen change
          ever re-parents or remounts it. It positions itself. */}
      <PersistentOrb />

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
          {activeTab === 'overview'             && <OverviewTab />}
          {activeTab === 'protocols'            && <ProtocolsTab />}
          {activeTab === 'sprint-linker'        && <SprintLinkerTab />}
          {activeTab === 'resumption-log'       && <ResumptionLogTab />}
          {activeTab === 'biometrics'           && <BiometricsTab />}
          {activeTab === 'constraint-validator' && <ConstraintValidatorTab />}
          {activeTab === 'codex'                && <CodexTab />}
          {activeTab === 'controls'             && <ControlsTab key={signInRequested ? 'signin' : 'default'} initialAccountFlow={signInRequested ? 'signin' : 'attach'} />}
          {activeTab === 'brief'                 && <BriefTab onOpenMission={() => selectTab('mission')} />}
          {activeTab === 'territory'             && <TerritoryTab onOpenMission={() => selectTab('mission')} />}
          {activeTab === 'origin'                && <OriginTab />}
        </div>}
      </main>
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
          aria-label="Menu"
          className="glass-menu glass"
          onClick={event => event.stopPropagation()}
        >
          <ThemeReview />
          <nav aria-label="Legacy Codex">
            {MENU_SECTIONS.map(section => (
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
    </OrbHostProvider>
  )
}
