'use client'

import { supabase } from '@/lib/supabase/client'
import type { ConfirmedLesson } from '@/lib/projectReview'
import { routeTokens } from '@/lib/taskRouting'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { nextMoveContextExpiresAt, nextMoveContextKey } from '@/lib/nextMove'
import { applyRouteTokens, buildTaskRoute, correctTaskRoute, HANDOFF_TOOLS, readRouteLearning, ROUTE_LANES, type HandoffTool, type RouteLane, type RouteLearning, type RouteOptions, type TaskRoute, type TaskRouteContext } from '@/lib/taskRouting'
import { useMotionAllowed } from '@/hooks/useMotionAllowed'
import { useTaskVoice } from '@/hooks/useTaskVoice'
import { TASK_INPUT_LIMIT } from '@/lib/voiceInput'
import { useOrbInteraction } from '@/components/OrbHost'
import { connectMissionSession } from '@/lib/supabase/missionSession'
import { extractCoordinationReferences, type CoordinationAction, type CoordinationPr } from '@/lib/coordination'

export type RoutedActionDraft = { task: string; note: string; missionId: string; contextKey: string }
export type RouteSeed = { task: string; missionId: string; sequence: number }
type PendingRouteCorrection = { id: string; accountId: string; missionId: string; tokens: string[]; lane: RouteLane; key: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const TOKEN = /^[a-z][a-z0-9_-]{3,30}$/
const pendingStorageKey = (accountId: string | null) => accountId ? `legacy-codex-pending-route-correction-v1:${accountId}` : null
const correctionKey = (accountId: string, missionId: string, tokens: string[], lane: RouteLane) => JSON.stringify([accountId, missionId, tokens, lane])

function readPendingCorrection(raw: string | null, accountId: string | null): PendingRouteCorrection | null {
  try {
    const value: unknown = JSON.parse(raw ?? 'null')
    if (!value || typeof value !== 'object') return null
    const row = value as Partial<PendingRouteCorrection>
    const tokens = Array.isArray(row.tokens) ? [...new Set(row.tokens)] : []
    if (!accountId || row.accountId !== accountId || typeof row.missionId !== 'string' || !UUID.test(row.missionId) ||
        typeof row.id !== 'string' || !UUID.test(row.id) || !ROUTE_LANES.some(item => item.key === row.lane) ||
        !tokens.length || tokens.length > 40 || tokens.some(token => typeof token !== 'string' || !TOKEN.test(token) || ['proto__', '__proto__', 'constructor', 'prototype'].includes(token)) ||
        typeof row.key !== 'string' || row.key !== correctionKey(accountId, row.missionId, tokens as string[], row.lane as RouteLane)) return null
    return { id: row.id, accountId, missionId: row.missionId, tokens: tokens as string[], lane: row.lane as RouteLane, key: row.key }
  } catch { return null }
}

function withPendingCorrection(weights: RouteLearning, pending: PendingRouteCorrection | null): RouteLearning {
  return pending ? applyRouteTokens(pending.tokens, pending.lane, weights) : weights
}

export default function TaskRouter({ context, accountId, seed, canSave, onPrepare, onSavePreparedAction }: {
  context: TaskRouteContext
  accountId: string | null
  seed: RouteSeed | null
  canSave: boolean
  onPrepare: (draft: RoutedActionDraft | null) => void
  onSavePreparedAction?: (draft: RoutedActionDraft) => Promise<boolean>
}) {
  const [task, setTask] = useState('')
  const [engaged, setEngaged] = useState(false)
  const [savingPrepared, setSavingPrepared] = useState(false)
  const savingPreparedRef = useRef(false)
  const voice = useTaskVoice(task, setTask)
  const cancelVoice = voice.cancel
  useOrbInteraction(voice.phase === 'listening' ? 'listening' : engaged || voice.active ? 'engaged' : 'ambient')
  const [options, setOptions] = useState<RouteOptions>({ currentTool: 'Codex', stayHere: false, hybrid: true, priority: 'balanced' })
  const [learning, setLearning] = useState<RouteLearning>({})
  const [savedContext, setSavedContext] = useState<{ scope: string; lessons: ConfirmedLesson[]; status: 'ready' | 'unavailable' | 'loading' } | null>(null)
  const [freshTick, setFreshTick] = useState(0)
  const [freshExpired, setFreshExpired] = useState(false)
  const [freshEvidence, setFreshEvidence] = useState<{
    status: 'idle' | 'loading' | 'ready' | 'failed'
    source: 'fresh-authoritative' | 'cached' | 'snapshot' | 'unavailable' | 'mixed'
    retrievedAt: string | null
    note: string
    prs: CoordinationPr[]
  }>({ status: 'idle', source: 'snapshot', retrievedAt: null, note: '', prs: [] })
  const [coordinationData, setCoordinationData] = useState<{
    actions: CoordinationAction[]; actionsStatus: 'loading' | 'ready' | 'unavailable'
    actionsComplete: boolean
    prs: CoordinationPr[]; prsStatus: 'loading' | 'ready' | 'unavailable'
    prsGeneratedAt: string | null; prsAgeHours: number | null
    staleSnapshotRecords: { repository: string | null; number: number }[]
    snapshotUnavailableSources: string[]
  }>({ actions: [], actionsStatus: 'loading', actionsComplete: true, prs: [], prsStatus: 'loading', prsGeneratedAt: null, prsAgeHours: null, staleSnapshotRecords: [], snapshotUnavailableSources: [] })
  const [refresh, setRefresh] = useState(0)
  const [saving, setSaving] = useState(false)
  const pendingCorrection = useRef<PendingRouteCorrection | null>(null)
  const [pendingSave, setPendingSave] = useState<PendingRouteCorrection | null>(null)
  const generation = useRef(0)
  const [learningScope, setLearningScope] = useState<string | null>(null)
  const [result, setResult] = useState<{ route: TaskRoute; inputKey: string; coordinationKey: string } | null>(null)
  const [correction, setCorrection] = useState<RouteLane>('execution')
  const [message, setMessage] = useState('')
  const [clock, setClock] = useState(() => new Date().toISOString())
  const field = useRef<HTMLTextAreaElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  const motionAllowed = useMotionAllowed()
  const storageKey = accountId ? `legacy-codex-route-learning-v1:${accountId}` : null
  const pendingKey = pendingStorageKey(accountId)
  const missionId = context.mission?.id ?? null
  const scopeKey = JSON.stringify([accountId, missionId, context.learningRevision ?? 0, refresh])
  const scopeRef = useRef(scopeKey)
  useLayoutEffect(() => { scopeRef.current = scopeKey }, [scopeKey])
  const effectiveContext: TaskRouteContext = {
    ...context,
    lessons: savedContext?.scope === scopeKey ? savedContext.lessons : [],
    learningStatus: savedContext?.scope === scopeKey ? savedContext.status : 'loading',
    actions: coordinationData.actions,
    actionsStatus: coordinationData.actionsStatus,
    prs: [
      ...coordinationData.prs.filter(snapshotPr => !freshEvidence.prs.some(freshPr =>
        freshPr.number === snapshotPr.number && (freshPr.repository ?? '') === (snapshotPr.repository ?? ''))),
      ...freshEvidence.prs,
    ],
    prsStatus: coordinationData.prsStatus,
    // Per-record observations carry their own retrieval times; the snapshot's
    // generatedAt is never advanced by an unrelated fresh record.
    prsGeneratedAt: coordinationData.prsGeneratedAt,
    prsAgeHours: coordinationData.prsAgeHours,
    evidenceSource: freshExpired ? 'unavailable'
      : freshEvidence.status === 'ready' ? freshEvidence.source
        : freshEvidence.status === 'failed' ? 'snapshot' : 'snapshot',
    freshnessNote: [freshEvidence.note, freshExpired ? 'Fresh observations expired; revalidation is pending, so freshness is incomplete.' : ''].filter(Boolean).join(' ') || undefined,
    staleSnapshotRecords: coordinationData.staleSnapshotRecords,
    snapshotUnavailableSources: coordinationData.snapshotUnavailableSources,
    actionsComplete: coordinationData.actionsComplete,
  }
  // Coordination inputs are read asynchronously and are captured into the route
  // when it is generated. They must not invalidate a route that is already on
  // screen just because their read finished late; the handoff records the
  // snapshot it used and the next route re-checks.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { actions: _actions, actionsStatus: _actionsStatus, prs: _prs, prsStatus: _prsStatus, prsGeneratedAt: _prsGeneratedAt, prsAgeHours: _prsAgeHours, evidenceSource: _evidenceSource, freshnessNote: _freshnessNote, ...stableContext } = effectiveContext
  const contextKey = nextMoveContextKey(stableContext, new Date().toISOString())
  const inputKey = JSON.stringify([task, options, contextKey, learningScope, learning])
  const activeResult = result?.inputKey === inputKey ? result : null
  const active = activeResult?.route ?? null
  const coordinationKey = JSON.stringify([
    coordinationData.actionsStatus, coordinationData.prsStatus, coordinationData.prsGeneratedAt,
    coordinationData.actions.map(action => [action.id, action.status]),
    coordinationData.prs.slice(0, 5).map(pr => [pr.repository ?? 'unknown', pr.number, pr.state, pr.observation?.source, pr.observation?.status]),
    freshEvidence.status, freshEvidence.retrievedAt, freshExpired,
    freshEvidence.prs.map(pr => [pr.repository ?? 'unknown', pr.number, pr.state, pr.observation?.source, pr.observation?.retrievedAt]),
  ])
  const staleCoordination = Boolean(activeResult && (activeResult.coordinationKey !== coordinationKey || freshExpired))

  // On a phone the result renders below the preferences, so a successful
  // Route task looks like a no-op unless the new panel is brought into view.
  useEffect(() => {
    if (!active) return
    const node = resultRef.current
    if (!node) return
    node.scrollIntoView?.({ block: 'start', behavior: motionAllowed ? 'smooth' : 'auto' })
    node.focus?.({ preventScroll: true })
  }, [active, motionAllowed])

  useEffect(() => { cancelVoice() }, [missionId, cancelVoice])

  useEffect(() => {
    cancelVoice()
    // Only bounded token weights are stored. Tasks and project context stay
    // in memory until the person explicitly saves a canonical action.
    let restored: RouteLearning = {}
    try { if (storageKey) restored = readRouteLearning(localStorage.getItem(storageKey)) } catch { /* private mode */ }
    let pending: PendingRouteCorrection | null = null
    try { if (pendingKey) pending = readPendingCorrection(localStorage.getItem(pendingKey), accountId) } catch { /* private mode */ }
    pendingCorrection.current = pending
    restored = withPendingCorrection(restored, pending)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLearning(restored)
    setPendingSave(pending)
    setLearningScope(storageKey)
    setResult(null)
    setMessage('')
  }, [storageKey, pendingKey, accountId, cancelVoice])

  useEffect(() => {
    let cancelled = false
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCoordinationData(previous => ({ ...previous, actionsStatus: 'loading', prsStatus: 'loading' }))
    async function loadCoordinationInputs() {
      let actions: CoordinationAction[] = []
      let actionsComplete = true
      let actionsStatus: 'ready' | 'unavailable' = 'ready'
      try {
        await connectMissionSession()
        if (!missionId) actions = []
        else {
          const fields = 'id,action_title,status,resume_note'
          // Unfinished commitments are read independently of the recent-history
          // window used for DONE context, so older open work cannot be hidden
          // behind newly updated DONE rows.
          const unfinished = await supabase.from('actions').select(fields)
            .eq('mission_id', missionId).in('status', ['TODO', 'IN_PROGRESS'])
            .order('updated_at', { ascending: false }).limit(100)
          const done = await supabase.from('actions').select(fields)
            .eq('mission_id', missionId).eq('status', 'DONE')
            .order('updated_at', { ascending: false }).limit(20)
          if (unfinished.error || done.error) throw unfinished.error ?? done.error
          actionsComplete = (unfinished.data ?? []).length < 100
          actions = [...(unfinished.data ?? []), ...(done.data ?? [])].flatMap((row: Record<string, unknown>) => typeof row.id === 'string' && typeof row.action_title === 'string' &&
            ['TODO', 'IN_PROGRESS', 'DONE'].includes(String(row.status))
            ? [{ id: row.id, title: row.action_title, status: String(row.status) as CoordinationAction['status'], resumeNote: typeof row.resume_note === 'string' ? row.resume_note : null }]
            : [])
        }
      } catch { actionsStatus = 'unavailable' }

      let prs: CoordinationPr[] = []
      let prsStatus: 'ready' | 'unavailable' = 'ready'
      let prsGeneratedAt: string | null = null
      let prsAgeHours: number | null = null
      const staleSnapshotRecords: { repository: string | null; number: number }[] = []
      let snapshotUnavailableSources: string[] = []
      try {
        // Public bridge output: PR state only, no mission identifiers. Retained
        // records from a failed poll are stale and must not read as current.
        const response = await fetch('/notes/evidence-snapshot.json', { cache: 'no-store' })
        const snapshot = await response.json() as { records?: unknown; generatedAt?: unknown; unavailableSources?: unknown }
        if (!response.ok || !Array.isArray(snapshot.records)) throw new Error('Engineering evidence unavailable')
        if (Array.isArray(snapshot.unavailableSources)) snapshotUnavailableSources = snapshot.unavailableSources.filter((value): value is string => typeof value === 'string')
        const generatedAt = typeof snapshot.generatedAt === 'string' && Number.isFinite(Date.parse(snapshot.generatedAt)) ? snapshot.generatedAt : null
        prsGeneratedAt = generatedAt
        const validStates = ['open', 'draft', 'closed', 'merged', 'unmerged']
        const mapped = snapshot.records.flatMap((raw): CoordinationPr[] => {
          if (!raw || typeof raw !== 'object') return []
          const record = raw as Record<string, unknown>
          const number = typeof record.prNumber === 'number' ? record.prNumber : /#(\d+)$/.exec(String(record.source ?? ''))?.[1]
          const n = typeof number === 'number' ? number : Number(number)
          if (!Number.isInteger(n) || n <= 0) return []
          const repository = typeof record.source === 'string' && /^github:([^#]+)#\d+$/.test(record.source) ? /^github:([^#]+)#\d+$/.exec(record.source)![1] : null
          const observedAt = typeof record.observedAt === 'string' ? record.observedAt : generatedAt
          const retainedStale = record.status === 'stale' || (repository !== null && snapshotUnavailableSources.includes(repository))
          if (retainedStale) {
            staleSnapshotRecords.push({ repository, number: n })
            return []
          }
          const state = typeof record.state === 'string' && validStates.includes(record.state)
            ? record.state as CoordinationPr['state']
            : record.kind === 'merged_pr' ? 'merged' : 'unmerged'
          return [{
            number: n, state, repository,
            ...(typeof record.claim === 'string' ? { title: record.claim.slice(0, 160) } : {}),
            ...(typeof record.url === 'string' ? { url: record.url } : {}),
            ...(typeof record.headSha === 'string' ? { headSha: record.headSha } : {}),
            ...(typeof record.mergeCommitSha === 'string' ? { mergeCommitSha: record.mergeCommitSha } : {}),
            ...(typeof record.mergedAt === 'string' ? { mergedAt: record.mergedAt } : {}),
            observation: { source: 'snapshot' as const, status: 'current' as const, retrievedAt: null, cacheAgeMs: null, observedAt },
          }]
        })
        prs = mapped.sort((a, b) => (b.mergedAt ?? '').localeCompare(a.mergedAt ?? '') || b.number - a.number).slice(0, 40)
      } catch { prsStatus = 'unavailable' }

      if (prsGeneratedAt) prsAgeHours = Math.max(0, Math.round((Date.now() - Date.parse(prsGeneratedAt)) / 36e5))
      if (!cancelled) setCoordinationData({ actions, actionsStatus, actionsComplete, prs, prsStatus, prsGeneratedAt, prsAgeHours, staleSnapshotRecords, snapshotUnavailableSources })
    }
    void loadCoordinationInputs()
    return () => { cancelled = true }
  }, [missionId, refresh])

  useEffect(() => {
    // Group explicitly named identities by canonical repository; never fetch
    // every number against the first repository mentioned.
    const grouped = new Map<string, number[]>()
    for (const reference of extractCoordinationReferences(task).prRefs) {
      if (!reference.repository) continue
      grouped.set(reference.repository, [...(grouped.get(reference.repository) ?? []), reference.number])
    }
    if (grouped.size === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFreshEvidence({ status: 'idle', source: 'snapshot', retrievedAt: null, note: '', prs: [] })
      return
    }
    let cancelled = false
    setFreshEvidence(previous => ({ ...previous, status: 'loading', note: 'Reading current GitHub PR state…' }))
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const { data } = await supabase.auth.getSession()
          const results = await Promise.all([...grouped.entries()].map(async ([repository, numbers]) => {
            const response = await fetch('/api/engineering-pr', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...(data.session?.access_token ? { Authorization: `Bearer ${data.session.access_token}` } : {}) },
              body: JSON.stringify({ repository, numbers: [...new Set(numbers)].slice(0, 10) }),
            })
            const payload = await response.json().catch(() => ({})) as { records?: Array<Record<string, unknown>>; retrievedAt?: string }
            return { repository, ok: response.ok && Array.isArray(payload.records), records: payload.records ?? [], retrievedAt: payload.retrievedAt ?? null }
          }))
          const prs: CoordinationPr[] = []
          let freshCount = 0
          let cachedCount = 0
          let failedCount = 0
          let latestRetrievedAt: string | null = null
          for (const result of results) {
            if (!result.ok) { failedCount += 1; continue }
            for (const record of result.records) {
              const number = record.number
              const status = record.status
              const state = record.state
              if (typeof number !== 'number' || (status !== 'fresh' && status !== 'cached') || (state !== 'open' && state !== 'closed' && state !== 'merged')) {
                failedCount += 1
                continue
              }
              if (status === 'fresh') freshCount += 1
              else cachedCount += 1
              const retrievedAt = typeof record.retrievedAt === 'string' ? record.retrievedAt : result.retrievedAt
              if (retrievedAt && (!latestRetrievedAt || Date.parse(retrievedAt) > Date.parse(latestRetrievedAt))) latestRetrievedAt = retrievedAt
              prs.push({
                number,
                repository: result.repository,
                state: record.draft === true && state === 'open' ? 'draft' : state,
                observation: {
                  source: status === 'fresh' ? 'fresh' : 'cached', status: 'current',
                  retrievedAt, cacheAgeMs: typeof record.cacheAgeMs === 'number' ? record.cacheAgeMs : null,
                  observedAt: typeof record.sourceUpdatedAt === 'string' ? record.sourceUpdatedAt : null,
                },
                ...(typeof record.url === 'string' ? { url: record.url } : {}),
                ...(typeof record.headSha === 'string' ? { headSha: record.headSha } : {}),
                ...(typeof record.mergeCommitSha === 'string' ? { mergeCommitSha: record.mergeCommitSha } : {}),
                ...(typeof record.sourceUpdatedAt === 'string' ? { mergedAt: record.sourceUpdatedAt } : {}),
              })
            }
          }
          const source = freshCount > 0 && cachedCount > 0 ? 'mixed' : freshCount > 0 ? 'fresh-authoritative' : cachedCount > 0 ? 'cached' : 'unavailable'
          const note = failedCount > 0
            ? 'Some referenced identities could not be read fresh or were not current; their snapshot records (if any) remain the labelled fallback.'
            : ''
          if (!cancelled) setFreshEvidence({ status: failedCount === prs.length && prs.length === 0 ? 'failed' : 'ready', source: prs.length ? source : 'unavailable', retrievedAt: latestRetrievedAt, note, prs })
        } catch {
          if (!cancelled) setFreshEvidence({
            status: 'failed', source: 'unavailable', retrievedAt: null,
            note: 'Fresh GitHub read failed; the periodic snapshot is the fallback. Absence is not established.',
            prs: [],
          })
        }
      })()
    }, 400)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [task, freshTick])

  // Freshness expires without text edits: revalidate every 60 s and on focus.
  useEffect(() => {
    const timer = window.setInterval(() => setFreshTick(value => value + 1), 60_000)
    const onFocus = () => setFreshTick(value => value + 1)
    window.addEventListener('focus', onFocus)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus) }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setFreshExpired(freshEvidence.status === 'ready' && freshEvidence.retrievedAt !== null
        ? Date.now() - Date.parse(freshEvidence.retrievedAt) > 60_000
        : false)
    }, 15_000)
    return () => window.clearInterval(timer)
  }, [freshEvidence])

  useEffect(() => {
    const refetch = () => setRefresh(value => value + 1)
    window.addEventListener('focus', refetch)
    window.addEventListener('legacy-codex-learning-changed', refetch)
    window.addEventListener('legacy-codex-action-changed', refetch)
    return () => {
      window.removeEventListener('focus', refetch)
      window.removeEventListener('legacy-codex-learning-changed', refetch)
      window.removeEventListener('legacy-codex-action-changed', refetch)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const requestGeneration = ++generation.current
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaving(false)
    setResult(null)
    setSavedContext({ scope: scopeKey, status: 'loading', lessons: [] })
    async function restore() {
      try {
        if (!accountId) throw new Error('No account')
        const { data } = await supabase.auth.getSession()
        if (!data.session || data.session.user.id !== accountId) throw new Error('Session changed')
        const pending = pendingCorrection.current
        const pendingId = pending?.accountId === accountId ? pending.id : null
        const params = new URLSearchParams()
        if (missionId) params.set('missionId', missionId)
        if (pendingId && pending) {
          params.set('correctionId', pendingId)
          params.set('correctionMissionId', pending.missionId)
        }
        const response = await fetch(`/api/task-routing${params.size ? `?${params}` : ''}`, { headers: { Authorization: `Bearer ${data.session.access_token}` }, cache: 'no-store' })
        const restored = await response.json()
        if (!response.ok || restored.userId !== accountId || restored.missionId !== missionId || !Array.isArray(restored.lessons)) throw new Error('Context unavailable')
        if (cancelled || generation.current !== requestGeneration || scopeRef.current !== scopeKey) return
        let pendingAfterRead = pendingCorrection.current
        if (pendingId && pendingAfterRead?.id === pendingId && restored.savedCorrectionId === pendingId) {
          pendingAfterRead = null
          pendingCorrection.current = null
          setPendingSave(null)
          try { if (pendingKey) localStorage.removeItem(pendingKey) } catch { /* session state is already reconciled */ }
        }
        const savedWeights = readRouteLearning(JSON.stringify(restored.weights))
        setLearning(withPendingCorrection(savedWeights, pendingAfterRead))
        setSavedContext({ scope: scopeKey, status: 'ready', lessons: restored.lessons })
      } catch {
        if (cancelled || generation.current !== requestGeneration || scopeRef.current !== scopeKey) return
        setSavedContext({ scope: scopeKey, status: 'unavailable', lessons: [] })
      }
    }
    void restore()
    return () => { cancelled = true }
  // scopeKey contains the account, exact project, revision and refresh generation.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey])

  useEffect(() => {
    if (!seed) return
    voice.cancel()
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTask(seed.task)
    setResult(null)
    setMessage('Move brought into the composer. Route it when you are ready.')
    field.current?.focus()
    field.current?.scrollIntoView({ block: 'center', behavior: motionAllowed ? 'smooth' : 'auto' })
  // Motion changes must not replace a task the person is already editing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed])

  useEffect(() => {
    const expiresAt = nextMoveContextExpiresAt(context, new Date().toISOString())
    if (expiresAt === null) return
    const timer = window.setTimeout(() => setClock(new Date().toISOString()), Math.max(0, expiresAt - Date.now()) + 20)
    return () => window.clearTimeout(timer)
  }, [context, clock])

  useEffect(() => {
    // Invalidate a prepared action whenever its task, preferences or real
    // context changes. A stale prompt must not silently become a commitment.
    onPrepare(null)
  }, [inputKey, onPrepare])

  useEffect(() => {
    if (result && result.inputKey !== inputKey) {
      // Once invalidated, an older route must not revive if text or context
      // happens to return to the earlier value.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResult(null)
      setMessage('The task or context changed. Route again before copying or saving.')
    }
  }, [inputKey, result])

  function route(chosen?: RouteLane, weights = learning) {
    voice.cancel()
    // Do not start a fresh read and immediately build the handoff from the
    // previous observation: the arriving read would invalidate the handoff we
    // just generated. Interval/focus revalidation expires observations.

    const routed = buildTaskRoute(task, effectiveContext, options, weights, chosen)
    setResult({ route: routed, inputKey: JSON.stringify([task, options, contextKey, learningScope, weights]), coordinationKey })
    setCorrection(routed.primary.key)
    setMessage('Handoff prepared below. Review it, then copy or save it.')
  }

  async function savePendingCorrection(pending: PendingRouteCorrection, localSaved: boolean) {
    const requestScope = scopeRef.current
    const requestGeneration = generation.current
    setSaving(true)
    try {
      const { data } = await supabase.auth.getSession()
      if (!data.session || data.session.user.id !== pending.accountId) throw new Error('Session changed')
      const response = await fetch('/api/task-routing', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify({ tokens: pending.tokens, lane: pending.lane, missionId: pending.missionId, idempotencyKey: pending.id }) })
      if (!response.ok) throw new Error('Correction unavailable')
      if (pendingCorrection.current?.id === pending.id) {
        pendingCorrection.current = null
        try { if (pendingKey) localStorage.removeItem(pendingKey) } catch { /* server confirmation remains authoritative */ }
        setPendingSave(null)
      }
      if (scopeRef.current !== requestScope || generation.current !== requestGeneration) return
      // Reload the durable projection and lessons together; never combine it
      // with browser weights and count the same correction twice.
      setRefresh(value => value + 1)
      setMessage('Correction saved to your account. Route again with the updated learning.')
    } catch {
      if (scopeRef.current !== requestScope || generation.current !== requestGeneration) return
      setMessage(localSaved ? 'Account save could not be confirmed. Correction is browser-only; retry uses the same write ID.' : 'Account save could not be confirmed. Correction is session-only; retry uses the same write ID.')
    } finally {
      if (scopeRef.current === requestScope && generation.current === requestGeneration) setSaving(false)
    }
  }

  async function teach() {
    if (!active || saving || effectiveContext.learningStatus === 'loading') return
    const tokens = routeTokens(task)
    if (!tokens.length) {
      setMessage('Use at least one specific word with four or more characters before teaching this route.')
      return
    }
    const key = accountId && missionId ? correctionKey(accountId, missionId, tokens, correction) : ''
    if (accountId && missionId && pendingCorrection.current && pendingCorrection.current.key !== key) {
      setMessage('One browser-only correction is still waiting for account confirmation. Retry it before teaching another lane.')
      return
    }
    const retry = Boolean(accountId && missionId && pendingCorrection.current?.key === key)
    // An idempotent account retry is one correction, including in fallback weights.
    const weights = retry ? learning : correctTaskRoute(task, correction, learning)
    setLearning(weights)
    route(correction, weights)
    if (!accountId || !missionId) {
      let localSaved = false
      try { if (storageKey && storageKey === learningScope) { localStorage.setItem(storageKey, JSON.stringify(weights)); localSaved = true } } catch { /* session fallback */ }
      setMessage(localSaved ? 'Correction learned in this browser. Choose a saved project to preserve it across devices.' : 'Correction applied for this session only.')
      return
    }
    if (!pendingCorrection.current) pendingCorrection.current = { key, id: crypto.randomUUID(), accountId, missionId, tokens, lane: correction }
    const pending = pendingCorrection.current
    setPendingSave(pending)
    let localSaved = false
    try { if (pendingKey) { localStorage.setItem(pendingKey, JSON.stringify(pending)); localSaved = true } } catch { /* session fallback */ }
    await savePendingCorrection(pending, localSaved)
  }

  async function copy(prompt: string) {
    try { await navigator.clipboard.writeText(prompt); setMessage('Handoff copied. Open it in the selected tool to begin.') }
    catch { setMessage('Clipboard unavailable. Select and copy the handoff text below.') }
  }

  async function savePreparedDirectly(draft: RoutedActionDraft) {
    if (!onSavePreparedAction || savingPrepared || savingPreparedRef.current) return
    savingPreparedRef.current = true
    setSavingPrepared(true)
    setMessage('')
    try {
      const ok = await onSavePreparedAction(draft)
      if (!ok) {
        setMessage('Could not save this handoff as your next action. Your routed prompt is still here — retry when ready.')
        return
      }
      setMessage('Saved as your next action with the prepared handoff note. External tools are not run automatically.')
      document.getElementById('saved-action')?.scrollIntoView({ block: 'start', behavior: motionAllowed ? 'smooth' : 'auto' })
    } catch {
      setMessage('Could not save this handoff as your next action. Your routed prompt is still here — retry when ready.')
    } finally {
      savingPreparedRef.current = false
      setSavingPrepared(false)
    }
  }

  return <section className="task-router" id="task-router" aria-labelledby="task-router-title">
    <div className="route-intro">
      <span className="route-eyebrow">Control panel</span>
      <h2 id="task-router-title">What should we <span>route</span> next?</h2>
      <p>Bring your own task, or route the move from Strategic Delta.</p>
      <p className="route-boundary">{effectiveContext.learningStatus === 'ready' ? 'Saved lessons and account routing corrections loaded.' : effectiveContext.learningStatus === 'loading' ? 'Reading saved lessons and routing corrections…' : 'Saved learning unavailable. Routing uses local rules; the handoff names the missing context.'}</p>
      <p className="route-boundary" role="status" aria-label="Coordination read state">{coordinationData.actionsStatus === 'loading' || coordinationData.prsStatus === 'loading'
        ? 'Reading saved commitments and engineering PR state…'
        : `Existing work read: ${coordinationData.actionsStatus === 'ready' ? 'saved commitments' : 'commitments unavailable'}, ${coordinationData.prsStatus === 'ready' ? 'engineering PR snapshot' : 'PR evidence unavailable'}.`}</p>
      {context.missionStatus === 'ready' && context.mission && <p className="route-target">For {context.mission.title} · {context.mission.state}</p>}
    </div>
    <form onSubmit={event => { event.preventDefault(); if (task.trim()) route() }}>
      <div className="route-composer" data-engaged={engaged || voice.active ? 'true' : undefined} data-motion={motionAllowed ? 'true' : 'false'} data-voice={voice.phase} onFocusCapture={() => setEngaged(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setEngaged(false) }}>
        <label className="sr-only" htmlFor="route-task">Task to route</label>
        <textarea ref={field} id="route-task" rows={4} maxLength={TASK_INPUT_LIMIT} value={task} onChange={event => { voice.cancel(); setTask(event.target.value); setMessage('') }} placeholder="Describe the real task you want to do…" onKeyDown={event => {
          if (event.key === 'Escape') voice.cancel()
          if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && task.trim()) { event.preventDefault(); route() }
        }} />
        <div className="route-composer-foot"><span>⌘ / Ctrl + Enter · {task.length.toLocaleString()} / {TASK_INPUT_LIMIT.toLocaleString()}</span><div className="route-composer-actions">
          <button className="route-mic" type="button" onClick={voice.toggle} disabled={voice.phase === 'stopping'} aria-label={voice.active ? 'Stop voice input' : 'Start voice input'} aria-pressed={voice.active} aria-describedby="route-voice-status" title="Speak your task">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6" /></svg>
          </button>
          <button className="route-primary" disabled={!task.trim()} type="submit"><span aria-hidden="true">✦</span> Route task</button>
        </div></div>
      </div>
      <p id="route-voice-status" className="route-voice-status" role="status">{voice.status || 'Speak or type your task. Voice uses your browser’s speech service.'}</p>
      <div className="route-preferences">
        <div className="route-card-heading"><h3>Preferences</h3><span>Control surface</span></div>
        <div className="route-preference-grid">
          <div>
            <label htmlFor="route-tool">Current tool</label>
            <select id="route-tool" value={options.currentTool} onChange={event => setOptions({ ...options, currentTool: event.target.value as HandoffTool })}>{HANDOFF_TOOLS.map(tool => <option key={tool}>{tool}</option>)}</select>
            <fieldset className="route-priority"><legend>Priority</legend><div>{(['speed', 'balanced', 'accuracy'] as const).map(priority => <button type="button" key={priority} aria-pressed={options.priority === priority} onClick={() => setOptions({ ...options, priority })}>{priority}</button>)}</div></fieldset>
          </div>
          <div className="route-toggles">
            <label className="route-toggle"><span><strong>Stay in my current tool</strong><small>Use it for this handoff</small></span><input type="checkbox" role="switch" checked={options.stayHere} onChange={event => setOptions({ ...options, stayHere: event.target.checked })} /><span className="route-switch" aria-hidden="true" /></label>
            <label className="route-toggle"><span><strong>Hybrid routing</strong><small>Add a useful follow-up lane</small></span><input type="checkbox" role="switch" checked={options.hybrid} onChange={event => setOptions({ ...options, hybrid: event.target.checked })} /><span className="route-switch" aria-hidden="true" /></label>
          </div>
        </div>
        <p className="route-boundary">Local rules · Handoffs only. Selecting a tool does not connect it or run your task.</p>
      </div>
    </form>
    {message && <p className="route-notice" role="status" aria-label="Routing status">{message}</p>}
    {staleCoordination && <p className="route-notice" role="alert">Operational state changed after this check. Route the task again before copying, saving or sending this handoff.</p>}
    {result && !active && <p className="route-notice" role="status">The task or context changed. Route again before copying or saving.</p>}
    {pendingSave && <div className="route-teach" aria-label="Pending routing correction">
      <div><h3>Correction waiting to sync</h3><p>The bounded route tokens and chosen lane remain in this browser; the task text was not stored.</p></div>
      <button type="button" className="route-secondary" disabled={saving} onClick={() => {
        let localSaved = false
        try { localSaved = Boolean(pendingKey && localStorage.getItem(pendingKey)) } catch { /* session-only pending correction */ }
        void savePendingCorrection(pendingSave, localSaved)
      }}>Retry account save</button>
    </div>}
    {active && <div className="route-results" ref={resultRef} tabIndex={-1}>
      <article className="route-result" aria-label="Task route">
        <div className="route-card-heading"><span className="route-badge">{active.secondary ? 'Hybrid route' : 'Single route'}</span><span>Local rules</span></div>
        <h3>{active.primary.tool}<span className="route-arrow" aria-hidden="true"> ↗</span></h3>
        <p>{active.primary.label}{active.secondary ? ` → ${active.secondary.label} · ${active.secondary.tool}` : ''}</p>
        <p className="route-boundary">{active.match === 'general' ? 'No specialist match. Clarify the deliverable first.' : active.override ? 'Your current-tool preference overrides the suggested tool.' : 'Suggested from task keywords.'} {active.learned && 'Your saved or local corrections influenced this route.'}</p>
        <section className="route-coordination" aria-label="Coordination check" role="status">
          <div className="route-card-heading"><h3>Coordination check</h3><span className="route-badge">{active.coordination.disposition.replaceAll('_', ' ')}</span></div>
          <p>{active.coordination.summary}</p>
          {active.coordination.reasons.length > 0 && <ul>
            {active.coordination.reasons.map(reason => <li key={reason.code}>{reason.text}</li>)}
          </ul>}
          {active.coordination.references.length > 0 && <p className="route-boundary">References: {active.coordination.references.map((reference, index) => (
            <span key={reference.id}>{index > 0 ? ', ' : ''}{reference.url
              ? <a href={reference.url} target="_blank" rel="noreferrer">{reference.label}</a>
              : reference.label}</span>
          ))}</p>}
          <p className="route-boundary">Parallel work: {active.coordination.parallelAllowed ? 'allowed' : 'not allowed for this reference'} · Ownership: {active.coordination.ownership.owner}{active.coordination.ownership.historical ? ' · historical' : ''} · Execution: {active.coordination.ownership.executionState} · This is advisory; it does not execute, assign or save work.</p>
          <p className="route-boundary">Completeness: {active.coordination.completeness} · Discovery: {active.coordination.discovery} · Evidence: {active.coordination.evidenceSource} · Snapshot: {active.coordination.freshness.state}{active.coordination.freshness.generatedAt ? ` (${active.coordination.freshness.generatedAt})` : ''}</p>
          {active.coordination.missing.length > 0 && <div className="route-notice" role="status">Missing context: {active.coordination.missing.join(' ')}</div>}
        </section>
        {[active.primary, ...(active.secondary ? [active.secondary] : [])].map((step, index) => <details key={step.key} className="route-handoff" open={index === 0}>
          <summary>{index ? 'Follow-up' : 'Prepared'} handoff · {step.tool}</summary>
          <pre tabIndex={0}>{step.prompt}</pre>
          <button type="button" className="route-secondary" disabled={staleCoordination} onClick={() => void copy(step.prompt)}>Copy {index ? 'follow-up' : 'handoff'}</button>
        </details>)}
        {canSave && context.mission ? <div className="flex flex-wrap gap-3">
          {onSavePreparedAction && (
            <button type="button" className="route-primary" disabled={savingPrepared || staleCoordination} onClick={() => void savePreparedDirectly({ task: active.task, note: active.note, missionId: context.mission!.id, contextKey: nextMoveContextKey(context, new Date().toISOString()) })}>
              {savingPrepared ? 'Saving next action…' : 'Save handoff as my next action'}
            </button>
          )}
          <button type="button" className={onSavePreparedAction ? 'route-secondary' : 'route-primary'} disabled={staleCoordination} onClick={() => {
            onPrepare({ task: active.task, note: active.note, missionId: context.mission!.id, contextKey: nextMoveContextKey(context, new Date().toISOString()) })
            setMessage('Handoff prepared below. Review it, then save your next action. An existing unfinished action stays in place.')
            document.getElementById('saved-action')?.scrollIntoView({ block: 'start', behavior: motionAllowed ? 'smooth' : 'auto' })
          }}>Prepare saved action</button>
        </div> : <p className="route-boundary">Choose an active mission to save this as a resumable action. You can still copy the handoff.</p>}
      </article>
      <div className="route-teach">
        <div><h3>Teach the router</h3><p>Save corrections to your account when a project is selected.</p></div>
        <label htmlFor="route-correction" className="sr-only">Correct routing lane</label>
        <select id="route-correction" value={correction} onChange={event => setCorrection(event.target.value as RouteLane)}>{ROUTE_LANES.map(lane => <option key={lane.key} value={lane.key}>{lane.label}</option>)}</select>
        <button type="button" className="route-secondary" disabled={saving || effectiveContext.learningStatus === 'loading'} onClick={() => void teach()}>Use this lane</button>
      </div>
    </div>}
  </section>
}
