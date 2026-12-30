'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { useLocalStorage } from '@/hooks/useLocalStorage'
import { useCapture } from '@/hooks/useCapture'
import type { UIPrefs, CaptureItem, BiometricMode, EmailAccountFlow } from '@/types'
import { supabase } from '@/lib/supabase/client'
import { connectMissionSession, missionConnectionMessage } from '@/lib/supabase/missionSession'
import AccountCard from '@/components/AccountCard'
import QuickCapturePanel from '@/components/QuickCapturePanel'
import { TREND_SAMPLE_LABEL, trendDateRange } from '@/lib/biometrics'
import {
  ActionChip,
  Badge,
  Card,
  SectionSubtitle,
  SectionTitle,
} from '@/components/ui'

const PREFS_KEY = 'nd_ux_prefs_v1'
const MODE_KEY = 'nd_manual_mode_v1'

const DEFAULT_PREFS: UIPrefs = {
  density: 'comfortable',
  fontScale: 1.0,
  highContrast: false,
  reducedMotion: false,
  opaqueGlass: false,
}

const MODES: BiometricMode[] = ['deep_build', 'creative_edit', 'admin_light', 'recovery']
// Used until the person picks a mode. Readiness data never picks it.
const DEFAULT_MODE: BiometricMode = 'deep_build'

const MODE_LABELS: Record<BiometricMode, string> = {
  deep_build: 'Deep Build',
  creative_edit: 'Creative Edit',
  admin_light: 'Admin Light',
  recovery: 'Recovery',
}

const MODE_RECS: Record<BiometricMode, string> = {
  deep_build: 'Prioritize Codex automation + sprint tools. Protect focus blocks.',
  creative_edit: 'Surface artistic + neuro sections. Good for client framing work.',
  admin_light: 'Light tasks only. Use Protocols + Constraint Validator.',
  recovery: 'Minimal input. Review Overview metrics. Rest before capture.',
}

export default function ControlsTab({ initialAccountFlow = 'attach' }: { initialAccountFlow?: EmailAccountFlow } = {}) {
  const [prefs, setPrefs] = useLocalStorage<UIPrefs>(PREFS_KEY, DEFAULT_PREFS)
  const [manualMode, setManualMode] = useLocalStorage<BiometricMode>(MODE_KEY, DEFAULT_MODE)
  const [bioSummary, setBioSummary] = useState<{ readiness: number; source: string; dateRange: string | null } | null>(null)
  const [status, setStatus] = useState('')
  const [prefsSyncError, setPrefsSyncError] = useState('')
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showStatus = useCallback((msg: string, durationMs = 1600) => {
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current)
    setStatus(msg)
    if (durationMs > 0) {
      statusTimerRef.current = setTimeout(() => {
        setStatus('')
        statusTimerRef.current = null
      }, durationMs)
    }
  }, [])

  useEffect(() => () => {
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current)
  }, [])

  // Supabase hybrid sync state (augments localStorage when keys + migration + auth are present)
  const [supabaseConnected, setSupabaseConnected] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [authStatus, setAuthStatus] = useState('')
  const [accountLoading, setAccountLoading] = useState(true)
  const [accountError, setAccountError] = useState('')
  const [connectionAttempt, setConnectionAttempt] = useState(0)

  // Shared capture pipeline (also used by MissionTab's write-only capture)
  const {
    inbox,
    syncedCaptureIds,
    syncError: captureSyncError,
    lastSyncedAt: captureLastSyncedAt,
    loadCaptures,
    capture: captureIdea,
    updateItem: updateCaptureItem,
    removeItem: removeCaptureItem,
    forceSyncItem: forceSyncCaptureItem,
    forceSyncItems: forceSyncCaptureItems,
    exportInbox: exportCaptureInbox,
    clearInbox: clearCaptureInbox,
  } = useCapture(user)

  // Apply global CSS vars + data attrs for future tab integration (demo effect)
  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--nd-font-scale', String(prefs.fontScale))
    root.setAttribute('data-density', prefs.density)
    root.setAttribute('data-high-contrast', prefs.highContrast ? 'true' : 'false')
    root.setAttribute('data-reduced-motion', prefs.reducedMotion ? 'true' : 'false')
    root.setAttribute('data-glass-opaque', prefs.opaqueGlass ? 'true' : 'false')
    if (prefs.reducedMotion) {
      root.style.setProperty('--nd-motion', 'none')
    } else {
      root.style.removeProperty('--nd-motion')
    }
  }, [prefs])

  // Load lightweight bio summary (mirrors BiometricsTab contract). Production
  // ships no sample readings; any day records must come from a real bridge.
  // The summary is display-only and never picks or overrides the mode.
  useEffect(() => {
    let cancelled = false
    type RawBioDay = { date?: string; sleepHours?: number; recoveryScore?: number; focusScore?: number }
    fetch('/notes/biometric-trends.json')
      .then(r => r.ok ? r.json() : Promise.reject('no data'))
      .then((raw: unknown) => {
        if (cancelled) return
        const wrapper = raw as { source?: string; days?: RawBioDay[] } | null
        const days: RawBioDay[] = Array.isArray(raw) ? (raw as RawBioDay[]) : (wrapper?.days || [])
        if (!days.length) {
          setBioSummary(null)
          return
        }
        const last = days[days.length - 1]
        const readiness = Math.round(
          (Number(last.recoveryScore) || 0) * 0.48 +
          (Number(last.focusScore) || 0) * 0.32 +
          Math.min(100, (Number(last.sleepHours) || 0) * 12) * 0.2
        )
        setBioSummary({ readiness: Math.min(100, Math.max(0, readiness)), source: wrapper?.source || 'local', dateRange: trendDateRange(days.map(d => d.date)) })
      })
      .catch(() => {
        if (!cancelled) setBioSummary(null)
      })
    return () => { cancelled = true }
  }, [])

  const loadFromSupabase = useCallback(async (userId: string): Promise<boolean> => {
    if (!userId) return false
    try {
      // Load prefs — no row yet is a genuine empty record, not a failure.
      const { data: prefsData, error: prefsError } = await supabase
        .from('nd_prefs')
        .select('data')
        .eq('user_id', userId)
        .maybeSingle()
      if (prefsError) throw prefsError
      if (prefsData?.data) {
        setPrefs(prefsData.data as UIPrefs)
      }

      // Load recent captures as inbox (shared pipeline)
      await loadCaptures(userId)

      setPrefsSyncError('')
      showStatus('Loaded from your account', 900)
      return true
    } catch {
      setPrefsSyncError('Could not load your saved preferences from the cloud. Keeping this device’s settings.')
      showStatus('Could not load your saved preferences.', 1600)
      return false
    }
  }, [setPrefs, loadCaptures, showStatus])

  // Auth + Supabase load on mount (hybrid: Supabase source of truth when available, LS fallback)
  useEffect(() => {
    let cancelled = false
    async function initAuthAndLoad() {
      try {
        const currentUser = await connectMissionSession()
        if (cancelled) return
        setUser(currentUser)
        setSupabaseConnected(true)
        setAuthStatus('Connected to your account')
        setAccountError('')
        await loadFromSupabase(currentUser.id)
      } catch (failure) {
        if (!cancelled) {
          setSupabaseConnected(false)
          setAuthStatus('Auth check failed')
          setAccountError(missionConnectionMessage(failure))
        }
      } finally {
        if (!cancelled) setAccountLoading(false)
      }
    }
    initAuthAndLoad()
    return () => { cancelled = true }
  }, [loadFromSupabase, connectionAttempt])

  async function signInForSync() {
    setAuthStatus('Signing in...')
    try {
      const signedUser = await connectMissionSession()
      if (signedUser) {
        setUser(signedUser)
        setSupabaseConnected(true)
        setAuthStatus('Connected to your account')
        const loaded = await loadFromSupabase(signedUser.id)
        if (loaded) showStatus('Cloud sync enabled', 1200)
      }
    } catch (failure) {
      setAccountError(missionConnectionMessage(failure))
    }
  }

  // The person's own choice (or the default) is the mode. Sample readiness
  // data is shown above for reference and never changes it.
  const effectiveMode: BiometricMode = MODES.includes(manualMode) ? manualMode : DEFAULT_MODE
  const rec = MODE_RECS[effectiveMode]

  const activeSyncsRef = useRef(0)
  const prefsSyncSeqRef = useRef(0)

  // Supabase helpers (non-blocking, fall back to localStorage). Now user_id scoped.
  async function syncPrefsToSupabase(next: UIPrefs) {
    if (!user?.id) return
    const seq = ++prefsSyncSeqRef.current
    activeSyncsRef.current += 1
    setIsSyncing(true)
    try {
      const { error } = await supabase.from('nd_prefs').upsert({ user_id: user.id, data: next })
      if (error) throw error
      if (seq === prefsSyncSeqRef.current) {
        setPrefsSyncError('')
        showStatus('Preferences synced.', 1000)
      }
    } catch {
      if (seq === prefsSyncSeqRef.current) {
        setPrefsSyncError('Could not sync preferences to your account. Your changes are kept on this device — tap Sync now to retry.')
        showStatus('Could not sync — saved on this device.', 2000)
      }
    } finally {
      activeSyncsRef.current = Math.max(0, activeSyncsRef.current - 1)
      if (activeSyncsRef.current === 0) setIsSyncing(false)
    }
  }

  // Force full sync: pull from Supabase then push local state (last-write wins for prefs, union for inbox)
  async function forceSync() {
    if (!user?.id) {
      await signInForSync()
      return
    }
    const seq = ++prefsSyncSeqRef.current
    activeSyncsRef.current += 1
    setIsSyncing(true)
    showStatus('Syncing...', 0)
    try {
      // Push local prefs first so unsynced local changes aren't clobbered on reconnect.
      const { error: prefsError } = await supabase
        .from('nd_prefs')
        .upsert({ user_id: user.id, data: prefs })
      if (prefsError) throw prefsError

      // Push any local-only captures before refreshing from cloud.
      const localOnly = inbox.filter(item => !syncedCaptureIds.has(item.id))
      await forceSyncCaptureItems(localOnly)
      await loadCaptures(user.id)

      if (seq === prefsSyncSeqRef.current) {
        setPrefsSyncError('')
        showStatus('Sync complete.', 1600)
      }
    } catch {
      if (seq === prefsSyncSeqRef.current) {
        setPrefsSyncError('Sync failed during a network or account interruption. Your local preferences and captures are still safe here.')
        showStatus('Could not sync. Your preferences are still here.', 2000)
      }
    } finally {
      activeSyncsRef.current = Math.max(0, activeSyncsRef.current - 1)
      if (activeSyncsRef.current === 0) setIsSyncing(false)
    }
  }

  const densityPadding = prefs.density === 'compact' ? '12px' : '18px'
  const scaleStyle = { fontSize: `${prefs.fontScale}rem` } as const
  const contrastBorder = prefs.highContrast ? 'var(--teal)' : 'var(--line)'

  function applyPreset(preset: 'deep' | 'scan' | 'creative') {
    let next: UIPrefs
    if (preset === 'deep') {
      next = { density: 'compact', fontScale: 1.0, highContrast: false, reducedMotion: true, opaqueGlass: false }
    } else if (preset === 'scan') {
      next = { density: 'comfortable', fontScale: 1.05, highContrast: false, reducedMotion: false, opaqueGlass: false }
    } else {
      next = { density: 'comfortable', fontScale: 1.12, highContrast: true, reducedMotion: false, opaqueGlass: false }
    }
    setPrefs(next)
    void syncPrefsToSupabase(next)
    showStatus(`Preset "${preset}" applied`, 1400)
  }

  function updatePref<K extends keyof UIPrefs>(key: K, value: UIPrefs[K]) {
    const next = { ...prefs, [key]: value }
    setPrefs(next)
    void syncPrefsToSupabase(next)
  }

  function flashStatus(msg: string) {
    showStatus(msg, 1600)
  }

  function exportInbox() {
    exportCaptureInbox()
    flashStatus('Inbox exported')
  }

  // Per-item force sync helper
  async function forceSyncItem(item: CaptureItem) {
    if (!user?.id) {
      await signInForSync()
      return
    }
    activeSyncsRef.current += 1
    setIsSyncing(true)
    try {
      await forceSyncCaptureItem(item)
      setPrefsSyncError('')
      showStatus('Saved to your account.', 1200)
    } catch {
      setPrefsSyncError('Could not sync this capture right now. It remains saved on this device.')
      showStatus('', 0)
    } finally {
      activeSyncsRef.current = Math.max(0, activeSyncsRef.current - 1)
      if (activeSyncsRef.current === 0) setIsSyncing(false)
    }
  }

  return (
    <section className="space-y-6" style={scaleStyle}>
      <AccountCard key={user?.id ?? 'no-account'} initialFlow={initialAccountFlow} user={user} loading={accountLoading} connectionError={accountError}
        onRetry={() => { setAccountLoading(true); setConnectionAttempt(attempt => attempt + 1) }} onConverted={setUser} />
      <div className="space-y-2">
        <SectionTitle>Governor Controls</SectionTitle>
        <SectionSubtitle>
          Shape how Codex looks and feels. Preferences stay on this device and sync to your account when signed in.
        </SectionSubtitle>
      </div>

      {/* Status / live feedback */}
      {status && (
        <div role="status" style={{ color: 'var(--success)', fontSize: '0.82rem' }}>{status}</div>
      )}
      {prefsSyncError && (
        // `relative` lifts the message above the ambient glow, which paints over static content.
        <div role="alert" style={{ position: 'relative', color: 'var(--error)', fontSize: '0.82rem', padding: '10px 12px', borderRadius: 12, border: '1px solid var(--error)', background: 'linear-gradient(var(--error-soft), var(--error-soft)) var(--surface)' }}>
          {prefsSyncError}
        </div>
      )}
      {authStatus && (
        <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>{authStatus}</div>
      )}

      {/* Supabase hybrid status + Force sync + Auth */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.75rem', flexWrap: 'wrap' }}>
        {user?.is_anonymous ? (
          <Badge tone="muted">This browser only • no email added</Badge>
        ) : user ? (
          <Badge tone="success">Signed in • {user.email || user.id?.slice(0,8)}</Badge>
        ) : supabaseConnected ? (
          <Badge tone="teal">Account connected</Badge>
        ) : (
          <Badge tone="muted" wrap>Saved on this device only</Badge>
        )}
        {isSyncing && <Badge tone="teal">syncing…</Badge>}
        <ActionChip onClick={forceSync} disabled={isSyncing}>
          {user ? 'Sync now' : 'Sign in and sync'}
        </ActionChip>
      </div>

      {/* Presets - dopamine light, forgiving */}
      <Card>
        <div className="flex flex-wrap gap-2 mb-3">
          <Badge tone="teal">Presets</Badge>
          <ActionChip onClick={() => applyPreset('deep')}>Deep Focus</ActionChip>
          <ActionChip onClick={() => applyPreset('scan')}>Scan / Admin</ActionChip>
          <ActionChip onClick={() => applyPreset('creative')}>Creative Flow</ActionChip>
        </div>
        <p style={{ color: 'var(--text-soft)', fontSize: '0.85rem' }}>
          One-click calm states. Deep = compact + reduced motion for coding or heavy edits. Creative = slightly larger + high contrast for visual work.
        </p>
      </Card>

      {/* Sensory Prefs - customizable core */}
      <Card>
        <SectionTitle>Sensory & Density</SectionTitle>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="control-density" style={{ fontSize: '0.75rem', color: 'var(--text-dim)', display: 'block', marginBottom: 4 }}>Density</label>
            <select
              id="control-density"
              value={prefs.density}
              onChange={e => updatePref('density', e.target.value as UIPrefs['density'])}
              style={{ width: '100%', minHeight: 44, padding: '8px', borderRadius: 8, background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--line)', font: 'inherit' }}
            >
              <option value="comfortable">Comfortable (more space)</option>
              <option value="compact">Compact (focus mode)</option>
            </select>
          </div>
          <div>
            <label htmlFor="control-font-scale" style={{ fontSize: '0.75rem', color: 'var(--text-dim)', display: 'block', marginBottom: 4 }}>
              Font scale: {prefs.fontScale.toFixed(2)}
            </label>
            <input
              id="control-font-scale"
              type="range"
              min={0.85}
              max={1.3}
              step={0.05}
              value={prefs.fontScale}
              onChange={e => updatePref('fontScale', parseFloat(e.target.value))}
              style={{ width: '100%', minHeight: 44, accentColor: 'var(--teal)' }}
            />
          </div>
          <label className="flex min-h-11 items-center gap-3 cursor-pointer" style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
            <input
              type="checkbox"
              checked={prefs.highContrast}
              onChange={e => updatePref('highContrast', e.target.checked)}
              style={{ width: 20, height: 20, accentColor: 'var(--teal)' }}
            />
            High contrast
          </label>
          <label className="flex min-h-11 items-center gap-3 cursor-pointer" style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
            <input
              type="checkbox"
              checked={prefs.reducedMotion}
              onChange={e => updatePref('reducedMotion', e.target.checked)}
              style={{ width: 20, height: 20, accentColor: 'var(--teal)' }}
            />
            Reduced motion
          </label>
          <label className="flex min-h-11 items-center gap-3 cursor-pointer" style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
            <input
              type="checkbox"
              checked={Boolean(prefs.opaqueGlass)}
              onChange={e => updatePref('opaqueGlass', e.target.checked)}
              style={{ width: 20, height: 20, accentColor: 'var(--teal)' }}
            />
            Opaque surfaces
          </label>
        </div>
        {/* Live preview card that reacts to prefs */}
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginBottom: 6 }}>Live preview (density + scale + contrast)</div>
          <Card style={{ padding: densityPadding, borderColor: contrastBorder }}>
            <div style={{ fontSize: `${0.95 * prefs.fontScale}rem`, lineHeight: 1.45 }}>
              Example content block. This scales and spaces with your prefs. Use for deep work or quick scans without overwhelm.
            </div>
            <div style={{ marginTop: 8, fontSize: '0.7rem', color: 'var(--text-soft)' }}>
              Current: {prefs.density} • scale {prefs.fontScale} • {prefs.highContrast ? 'high contrast' : 'standard'} • {prefs.reducedMotion ? 'reduced motion' : 'motion ok'}
            </div>
          </Card>
        </div>
      </Card>

      {/* Energy / Mode Governor surface */}
      <Card>
        <SectionTitle>Energy Governor (Biometrics + Manual)</SectionTitle>
        <div className="flex flex-wrap gap-2 mb-3">
          {bioSummary ? (
            <>
              <Badge tone="amber">{TREND_SAMPLE_LABEL}</Badge>
              {bioSummary.dateRange && <Badge tone="muted">{bioSummary.dateRange}</Badge>}
              <Badge tone="teal">Readiness: {bioSummary.readiness}</Badge>
              <Badge tone="muted">Source: {bioSummary.source}</Badge>
            </>
          ) : (
            <Badge tone="amber">No live data — using manual</Badge>
          )}
        </div>
        <div className="mb-3">
          <label htmlFor="control-effective-mode" style={{ fontSize: '0.75rem', color: 'var(--text-dim)', display: 'block', marginBottom: 4 }}>Effective mode</label>
          <select
            id="control-effective-mode"
            value={effectiveMode}
            onChange={e => {
              const m = e.target.value as BiometricMode
              setManualMode(m)
            }}
            style={{ width: '100%', minHeight: 44, padding: '8px', borderRadius: 8, background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--line)', font: 'inherit' }}
          >
            {MODES.map(m => (
              <option key={m} value={m}>{MODE_LABELS[m]}</option>
            ))}
          </select>
        </div>
        <div style={{ padding: '10px 12px', border: '1px solid var(--line)', borderRadius: 'var(--radius)', background: 'var(--surface-soft)' }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>{MODE_LABELS[effectiveMode]}</div>
          <div style={{ color: 'var(--text-soft)', fontSize: '0.9rem', lineHeight: 1.4 }}>{rec}</div>
        </div>
        <p style={{ marginTop: 10, fontSize: '0.8rem', color: 'var(--text-dim)' }}>
          Mode influences future tab highlights and recommendations. Your choice sets the mode; readiness data above is for reference and never changes it.
        </p>
      </Card>

      {/* Quick Capture + Inbox */}
      <QuickCapturePanel
        user={user}
        inbox={inbox}
        syncedCaptureIds={syncedCaptureIds}
        isSyncing={isSyncing}
        syncError={captureSyncError}
        lastSyncedAt={captureLastSyncedAt}
        onCapture={captureIdea}
        onUpdate={updateCaptureItem}
        onRemove={removeCaptureItem}
        onForceSync={forceSync}
        onForceSyncItem={forceSyncItem}
        onExport={exportInbox}
        onClearAll={clearCaptureInbox}
        onStatus={flashStatus}
      />

      <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>
        Preferences stay on this device and sync when you are signed in. {user ? 'Your account is connected.' : 'Sign in to carry them to another browser.'} Apply presets before long sessions.
      </div>
    </section>
  )
}
