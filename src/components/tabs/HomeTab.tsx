'use client'

import { createPortal } from 'react-dom'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type ChangeEvent, type KeyboardEvent, type Dispatch, type SetStateAction } from 'react'
import { supabase } from '@/lib/supabase/client'
import { connectMissionSession } from '@/lib/supabase/missionSession'
import { missionsToBriefContext } from '@/lib/dailyBrief'
import { useBriefRunner } from '@/hooks/useBriefRunner'
import { useHomeAccess } from '@/hooks/useHomeAccess'
import { useMissionTerritory } from '@/hooks/useMissionTerritory'
import { useTaskVoice } from '@/hooks/useTaskVoice'
import { voiceActionTitle } from '@/lib/liveVoiceAction'
import CodexLiveVoice, { type LiveVoicePhase, type LiveVoiceSnapshot, type VoiceAnswer, type VoiceSaveResult } from '@/components/CodexLiveVoice'
import { recordPresentationTransition, transitionVoicePresentation, type VoicePresentationMode, type VoicePresentationTrigger } from '@/lib/voicePresentation'
import { OrbSlot, useOrbCognition, useOrbInteraction, useOrbPresentation } from '@/components/OrbHost'
import { BRIEF_VISITOR_COPY } from '@/components/MissionBriefPanel'
import { DEMO_LABEL, isLens, lenses, type Lens, homeMissionRoster, homeRequest, QUESTION_LIMIT, PROMPT_LIMIT, promptHelpQuestion, type HomeTool } from '@/lib/homeRequest'
import { formatFileSize, HOME_ATTACH_ACCEPT, MAX_ATTACH_BYTES, MAX_INSTRUCTION } from '@/lib/missionFiles'
import { attachmentBadgeLabel, buildAttachmentQuestionSummary, prepareAttachments, revokeAttachmentPreview, type StagedAttachment } from '@/lib/homeAttachments'
import type { TabId } from '@/types'
import { emptyHomeSession, replyDisplayMeta, type HomeReply, type HomeSession } from '@/lib/homeSession'
import { homeTakeaway } from '@/lib/homeTakeaway'
import { deriveNextAction, type NextActionReadState } from '@/lib/nextAction'
import { latestAcceptance } from '@/lib/nextActionLedger'
import styles from './HomeTab.module.css'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { activeRoutedMissionId, activeLiveEntries, hasActiveExchanges, recentConversation, withActiveLiveEntries, resumeConversation, startNewConversation } from '@/lib/homeSession'
import HomeStrategicDecision, { type HomeRouteMove } from '@/components/HomeStrategicDecision'
import TaskRouter from '@/components/TaskRouter'
import { rowToCorrection, rowToEvidence } from './MissionTab'
import HomeContinue from '@/components/HomeContinue'
import SafeMarkdown from '@/components/SafeMarkdown'
import { type HomeContinueView, activeLessonCount, deltaRowSummary, deriveHomeContinue } from '@/lib/homeContinue'
import NowCommitment from '@/components/NowCommitment'
import { orbTelemetry } from '@/lib/orbTelemetry'
import { useAppData } from '@/components/AppDataContext'

/** The Codex Glass home (Eddie's "Codex Glass Direction" board, 2026-10-30).
 *  Every control calls something real: the tools and composer run the existing
 *  owner-gated /api/brief modes over the person's saved missions, and the mic
 *  is the existing speech-recognition input. Nothing here is timed or faked. */

// Model-authored image URLs must not initiate background requests with project data.
const answerComponents = { img: ({ alt }: { alt?: string }) => <span>{alt}</span> }

type Tool = HomeTool
const TOOL_LABEL: Record<Tool, string> = { demo: DEMO_LABEL, memory: lenses.memory.label, router: lenses.router.label, inhibition: lenses.inhibition.label, brief: 'Daily Brief', triage: 'Triage', ask: 'Ask Codex', prompt: 'Prompt help' }
const MISSION_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function formatAnalyzeProvider(provider?: string, model?: string, tier?: 'routine' | 'deep'): string {
  const names: Record<string, string> = { anthropic: 'Claude', gemini: 'Gemini', openai: 'OpenAI' }
  const tierLabel = tier === 'deep' ? 'Deep' : 'Economy'
  const providerName = (provider && names[provider]) || 'Claude'
  return `${tierLabel} · ${providerName}${model ? ` · ${model}` : ''}`
}
export { promptHelpQuestion }



function ConversationPresence({ status, busy, loadError, pending, voice, live, liveMuted, reply }: { status: string; busy: boolean; loadError: string; pending: string | null; voice: { active: boolean; phase: string }; live: LiveVoicePhase; liveMuted: boolean; reply: boolean }) {
  const consulting = busy || live === 'reasoning'
  const liveCognition = live === 'interrupted'
    ? 'failed'
    : live === 'connecting'
      ? 'reconstructing'
      : live === 'reasoning'
        ? 'deriving'
        : live === 'responding'
          ? 'settled'
          : 'insufficient'
  const cognition = live !== 'idle'
    ? liveCognition
    : status === 'error' || loadError
      ? 'failed'
      : consulting
        ? 'deriving'
        : status === 'done' || reply
          ? 'settled'
          : 'insufficient'
  const interaction = (live === 'listening' && !liveMuted) || voice.phase === 'listening'
    ? 'listening'
    : live === 'responding' && !liveMuted
      ? 'speaking'
      : (live !== 'idle' && !(live === 'listening' && liveMuted) && live !== 'interrupted') || voice.active
        ? 'engaged'
        : 'ambient'
  useOrbCognition({ cognition, operation: live !== 'idle' ? null : pending, provenance: consulting ? 'model' : 'insufficient_context', recording: false })
  useOrbInteraction(interaction)
  return null
}

function AccessGate({ state, onSignIn, compact = false, signedIn = false, tester = false }: { state: ReturnType<typeof useHomeAccess>['state']; onSignIn: () => void; compact?: boolean; signedIn?: boolean; tester?: boolean }) {
  const gate = compact ? `${styles.accessGate} ${styles.accessCompact}` : styles.accessGate
  if (state === 'checking') {
    return <div className={gate} role="status"><p className={styles.eyebrow}>Account</p><h2>Checking account access…</h2><p>Holding the composer until this browser account is identified.</p></div>
  }
  if (state === 'unconfigured') {
    return <div className={gate} role="status"><p className={styles.eyebrow}>Account</p><h2>AI is not configured on this deployment.</h2><p>Your saved missions are still available in Mission.</p></div>
  }
  if (state === 'error') {
    return <div className={gate} role="alert"><p className={styles.eyebrow}>Account</p><h2>Could not check AI access.</h2><p>Your draft is still here. Try again, or open your saved work.</p><button type="button" className="glass-chip glass" onClick={() => window.location.reload()}>Check again</button></div>
  }
  if (tester) return <div className={gate} role="status"><h2>Project review access</h2><p>You can compare moves for your own mission within your invitation allowance. Conversation and voice require owner access.</p></div>
  if (signedIn) {
    // Already signed in: asking this person to sign in would be wrong. AI is
    // gated per deployment, so say that and leave their saved work in view.
    return (
      <div className={gate} role="status">
        <p className={styles.eyebrow}>Account</p>
        <h2>AI is not turned on for this account on this site.</h2>
        <p>You are signed in and your saved work is here. Asking Codex, voice and reviews are unavailable on this site.</p>
      </div>
    )
  }
  return (
    <div className={gate}>
      <p className={styles.eyebrow}>Account</p>
      <h2>This browser account cannot use AI yet.</h2>
      <p>{compact
        ? 'You can still name what matters and save your own missions privately. Already have an account? Sign in to it.'
        : 'Sign in to the account that owns these missions. Your saved work stays private to that account.'}</p>
      <button type="button" className={compact ? 'glass-chip glass' : `glass-chip glass ${styles.accessPrimary} home-access-primary`} onClick={onSignIn}>Sign in to your existing account</button>
    </div>
  )
}

export type ConversationLock = 'voice' | 'busy' | null

export default function HomeTab({ onNavigate, session, onSessionChange, variant = 'home', projectRevision = 0, onProjectChange, onSignIn, onLiveVoiceStateChange, onLiveVoiceControls, onConversationLockChange }: { onConversationLockChange?: (lock: ConversationLock) => void; projectRevision?: number; onProjectChange?: () => void; variant?: 'home' | 'mission'; onNavigate: (id: TabId) => void; session?: HomeSession; onSessionChange?: Dispatch<SetStateAction<HomeSession>>; onSignIn?: () => void; onLiveVoiceStateChange?: (snapshot: LiveVoiceSnapshot) => void; onLiveVoiceControls?: (controls: { mute: () => void; end: () => void } | null) => void }) {
  const missionView = variant === 'mission'
  const appData = useAppData()
  const [day1Help, setDay1Help] = useState(false)
  const [mobileDock, setMobileDock] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (!window.matchMedia) return
    const media = window.matchMedia('(max-width: 1023px)')
    const sync = () => setMobileDock(media.matches ? document.getElementById('now-mobile-presence') : null)
    sync()
    media.addEventListener?.('change', sync)
    return () => media.removeEventListener?.('change', sync)
  }, [])
  const [orbExpanded, setOrbExpanded] = useState(false)
  const [reviewActive, setReviewActive] = useState(false)
  // Idle Now leads with the commitment. Strategic Delta opens from its own control.
  const [deltaOpen, setDeltaOpen] = useState(false)
  const [composerFocused, setComposerFocused] = useState(false)
  const deltaFocusPending = useRef(false)
  const [decisionRevision, setDecisionRevision] = useState(0)
  const territory = useMissionTerritory({ withEvents: true, withDecisionHistory: !missionView, refreshKey: projectRevision + decisionRevision })
  const { missions, loadError, actions, actionsRead, events, eventsRead, links, linksRead, linksTruncated, evidenceRead } = territory
  const brief = useBriefRunner()
  const access = useHomeAccess()
  const name = access.name
  const requestSignIn = onSignIn ?? (() => onNavigate('controls'))
  const presentation = useOrbPresentation()
  const [local, setLocal] = useState(emptyHomeSession)
  const [livePhase, setLivePhase] = useState<LiveVoicePhase>('idle')
  const [liveSnapshot, setLiveSnapshot] = useState<LiveVoiceSnapshot>({
    active: false, phase: 'idle', transportState: 'idle', connected: false, muted: false, micState: 'unavailable', micLive: false,
    label: '', detail: '', hasProposal: false, turnCount: 0,
    retainedExchanges: 0, suppliedMessages: 0, recoveredExchanges: 0, directRecoveryAdvisorySent: false,
  })
  const [voicePresentation, setVoicePresentation] = useState<VoicePresentationMode>('inactive')
  const [isFullscreen, setIsFullscreen] = useState(false)
  const fullscreenSupported = useSyncExternalStore(
    () => () => {},
    () => typeof document !== 'undefined' && Boolean(document.fullscreenEnabled),
    () => false,
  )
  const orbSwipeOrigin = useRef<{ x: number; y: number } | null>(null)
  const liveActive = livePhase !== 'idle'
  const voiceTranscriptOpen = voicePresentation === 'transcript'

  const transitionPresentation = useCallback((trigger: VoicePresentationTrigger) => {
    setVoicePresentation(current => {
      const next = transitionVoicePresentation(current, trigger)
      if (next !== current) recordPresentationTransition(current, next, trigger)
      return next
    })
  }, [])

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  // Exit browser fullscreen cleanly when a live voice session ends.
  useEffect(() => {
    if (!liveActive && typeof document !== 'undefined' && document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {})
    }
  }, [liveActive])

  const toggleBrowserFullscreen = useCallback(() => {
    if (typeof document === 'undefined' || !document.fullscreenEnabled) return
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {})
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => {})
    }
  }, [])

  useEffect(() => {
    onLiveVoiceStateChange?.(liveSnapshot)
  }, [liveSnapshot, onLiveVoiceStateChange])
  const current = session ?? local
  const update = onSessionChange ?? setLocal
  const { text, tool, history } = current
  const conversationProject = activeRoutedMissionId(current)
  const voiceProject = conversationProject
    ? missions?.find(item => item.id === conversationProject && (item.state === 'primary' || item.state === 'secondary'))
    : undefined
  const setText = (next: SetStateAction<string>) => update(prev => ({ ...prev, text: typeof next === 'function' ? next(prev.text) : next }))
  const setTool = (next: SetStateAction<Tool | null>) => update(prev => ({ ...prev, tool: typeof next === 'function' ? next(prev.tool) : next }))
  const [sheetOpen, setSheetOpen] = useState(false)
  const [submitNotice, setSubmitNotice] = useState('')
  const [activeQuestion, setActiveQuestion] = useState('')
  const [attachments, setAttachments] = useState<StagedAttachment[]>([])
  const attachmentsRef = useRef<StagedAttachment[]>([])
  const [preparingFiles, setPreparingFiles] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [analyzeError, setAnalyzeError] = useState('')
  const [analyzeVisitor, setAnalyzeVisitor] = useState(false)
  const analyzeAbortRef = useRef<AbortController | null>(null)
  const attachGenRef = useRef(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const sending = useRef<symbol | null>(null)
  const question = useRef('')
  const routedMission = useRef<string | undefined>(undefined)
  const heroRef = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const toolSheet = useRef<HTMLDialogElement>(null)
  const seekTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (seekTimer.current) clearTimeout(seekTimer.current) }, [])
  useEffect(() => {
    attachmentsRef.current = attachments
  }, [attachments])
  useEffect(() => () => {
    analyzeAbortRef.current?.abort()
    for (const item of attachmentsRef.current) revokeAttachmentPreview(item)
  }, [])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [responseOpen, setResponseOpen] = useState(false)
  const [savingReplyAction, setSavingReplyAction] = useState(false)
  const savingReplyActionRef = useRef(false)
  const [savedReplyText, setSavedReplyText] = useState<string | null>(null)
  const [savedReplyMissionId, setSavedReplyMissionId] = useState<string | null>(null)
  const [saveReplyError, setSaveReplyError] = useState<string | null>(null)
  const [composerExpanded, setComposerExpanded] = useState(false)
  const panel = useRef<HTMLDialogElement>(null)
  const voice = useTaskVoice(text, next => setText(next.slice(0, QUESTION_LIMIT)), QUESTION_LIMIT)

  useEffect(() => {
    if (brief.status === 'done' && brief.output) {
      update(prev => ({ ...prev, reply: { ...(routedMission.current && { routedMissionId: routedMission.current }), question: question.current, text: brief.output, label: brief.outputLabel, provider: brief.providerLabel } }))
    }
  }, [brief.status, brief.output, brief.outputLabel, brief.providerLabel, update])

  // iOS can shrink BOTH innerHeight and visualViewport when its keyboard opens.
  // Comparing only those two misses the keyboard; bulky voice controls can
  // then push the focused textarea out of the constrained Home shell.
  // Compact on focus and follow visualViewport scroll as well as resize.
  useEffect(() => {
    const viewport = window.visualViewport
    const root = document.documentElement
    const field = input.current
    let unfocusedHeight = Math.max(window.innerHeight, viewport?.height ?? 0)
    if (!missionView) root.dataset.homeViewport = 'true'
    const resize = () => {
      const visibleHeight = viewport?.height ?? window.innerHeight
      const composing = document.activeElement === field
      if (!composing) unfocusedHeight = Math.max(window.innerHeight, visibleHeight)
      const keyboardOpen = composing &&
        (unfocusedHeight - visibleHeight > 80 || window.innerHeight - visibleHeight > 80)
      root.style.setProperty('--codex-viewport-height', String(visibleHeight) + 'px')
      // WKWebView can apply visualViewport.offsetTop to the fixed app shell
      // *again* after WebKit has scrolled the focused field into view. Keep the
      // shell at the layout origin; position the focused dock independently.
      root.style.setProperty('--codex-viewport-top', '0px')
      const visibleBottom = visibleHeight + (viewport?.offsetTop ?? 0)
      const keyboardInset = composing ? Math.max(0, window.innerHeight - visibleBottom) : 0
      root.style.setProperty('--codex-composer-bottom', String(keyboardInset) + 'px')
      if (composing) root.dataset.homeComposing = 'true'
      else delete root.dataset.homeComposing
      if (keyboardOpen) root.dataset.homeKeyboard = 'true'
      else delete root.dataset.homeKeyboard
    }
    resize()
    field?.addEventListener('focus', resize)
    field?.addEventListener('blur', resize)
    viewport?.addEventListener('resize', resize)
    viewport?.addEventListener('scroll', resize)
    window.addEventListener('resize', resize)
    window.addEventListener('orientationchange', resize)
    return () => {
      field?.removeEventListener('focus', resize)
      field?.removeEventListener('blur', resize)
      viewport?.removeEventListener('resize', resize)
      viewport?.removeEventListener('scroll', resize)
      window.removeEventListener('resize', resize)
      window.removeEventListener('orientationchange', resize)
      root.style.removeProperty('--codex-viewport-height')
      root.style.removeProperty('--codex-viewport-top')
      root.style.removeProperty('--codex-composer-bottom')
      delete root.dataset.homeViewport
      delete root.dataset.homeComposing
      delete root.dataset.homeKeyboard
    }
  }, [missionView])

  useEffect(() => {
    const field = input.current
    if (!field) return
    field.style.height = 'auto'
    const next = Math.max(28, Math.min(field.scrollHeight || 28, 120))
    field.style.height = `${next}px`
    setComposerExpanded(next > 34 || text.includes('\n'))
  }, [text])

  const busy = brief.status === 'running' || analyzing

  // The same conditions that disable or hide New conversation below, shared with
  // controls outside Home (Quick jump) so they cannot switch it mid-operation.
  const conversationLock: ConversationLock = liveActive ? 'voice' : busy || reviewActive ? 'busy' : null
  useEffect(() => { onConversationLockChange?.(conversationLock) }, [conversationLock, onConversationLockChange])
  useEffect(() => () => onConversationLockChange?.(null), [onConversationLockChange])


  // Native modal dialogs are promoted to the browser's top layer, outside the
  // fixed Home shell and all of its overflow/transform clipping ancestors.
  useEffect(() => {
    const dialog = toolSheet.current
    if (!dialog) return
    if (sheetOpen && !dialog.open) dialog.showModal()
    else if (!sheetOpen && dialog.open) dialog.close()
  }, [sheetOpen])

  const missionCount = missions?.length ?? 0
  // Continuity is read from actual persisted rows. A failed/pending action read
  // must never be presented as proof that there is no unfinished work.
  const primaryMission = missions?.find(mission => mission.state === 'primary') ?? null
  const savedAction = actionsRead === 'ok' && primaryMission && actions
    ? actions.find(action => action.mission_id === primaryMission.id && (action.status === 'TODO' || action.status === 'IN_PROGRESS')) ?? null
    : null
  const acceptanceRows = !missionView && linksRead === 'ok' && !linksTruncated ? links : events
  const acceptance = primaryMission && eventsRead === 'ok' ? latestAcceptance(acceptanceRows, primaryMission, territory.completed) : null
  const homeReadState: NextActionReadState =
    loadError || actionsRead === 'failed' || eventsRead === 'failed'
      ? 'error'
      : missions === null || actionsRead === 'pending' || eventsRead === 'pending'
        ? 'loading'
        : !primaryMission
          ? 'empty'
          : 'loaded'
  const homeNextActionSaved = savedAction
    ? {
        id: savedAction.id,
        missionId: savedAction.mission_id,
        title: savedAction.action_title,
        status: savedAction.status === 'IN_PROGRESS' ? 'IN_PROGRESS' as const : 'TODO' as const,
        resumeNote: savedAction.resume_note,
        updatedAt: savedAction.updated_at,
      }
    : null
  const homeNextAction = deriveNextAction({
    readState: homeReadState,
    mission: primaryMission,
    delta: null,
    acceptance,
    savedAction: homeNextActionSaved,
  })
  // Home's first answer, before anything is typed. Corrections belong to the
  // mission they were made on. Lessons are counted across the account only: a
  // lesson row's mission is where it is filed, never its historical source.
  const linksKnown = linksRead === 'ok' && !linksTruncated && Array.isArray(links)
  // The card needs the mission and its actions. The event history only adds an
  // accepted suggestion, which a saved step outranks, so a failed or pending
  // history read must not hide a mission and saved step that did load.
  const coreReadState: NextActionReadState =
    loadError || actionsRead === 'failed' ? 'error'
      : missions === null || actionsRead === 'pending' ? 'loading'
        : !primaryMission ? 'empty'
          : !savedAction && eventsRead === 'pending' ? 'loading'
            : 'loaded'
  const continueView = deriveHomeContinue({
    readState: coreReadState,
    missionCount: missions?.length ?? 0,
    mission: primaryMission,
    nextAction: coreReadState === 'loaded' && homeNextAction.readState !== 'loaded'
      ? deriveNextAction({ readState: 'loaded', mission: primaryMission, delta: null, acceptance: null, savedAction: homeNextActionSaved })
      : homeNextAction,
    acceptanceKnown: eventsRead !== 'failed',
    resumeNote: savedAction?.resume_note,
    correctionCount: linksKnown && primaryMission ? links.filter(row => row.type === 'delta_corrected' && row.mission_id === primaryMission.id).length : null,
    activeLessonCount: linksKnown ? activeLessonCount(links) : null,
  })
  // The card's button goes to the saved step itself, not just the top of
  // Mission, where the step can be a screen or more down. The saved-action
  // card loads after navigation, so look for it briefly and then stop.
  const openMission = (focusSaved = true) => {
    onNavigate('mission')
    const id = savedAction?.id
    if (!id || !focusSaved) return
    if (seekTimer.current) clearTimeout(seekTimer.current)
    let tries = 0
    const seek = () => {
      const target = document.getElementById(`saved-action-${id}`)
      if (target) {
        target.scrollIntoView({ block: 'start' })
        target.focus({ preventScroll: true })
        return
      }
      tries += 1
      if (tries < 40) seekTimer.current = setTimeout(seek, 150)
    }
    seekTimer.current = setTimeout(seek, 0)
  }
  const homeDegraded = Boolean(primaryMission && (evidenceRead === 'failed' || linksRead === 'failed' || linksTruncated || eventsRead === 'failed'))
  const completeDecision = !missionView && primaryMission && territory.accountId && homeReadState === 'loaded' &&
    evidenceRead === 'ok' && linksKnown
  const hasAttachments = attachments.length > 0
  const attachmentBytes = attachments.reduce((sum, item) => sum + item.file.size, 0)
  const attachmentsTooBig = attachmentBytes > MAX_ATTACH_BYTES
  const noTextNeeded = !hasAttachments && (tool === 'brief' || tool === 'triage') && !text.trim()
  // Prompt help spends part of the question limit on its instruction; attachment
  // instructions share /api/analyze's 400-character bound so text is never cut silently.
  const limit = hasAttachments ? MAX_INSTRUCTION : tool === 'prompt' ? PROMPT_LIMIT : QUESTION_LIMIT
  const over = hasAttachments ? text.trim().length > MAX_INSTRUCTION : !noTextNeeded && text.length > limit
  // Send and microphone remain separate controls. An unavailable submission
  // explains its reason beside the input instead of silently consuming Enter.
  const ready = access.state === 'owner' && access.configured && !reviewActive && !busy && !preparingFiles && !voice.active && !over && !attachmentsTooBig && (hasAttachments || noTextNeeded || text.trim() !== '')

  const closeTools = () => {
    setSheetOpen(false)
    if (toolSheet.current?.open) toolSheet.current.close()
  }

  const pick = (next: Tool) => {
    setTool(next)
    // Close the native modal before focusing its inert background textarea.
    // Daily Brief and Triage use saved missions and need no typed question,
    // so avoid activating the mobile virtual keyboard when they are selected.
    closeTools()
    if (next === 'ask' || next === 'prompt' || next === 'demo') {
      input.current?.focus()
    }
  }

  const openFilePicker = () => {
    closeTools()
    fileInput.current?.click()
  }

  const onFilePickerChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.currentTarget.files ? Array.from(event.currentTarget.files) : []
    // Reset value immediately so re-selecting the same file or adding more fires onChange.
    event.currentTarget.value = ''
    if (selected.length === 0) return

    const gen = ++attachGenRef.current
    setPreparingFiles(true)
    setAnalyzeError('')
    setAnalyzeVisitor(false)
    setSubmitNotice('')
    try {
      const prepared = await prepareAttachments(selected, attachmentsRef.current)
      if (gen !== attachGenRef.current) {
        for (const item of prepared.added) revokeAttachmentPreview(item)
        return
      }
      if (prepared.added.length > 0) {
        setAttachments(previous => [...previous, ...prepared.added])
        if (tool === 'brief' || tool === 'triage' || isLens(tool) || tool === 'demo') setTool(null)
      }
      if (prepared.errors.length > 0) {
        setSubmitNotice(prepared.errors.join(' '))
      }
    } finally {
      if (gen === attachGenRef.current) setPreparingFiles(false)
    }
  }

  const removeAttachment = (id: string) => {
    setAttachments(previous => {
      const target = previous.find(item => item.id === id)
      if (target) revokeAttachmentPreview(target)
      return previous.filter(item => item.id !== id)
    })
    setAnalyzeError('')
    setSubmitNotice('')
  }

  const send = async (route?: { prompt: string; missionId: string; task: string }) => {
    // A route is a separate, explicit one-turn request. It must never send
    // an unfinished draft, attachment, prior conversation or example.
    if (route && (tool || text.trim() || hasAttachments || liveActive || route.prompt.length > QUESTION_LIMIT)) return
    if (sending.current || busy || preparingFiles) return
    // One model request at a time: Enter must honour the same exclusion as the
    // disabled Send control while a move comparison is running.
    if (reviewActive) return
    if (access.state !== 'owner') {
      setSubmitNotice(access.state === 'checking'
        ? 'Checking whether this account can use AI. Your text is still here.'
        : 'AI is not enabled for this browser account. Sign in to your existing account. Your text is still here.')
      return
    }
    const projectId = route?.missionId ?? (tool === 'demo' || noTextNeeded ? undefined : conversationProject)
    if (projectId && !missions?.some(item => item.id === projectId && (item.state === 'primary' || item.state === 'secondary'))) {
      setSubmitNotice('This conversation’s mission is unavailable. Open Mission or start a new conversation. Your draft is still here.')
      return
    }
    if (voice.active) return // The visible voice status and Stop control remain available.
    if (hasAttachments) {
      if (attachmentsTooBig) {
        setSubmitNotice(`Combined attachments (${formatFileSize(attachmentBytes)}) exceed the ${formatFileSize(MAX_ATTACH_BYTES)} limit. Remove a file to send.`)
        return
      }
      if (over) {
        setSubmitNotice(`Too long to send with attachments: shorten your question to ${MAX_INSTRUCTION} characters (now ${text.trim().length}).`)
        return
      }
      const staged = attachments
      const submitted = text
      const trimmedQuestion = text.trim()
      const selectedTier = current.tier === 'deep' ? 'deep' : 'routine'
      const token = Symbol('home-analyze-request')
      const controller = new AbortController()
      sending.current = token
      analyzeAbortRef.current = controller
      input.current?.blur()
      setAnalyzing(true)
      setAnalyzeError('')
      setAnalyzeVisitor(false)
      setSubmitNotice('')
      setActiveQuestion(trimmedQuestion)
      setHistoryOpen(false)
      setResponseOpen(false)

      try {
        const formData = new FormData()
        if (trimmedQuestion) formData.append('instruction', trimmedQuestion)
        formData.append('tier', selectedTier)
        const fileMissionId = projectId ?? primaryMission?.id
        if (fileMissionId && MISSION_UUID.test(fileMissionId)) {
          formData.append('missionId', fileMissionId)
        }
        const conversationPayload = recentConversation(current)
        if (conversationPayload.length > 0) {
          formData.append('conversation', JSON.stringify(conversationPayload))
        }
        for (const item of staged) {
          formData.append('files', item.file)
        }
        const { data: { session: authSession } } = await supabase.auth.getSession()
        if (controller.signal.aborted) return
        const res = await fetch('/api/analyze', {
          method: 'POST',
          body: formData,
          signal: controller.signal,
          headers: authSession?.access_token ? { Authorization: `Bearer ${authSession.access_token}` } : {},
        })
        if (controller.signal.aborted) return
        if (res.status === 403 || res.status === 401) {
          setAnalyzeVisitor(true)
          setAnalyzeError(res.status === 403
            ? 'Analyzing files is only available on the owner account. Your files and draft are still here.'
            : 'Sign in to your existing account to analyze files. Your files and draft are still here.')
          return
        }
        const data = await res.json().catch(() => ({})) as {
          text?: string; provider?: string; model?: string; tier?: 'routine' | 'deep'; error?: string
          selection?: { rationale?: string }
        }
        if (controller.signal.aborted) return
        if (!res.ok || data.error || !data.text?.trim()) {
          throw new Error(data.error || `File analysis failed (HTTP ${res.status}). Your files and draft are still here.`)
        }
        const allImages = staged.every(item => item.kind === 'image')
        const providerName = formatAnalyzeProvider(data.provider, undefined, selectedTier).split(' · ')[1] || 'the provider'
        const replyEntry: HomeReply = {
          ...(projectId && { routedMissionId: projectId }),
          question: buildAttachmentQuestionSummary(staged, trimmedQuestion),
          text: data.text.trim(),
          label: allImages ? 'Photo analysis' : 'Attachment analysis',
          provider: formatAnalyzeProvider(data.provider, data.model, selectedTier),
          attachments: staged.map(item => ({
            name: item.originalName,
            size: item.file.size,
            note: item.transformNote,
          })),
          selectionRationale: data.selection?.rationale || 'Tier-selected model',
          processingDisclosure: `Processed once by ${providerName} for this analysis; this app stores only the analysis, not the file.`,
        }
        update(prev => ({
          ...prev,
          history: prev.reply ? [...prev.history, prev.reply].slice(-6) : prev.history,
          reply: replyEntry,
        }))
        setSavedReplyText(null)
        setSavedReplyMissionId(null)
        setSaveReplyError(null)
        const submittedIds = new Set(staged.map(item => item.id))
        setAttachments(previous => {
          for (const item of previous) {
            if (submittedIds.has(item.id)) revokeAttachmentPreview(item)
          }
          return previous.filter(item => !submittedIds.has(item.id))
        })
        setText(prevText => prevText === submitted ? '' : prevText)
        if (text === submitted) setComposerExpanded(false)
      } catch (err) {
        if (controller.signal.aborted) return
        setAnalyzeError(err instanceof Error ? err.message : 'File analysis failed. Your files and draft are still here.')
      } finally {
        if (analyzeAbortRef.current === controller) analyzeAbortRef.current = null
        if (sending.current === token) {
          sending.current = null
          setAnalyzing(false)
        }
      }
      return
    }
    if (over) { setSubmitNotice(`Too long to send: shorten it to ${limit} characters (now ${text.length}).`); return }
    if (!route && !noTextNeeded && !text.trim()) { setSubmitNotice('Type a question before sending.'); return }
    if (loadError || missions === null) { setSubmitNotice(loadError || 'Loading your missions…'); return }
    if (brief.visitor) { setSubmitNotice(BRIEF_VISITOR_COPY); return }
    if (!brief.configured) { setSubmitNotice('AI is not configured on the server yet. Your text is still here.'); return }
    if (noTextNeeded && missionCount === 0) { setSubmitNotice('Add a mission before requesting a Daily Brief or Triage. You can ask a question here without one.'); return }
    // Routine summaries concern current work. Keep parked/finished projects in
    // Mission and in explicit questions without repeatedly surfacing them in Triage.
    const scopedMissions = projectId ? missions.filter(mission => mission.id === projectId) : homeMissionRoster(noTextNeeded
      ? missions.filter(mission => ['primary', 'secondary', 'blocked'].includes(mission.state))
      : missions)
    if (noTextNeeded && scopedMissions.length === 0) {
      setSubmitNotice('No active missions to review. Open Mission to choose work to continue.')
      return
    }
    const roster = { missions: missionsToBriefContext(scopedMissions), missionIds: scopedMissions.map(m => m.id) }
    const request = homeRequest(tool, route?.prompt ?? text)
    const { label, ...payload } = request
    const submitted = text
    const token = Symbol('home-request')
    sending.current = token
    // Keep evidence and correction excerpts out of saved question history.
    const trimmedQuestion = (route?.task ?? text).trim()
    routedMission.current = projectId
    question.current = trimmedQuestion
    input.current?.blur()
    setActiveQuestion(trimmedQuestion)
    setSubmitNotice('')
    setAnalyzeError('')
    setAnalyzeVisitor(false)
    try {
      // Archive earlier exchanges on explicit routing, including their live
      // proposals. A new route cannot inherit another project's voice buffer.
      update(prev => route && hasActiveExchanges(prev)
        ? startNewConversation(prev)
        : { ...prev, history: prev.reply ? [...prev.history, prev.reply].slice(-6) : prev.history, reply: null })
      setHistoryOpen(false)
      setResponseOpen(false)
      const context = request.demo ? { missions: [] } : {
        ...roster,
        ...(request.mode === 'question' ? {
          conversation: route ? [] : recentConversation(current),
          ...(projectId ? { conversationMissionId: projectId } : primaryMission ? { conversationMissionId: primaryMission.id } : {}),
        } : {}),
      }
      const succeeded = await brief.run(request.mode, { ...payload, tier: current.tier ?? 'routine', ...context }, label)
      if (succeeded) {
        setText(current => current === submitted ? '' : current)
        if (text === submitted) setComposerExpanded(false)
        setTool(current => current === tool ? null : current)
      }
    } finally { if (sending.current === token) sending.current = null }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter while an IME (Chinese, Japanese, Korean) is composing picks a candidate; it must not send.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send() }
  }

  // Active processing always takes precedence over composer expansion and stale scroll.
  const immersive = !missionView && (liveActive || (!reviewActive && (busy || ['listening', 'thinking', 'acting'].includes(presentation.state))))
  useEffect(() => {
    if ((immersive || busy) && heroRef.current) {
      heroRef.current.scrollTop = 0
    }
  }, [immersive, busy])

  const activeProcessingLabel = analyzing
    ? (attachments.length > 0 && attachments.every(item => item.kind === 'image')
        ? (attachments.length === 1 ? 'Analyzing photo…' : `Analyzing ${attachments.length} photos…`)
        : (attachments.length === 1 ? 'Analyzing attachment…' : `Analyzing ${attachments.length || ''} attachments…`.replace('  ', ' ')))
    : brief.status === 'running'
      ? (tool === 'brief' ? 'Preparing Daily Brief…' : tool === 'triage' ? 'Triaging missions…' : 'Codex is working…')
      : ''

  const reply = current.reply
  const replyMeta = reply ? replyDisplayMeta(reply) : null
  const hasReply = Boolean(reply)
  const showQuickRows = access.state === 'owner' && !missionView && !hasReply && !immersive && !reviewActive
  const deltaCollapsed = showQuickRows && !deltaOpen

  function renderHandoff(move: HomeRouteMove) {
    if (access.state !== 'owner' || !territory.accountId || tool === 'demo') return null
    return (
      <TaskRouter
        key={JSON.stringify([territory.accountId, move.mission.id, move.task, move.status, projectRevision, decisionRevision])}
        accountId={territory.accountId} seed={null} canSave={false} onPrepare={() => {}}
        context={{
          mission: move.mission, missionStatus: 'ready',
          evidence: territory.evidence.filter(row => row.mission_id === move.mission.id).map(rowToEvidence),
          evidenceStatus: 'ready',
          corrections: links.filter(row => row.mission_id === move.mission.id && row.type === 'delta_corrected')
            .reverse().map(rowToCorrection).filter(item => item !== null),
          decision: { status: move.status, why: move.why, finishWhen: move.finishWhen },
        }}
        home={{
          task: move.task, tier: current.tier === 'deep' ? 'Deep' : 'Economy',
          enabled: Boolean(access.configured && brief.configured && !brief.visitor && !text.trim() && !tool && !hasAttachments && !preparingFiles && !voice.active),
          onRun: prompt => void send({ prompt, missionId: move.mission.id, task: move.task }),
          onReassess: () => setDecisionRevision(value => value + 1),
          onResume: () => openMission(move.mission.id === primaryMission?.id && move.task === savedAction?.action_title),
        }}
      />
    )
  }

  // Use the reviewed decision itself, including corrections and constraints.
  // Strategic Delta stays open by default when a decision is available; the
  // summary header remains available only if the user explicitly collapses it.
  function renderDelta(view: HomeContinueView, details: ReactNode) {
    if (access.state !== 'owner') return details
    return (
      <div className={styles.deltaLead}>
        {showQuickRows && deltaCollapsed && (
          <button type="button" className={styles.quickRow} data-delta-lead aria-controls="home-strategic-delta" aria-expanded={false} onClick={() => {
            deltaFocusPending.current = true
            setDeltaOpen(true)
          }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8Z" /></svg>
            <span className={styles.quickRowText}>Strategic Delta<small data-degraded={homeDegraded || continueView.status === 'error' ? 'true' : undefined}>{deltaRowSummary(view, homeDegraded)}</small></span>
            <span aria-hidden="true" className={styles.quickRowChevron}>›</span>
          </button>
        )}
        <div id="home-strategic-delta" tabIndex={-1} hidden={deltaCollapsed}>{details}</div>
      </div>
    )
  }
  const fallbackDiscoveries = {
    activeLessonCount: linksKnown ? activeLessonCount(links) : null,
    correctionCount: linksKnown && primaryMission ? links.filter(row => row.type === 'delta_corrected' && row.mission_id === primaryMission.id).length : null,
  }
  const fallbackResumption = {
    resumeNote: savedAction?.resume_note ?? null,
  }
  const homeCard = completeDecision ? <HomeStrategicDecision
    renderDecision={renderDelta}
    renderHandoff={renderHandoff}
    key={`${territory.accountId}:${primaryMission.id}:${projectRevision}:${decisionRevision}`}
    territory={territory} mission={primaryMission} saved={homeNextActionSaved} view={continueView}
    allowReview={access.configured && (access.state === 'owner' || access.tester === true)}
    tier={current.tier === 'deep' ? 'deep' : 'routine'}
    onOpen={openMission} onReviewActivity={setReviewActive} onChange={() => setDecisionRevision(value => value + 1)}
  /> : renderDelta(continueView, <HomeContinue
    view={continueView}
    name={access.state === 'owner' ? name : undefined}
    missionCount={missionCount}
    discoveries={fallbackDiscoveries}
    resumption={fallbackResumption}
    onOpenMission={() => openMission()}
    onRetry={() => setDecisionRevision(value => value + 1)}
  >
    {homeDegraded &&
      <p role="status">Showing saved context. Codex could not check the full decision history and evidence.</p>}
  </HomeContinue>)
  // Focus moves only after the card is revealed; a hidden target cannot take focus.
  useEffect(() => {
    if (deltaCollapsed || !deltaFocusPending.current) return
    deltaFocusPending.current = false
    const target = document.getElementById('home-strategic-delta')
    target?.scrollIntoView?.({ block: 'start' })
    target?.focus({ preventScroll: true })
  }, [deltaCollapsed])
  const takeawayTitle = reply ? homeTakeaway(reply.text).slice(0, 240) : ''
  // A routed reply follows the mission that won the decision, even after
  // navigation or reprioritization. An unavailable target cannot fall back.
  function replyTarget(candidate: HomeReply | null) {
    if (!candidate?.routedMissionId) return { mission: primaryMission, action: savedAction }
    const mission = missions?.find(item => item.id === candidate.routedMissionId &&
      (item.state === 'primary' || item.state === 'secondary')) ?? null
    const action = mission && actionsRead === 'ok' ? actions.find(row =>
      row.mission_id === mission.id && (row.status === 'TODO' || row.status === 'IN_PROGRESS')) ?? null : null
    return { mission, action }
  }
  const { mission: replyMission, action: replyAction } = replyTarget(reply)
  const proposedTitle = reply?.actionTitle?.trim() || takeawayTitle
  const isReplySavedAsAction = Boolean(
    reply && reply.label !== DEMO_LABEL &&
    replyMission &&
    ((replyAction && replyAction.action_title === proposedTitle) ||
     (actionsRead === 'pending' && savedReplyMissionId === replyMission.id && savedReplyText === reply.text)),
  )

  async function saveReplyAsNextAction(candidate: HomeReply | null = reply, titleOverride?: string): Promise<VoiceSaveResult> {
    const { mission: targetMission, action: targetAction } = replyTarget(candidate)
    if (!candidate || !targetMission || savingReplyAction || savingReplyActionRef.current) {
      return { ok: false, error: 'Open an active mission before saving an action.' }
    }
    if (candidate.label === DEMO_LABEL) return { ok: false, error: 'Examples cannot be saved as actions.' }
    const live = candidate.label === 'Live Codex'
    const reviewedTitle = voiceActionTitle(candidate.actionTitle)
    if (live && !reviewedTitle) return { ok: false, error: 'No proposed action to save.' }
    const title = (titleOverride?.trim() || reviewedTitle || homeTakeaway(candidate.text)).slice(0, 240)
    if (actionsRead !== 'ok') {
      const message = 'Wait for your saved actions to finish loading before saving a new one.'
      setSaveReplyError(message)
      return { ok: false, error: message }
    }
    if (targetAction && targetAction.action_title === title) {
      // Idempotent duplicate save: never overwrite status or resume_note.
      appData?.stepSaved()
      setSavedReplyText(candidate.text)
      setSavedReplyMissionId(targetMission.id)
      return { ok: true }
    }
    if (targetAction && targetAction.action_title !== title) {
      // Never silently overwrite an existing TODO or IN_PROGRESS saved action from conversation.
      const message = `“${targetAction.action_title}” is already saved for ${targetMission.title}. Open Mission to resume, complete, or explicitly replace that saved action.`
      setSaveReplyError(message)
      return {
        ok: false,
        error: message,
        conflict: { existingTitle: targetAction.action_title, missionTitle: targetMission.title },
      }
    }
    savingReplyActionRef.current = true
    setSavingReplyAction(true)
    setSaveReplyError(null)
    try {
      await connectMissionSession()
      const note = live ? null : `From ${candidate.label || 'Codex conversation'}${candidate.question ? ` (“${candidate.question}”)` : ''}:\n\n${candidate.text}`
      const fromActions = (supabase as unknown as {
        from?: (table: string) => {
          insert?: (row: Record<string, unknown>) => {
            select?: (cols: string) => { single: () => Promise<{ data: unknown; error: unknown }> }
          }
        }
      }).from?.('actions')
      if (!fromActions || typeof fromActions.insert !== 'function') throw new Error('Actions storage unavailable.')

      const insertBuilder = fromActions.insert({
        mission_id: targetMission.id,
        action_title: title,
        status: 'TODO',
        is_next_action: true,
        resume_note: note,
      })
      if (typeof insertBuilder.select === 'function') {
        const { error: writeError } = await insertBuilder.select('id').single()
        if (writeError) throw writeError
      } else {
        const { error: writeError } = await (insertBuilder as unknown as Promise<{ error: unknown }>)
        if (writeError) throw writeError
      }

      appData?.stepSaved()
      setSavedReplyText(candidate.text)
      setSavedReplyMissionId(targetMission.id)
      onProjectChange?.()
      return { ok: true }
    } catch {
      const message = 'Could not save this response as your next action. Your conversation is still here — retry when ready.'
      setSaveReplyError(message)
      return { ok: false, error: message }
    } finally {
      savingReplyActionRef.current = false
      setSavingReplyAction(false)
    }
  }

  async function saveLiveAnswer(answer: VoiceAnswer) {
    return saveReplyAsNextAction({
      ...(conversationProject && { routedMissionId: conversationProject }),
      question: answer.question,
      text: answer.text,
      label: 'Live Codex',
      provider: answer.provider,
      actionTitle: answer.actionTitle,
    })
  }

  const panelOpen = responseOpen || historyOpen
  const closePanel = () => { setResponseOpen(false); setHistoryOpen(false) }
  useEffect(() => {
    const dialog = panel.current
    if (!dialog) return
    if (panelOpen && !immersive) {
      if (!dialog.open) dialog.showModal()
    } else if (dialog.open) dialog.close()
  }, [panelOpen, immersive])
  const sendStatus = submitNotice || (analyzing ? 'Analyzing attached files…'
    : busy ? 'Sending…'
    : preparingFiles ? 'Preparing selected files…'
    : analyzeError ? analyzeError
    : attachmentsTooBig ? `Combined attachments (${formatFileSize(attachmentBytes)}) exceed the ${formatFileSize(MAX_ATTACH_BYTES)} limit. Remove a file to send.`
    : brief.visitor ? BRIEF_VISITOR_COPY
    : brief.status === 'error' ? brief.output
    : loadError ? loadError
    : missions === null ? 'Loading your missions…'
    : !brief.configured ? 'AI is not configured on the server yet.'
    : over ? (hasAttachments
        ? `Too long to send with attachments: shorten your question to ${MAX_INSTRUCTION} characters (now ${text.trim().length}).`
        : `Too long to send: shorten it to ${limit} characters (now ${text.length}).`)
    : !noTextNeeded && !hasAttachments && text.length === limit ? `Character limit reached (${limit}).`
    : '')

  const nowStage = !missionView && !hasReply && !liveActive && !immersive && !busy && !reviewActive
  const composerInUse = composerFocused || Boolean(text.trim()) || Boolean(tool) || hasAttachments || voice.active
  const orbCompact = nowStage && Boolean(mobileDock) && !orbExpanded
  const setup = missions !== null && !loadError && missionCount === 0 && access.state === 'owner'
  function tapOrb() {
    if (!setup) {
      setOrbExpanded(open => !open)
      return
    }
    setDay1Help(true)
    const title = document.getElementById('now-day1-title') as HTMLTextAreaElement | null
    const finish = document.getElementById('now-day1-finish')
    const field = title?.value.trim() ? finish : title
    field?.focus()
  }
  const orbButton = (
    <button type="button" className="now-orb-hit"
      aria-label={setup ? 'Help with this setup field' : orbExpanded ? 'Collapse the orb' : 'Expand the orb'}
      aria-expanded={setup ? undefined : orbExpanded} onClick={tapOrb}>
      <OrbSlot />
    </button>
  )

  return (
    <section
      className={`glass-home ${styles.home} ${missionView ? styles.mission : ''}`}
      data-state={presentation.state}
      data-orb-compact={orbCompact ? 'true' : undefined}
      data-now-expanded={orbExpanded ? 'true' : undefined}
      data-now-stage={nowStage ? 'true' : undefined}
      data-composer-in-use={composerInUse ? 'true' : undefined}
      data-live-voice-active={liveActive ? 'true' : undefined}
      data-live-phase={liveActive ? livePhase : undefined}
      data-voice-presentation={voicePresentation}
      data-voice-transcript={liveActive && voiceTranscriptOpen ? 'true' : undefined}
      data-immersive={immersive ? 'true' : undefined}
      data-busy={busy ? 'true' : undefined}
      data-reviewing={reviewActive ? 'true' : undefined}
      data-reply={hasReply && !liveActive ? 'true' : undefined}
      data-access-gate={access.state !== 'owner' ? 'true' : undefined}
      data-composer-expanded={composerExpanded && !busy && !immersive ? 'true' : undefined}
      data-fresh-home={deltaCollapsed && !nowStage ? 'true' : undefined}
      data-continue={!missionView && !hasReply && !liveActive ? continueView.status : undefined}
      data-next-action-state={homeNextAction.state}
      data-next-action-read={homeNextAction.readState}
      aria-label={missionView ? 'Project conversation' : 'Home'}
    >
      {orbCompact && mobileDock && createPortal(orbButton, mobileDock)}
      {access.state === 'owner' && (!missionView || busy || voice.active || liveActive) && <ConversationPresence status={analyzeError ? 'error' : brief.status} busy={busy || reviewActive} loadError={loadError} pending={reviewActive ? (current.tier === 'deep' ? 'Deep review · draft & critique' : 'Economy · single structured pass') : analyzing ? 'Analyzing attached files' : !loadError && !busy && !voice.active && !liveActive ? missions === null ? 'Reading saved missions' : actionsRead === 'pending' ? 'Reading saved actions' : null : null} voice={voice} live={livePhase} liveMuted={liveSnapshot.muted} reply={Boolean(current.reply)} />}
      <div className={styles.context} hidden={nowStage && history.length === 0 && continueView.status !== 'loading' && continueView.status !== 'error'}>
        {(missionView || hasReply) && <span>{replyMission ? `Working on: ${replyMission.title}` : 'Your conversation with Codex'}</span>}
        {/* The card's own button opens Mission, so a second control to the same
            place appears only when the card is not offering one. */}
        {(missionView || hasReply || continueView.status === 'loading') && <button type="button" className="glass-chip glass" onClick={() => onNavigate(missionView ? 'home' : 'mission')}>{missionView ? 'Back to Home' : 'Open Mission'}</button>}
        <button type="button" className={`glass-chip glass ${styles.historyBtn}`} hidden={immersive || reviewActive || (access.state !== 'owner' && history.length === 0 && !hasReply)} aria-haspopup="dialog" aria-controls="home-detail-panel" onClick={() => { setHistoryOpen(true); setResponseOpen(false) }}>History{history.length ? ` · ${history.length}` : ''}</button>
        {/* A clean start keeps the earlier conversation in History, the draft
            and attachments in the composer, and every mission, lesson and
            saved action exactly as they were. */}
        <button type="button" className={`glass-chip glass ${styles.historyBtn}`} hidden={immersive || reviewActive || showQuickRows || !hasActiveExchanges(current)} disabled={busy || liveActive}
          onClick={() => {
            brief.reset()
            update(previous => startNewConversation(previous))
            setHistoryOpen(false); setResponseOpen(false)
            setSubmitNotice('New conversation. The previous one is in History; your project context is unchanged.')
            input.current?.focus()
          }}>New conversation</button>
      </div>
      <div
        ref={heroRef}
        className="glass-hero"
        onTouchStart={event => {
          if (!liveActive || voiceTranscriptOpen) return
          const target = event.target as HTMLElement | null
          if (target?.closest('button, a, input, textarea, summary, details')) return
          const t = event.touches[0]
          if (t) orbSwipeOrigin.current = { x: t.clientX, y: t.clientY }
        }}
        onTouchEnd={event => {
          if (!liveActive || voiceTranscriptOpen || !orbSwipeOrigin.current) return
          const t = event.changedTouches[0]
          const start = orbSwipeOrigin.current
          orbSwipeOrigin.current = null
          if (!t) return
          const dx = t.clientX - start.x
          const dy = t.clientY - start.y
          if (dy > 56 && Math.abs(dy) > Math.abs(dx) * 1.4) transitionPresentation('open-transcript-swipe')
        }}
      >
        {access.state !== 'owner' ? (missionView ? <AccessGate state={access.state} onSignIn={requestSignIn} tester={access.tester} /> : <>
          <div className="glass-orb-wrap">
            {!orbCompact && orbButton}
            <span className="glass-orb-state" aria-hidden="true">
              {access.state === 'checking' ? 'Checking account access…' : orbTelemetry('idle')}
            </span>
          </div>
          {homeCard}
          <AccessGate state={access.state} onSignIn={requestSignIn} compact signedIn={access.signedIn} tester={access.tester} />
        </>) : <>
        {!missionView && liveActive && !voiceTranscriptOpen && (
          <div className={styles.immersiveTopBar}>
            <span className={styles.immersiveTopSpacer} aria-hidden="true" />
            <button
              type="button"
              className={styles.swipeTranscriptCue}
              onClick={() => transitionPresentation('open-transcript-button')}
            >
              <span className={styles.swipeCueBar} aria-hidden="true" />
              <span>
                {liveSnapshot.turnCount > 0
                  ? `Transcript · ${liveSnapshot.turnCount}`
                  : 'Transcript'}
              </span>
            </button>
            {fullscreenSupported ? (
              <button
                type="button"
                className={styles.fullscreenBtn}
                aria-pressed={isFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                onClick={toggleBrowserFullscreen}
              >
                {isFullscreen ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
                  </svg>
                )}
              </button>
            ) : (
              <span className={styles.immersiveTopSpacer} aria-hidden="true" />
            )}
          </div>
        )}
        {!missionView && <div className="glass-orb-wrap">
          {!orbCompact && orbButton}
          <span className="glass-orb-state" role={liveActive || busy ? 'status' : undefined} aria-hidden={liveActive || busy ? undefined : true}>
            {liveActive && (liveSnapshot.muted || !['listening', 'responding', 'reasoning'].includes(livePhase))
              ? (liveSnapshot.label || 'Connecting…')
              : orbTelemetry(presentation.state)}
          </span>
          {immersive && busy && !liveActive && (
            <>
              {activeProcessingLabel && <span>{activeProcessingLabel}</span>}
              {activeQuestion ? (
                <p className={styles.activeObjective}>
                  {`“${activeQuestion.length > 110 ? `${activeQuestion.slice(0, 107)}…` : activeQuestion}”`}
                </p>
              ) : !analyzing ? (
                <p className={styles.activeObjective}>
                  {tool ? TOOL_LABEL[tool] : 'Working on your request'}
                </p>
              ) : null}
              {analyzing && attachments.length > 0 && (
                <p className={styles.activeAttachmentSummary}>
                  {attachments.map(item => item.originalName).join(', ')} · {formatFileSize(attachmentBytes)}
                </p>
              )}
            </>
          )}
        </div>}
        <div className={styles.takeaway} hidden={immersive}>
          {reply ? <>
            <p className={styles.eyebrow}>
              {replyMeta?.shortTitle || 'Codex response'}
              {replyMeta?.isAttachment ? ' · Temporary (not stored)' : ''}
              {' · Excerpt'}
            </p>
            <h2 className={styles.answer}>{homeTakeaway(reply.text)}</h2>
            <div className="flex flex-wrap justify-center gap-2">
              {!missionView && <button type="button" className="glass-chip glass" onClick={() => {
                setDeltaOpen(true)
                update(previous => ({
                  ...previous, history: previous.reply ? [...previous.history, previous.reply].slice(-6) : previous.history, reply: null,
                }))
              }}>Back to my next move</button>}
              <button type="button" className={`glass-chip glass ${styles.readMore}`} aria-haspopup="dialog" aria-controls="home-detail-panel" onClick={() => { setResponseOpen(true); setHistoryOpen(false) }}>Read full answer <span aria-hidden="true">↗</span></button>
              {reply.routedMissionId && !replyMission && <p role="status">The original mission is unavailable. This reply cannot be saved to another mission.</p>}
            {reply.label !== DEMO_LABEL && replyMission && actionsRead === 'ok' && !isReplySavedAsAction && !replyAction && (reply.label !== 'Live Codex' || voiceActionTitle(reply.actionTitle)) && (
                <button
                  type="button"
                  className={`glass-chip glass ${styles.readMore}`}
                  disabled={savingReplyAction}
                  onClick={() => void saveReplyAsNextAction()}
                >
                  {savingReplyAction ? 'Saving next action…' : missionView ? 'Save response as my next action' : 'Save as my next action'}
                </button>
              )}
            </div>
            {reply.label === DEMO_LABEL && <p className="glass-note">Example only · No action created. Your next question returns to your project.</p>}
            {reply.label !== DEMO_LABEL && replyMission && replyAction && !isReplySavedAsAction && (
              <p className={`glass-note ${styles.currentAction}`} role="status" data-next-action-precedence="saved-first">
                Current saved action ({replyAction.status === 'IN_PROGRESS' ? 'In progress' : 'Saved'}): <strong><SafeMarkdown inline>{replyAction.action_title}</SafeMarkdown></strong>.{' '}
                {!missionView && (
                  <button type="button" className="underline inline-flex items-center" style={{ minHeight: 44 }} onClick={() => onNavigate('mission')}>
                    Continue in Mission
                  </button>
                )}
              </p>
            )}
            {reply.label !== DEMO_LABEL && replyMission && !replyAction && replyMission.id === primaryMission?.id && homeNextAction.state === 'accepted' && (
              <p className={`glass-note ${styles.currentAction}`} role="status" data-next-action-precedence="accepted">
                Accepted move: <strong><SafeMarkdown inline>{homeNextAction.title}</SafeMarkdown></strong>.{' '}
                {!missionView && (
                  <button type="button" className="underline inline-flex items-center" style={{ minHeight: 44 }} onClick={() => onNavigate('mission')}>
                    Open Mission
                  </button>
                )}
              </p>
            )}
            {replyMission && isReplySavedAsAction && (
              <p className="glass-note" role="status">
                Saved as your next action for <strong>{replyMission.title}</strong>.{' '}
                {!missionView && (
                  <button type="button" className="underline inline-flex items-center" style={{ minHeight: 44 }} onClick={() => onNavigate('mission')}>
                    Open in Mission
                  </button>
                )}
              </p>
            )}
            {reply.label !== DEMO_LABEL && saveReplyError && (
              <div role="alert" className="space-y-2">
                <p className="glass-note">{saveReplyError}</p>
                <button type="button" className="glass-chip glass" disabled={savingReplyAction} onClick={() => void saveReplyAsNextAction()}>
                  Retry saving next action
                </button>
              </div>
            )}
          </> : missionView ? (
            <h2 className="glass-greeting">Continue our conversation<span>What would you like to work through?</span></h2>
          ) : (
            <>
              {!missionView && !hasReply && missions !== null && !loadError && (
                <NowCommitment
                  key={primaryMission?.id ?? 'setup'}
                  mission={primaryMission}
                  action={savedAction}
                  actionsRead={actionsRead === 'ok' || actionsRead === 'failed' || actionsRead === 'pending' ? actionsRead : 'pending'}
                  missionCount={missionCount}
                  onOpenMission={() => openMission(false)}
                  onChanged={() => { setDecisionRevision(value => value + 1); appData?.bumpRevision() }}
                  day1Help={day1Help}
                />
              )}
              {nowStage && !deltaOpen && (loadError || missions === null) && (
                <p role="status">{loadError || 'Reading your saved work…'}</p>
              )}
              {nowStage && (
                <button
                  type="button"
                  className="now-secondary"
                  aria-expanded={deltaOpen}
                  aria-controls="home-strategic-delta"
                  onClick={() => setDeltaOpen(open => !open)}
                >
                  What matters now
                </button>
              )}
              {(!nowStage || deltaOpen) && homeCard}
              {showQuickRows && (!nowStage || history.length > 0) && <nav className={styles.quickRows} aria-label="Start or continue">
                <button type="button" className={styles.quickRow} disabled={busy} onClick={() => {
                  if (hasActiveExchanges(current)) {
                    brief.reset()
                    update(previous => startNewConversation(previous))
                    setSubmitNotice('New conversation. The previous one is in History; your project context is unchanged.')
                  }
                  input.current?.focus()
                }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12.5a7.5 7.5 0 0 1-11 6.6L4 20l1.1-4.3A7.5 7.5 0 1 1 20 12.5Z" /><path d="M12.5 9.5v6M9.5 12.5h6" /></svg>
                  <span>New conversation</span><span aria-hidden="true">›</span>
                </button>
                <button type="button" className={styles.quickRow} aria-haspopup="dialog" aria-controls="home-detail-panel" disabled={history.length === 0 && !reply}
                  onClick={() => { setHistoryOpen(true); setResponseOpen(false) }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="m10.5 9 4 3-4 3Z" /></svg>
                  <span>Resume previous work{history.length ? ` · ${history.length}` : ''}</span><span aria-hidden="true">›</span>
                </button>
              </nav>}
            </>
          )}
        </div>
      </>}
      </div>
      <dialog ref={panel} id="home-detail-panel" className={styles.panel} aria-labelledby="home-panel-title" onCancel={closePanel} onClose={closePanel} onClick={event => { if (event.target === event.currentTarget) closePanel() }}>
      <header className={styles.panelHeader}>
        <div className={styles.panelTitleGroup}>
          <p className={styles.eyebrow}>Legacy Codex</p>
          <h2 id="home-panel-title">{historyOpen ? 'Session history' : replyMeta?.shortTitle || 'Full answer'}</h2>
        </div>
        <button type="button" autoFocus className="glass-round glass" aria-label="Close details" onClick={closePanel}>✕</button>
      </header>
      <div className={`glass-results ${styles.panelBody}`} hidden={immersive} role="region" aria-label={historyOpen ? 'Session history' : 'Codex response'} tabIndex={0}>
        {historyOpen && <section className="glass-history">
          <h3>This session</h3>
          <p className="glass-note">Up to six recent exchanges stay in this browser tab. Only the current conversation is sent as context; continue an earlier one to bring it back. Missions, lessons and saved actions are not part of this history.</p>
          {history.length === 0 && !reply && <p>No earlier responses in this session.</p>}
          {[...history, ...(reply ? [reply] : [])].map((entry, index) => {
            const entryMeta = replyDisplayMeta(entry)
            return (
              <article className="glass-output glass" key={index}>
                <div className={styles.panelMetaRow}>
                  <span className={styles.metaBadge}>{entryMeta.shortTitle}</span>
                  {entry.provider && <span className={styles.metaText}>{entry.provider}</span>}
                  {entryMeta.isAttachment && <span className={styles.metaBadgeMuted}>Not stored</span>}
                </div>
                {entry.question && <p className="glass-output-question">{entry.question}</p>}
                <div className="glass-output-text"><ReactMarkdown remarkPlugins={[remarkGfm]} components={answerComponents}>{entry.text}</ReactMarkdown></div>
                {(entryMeta.isAttachment || entryMeta.selectionRationale || entryMeta.processingDisclosure) && (
                  <details className={styles.detailsDisclosure}>
                    <summary>Model selection &amp; file details</summary>
                    <div className={styles.detailsDisclosureBody}>
                      {entry.attachments && entry.attachments.length > 0 && (
                        <p>
                          <strong>Files:</strong>{' '}
                          {entry.attachments.map(a => `${a.name} (${formatFileSize(a.size)}${a.note ? ` · ${a.note}` : ''})`).join(', ')}
                        </p>
                      )}
                      {entryMeta.selectionRationale && <p><strong>Model selection:</strong> {entryMeta.selectionRationale}</p>}
                      <p>
                        {entryMeta.processingDisclosure || 'Analyzed once for this turn; this app stores only the analysis, not the file.'}{' '}
                        Follow-up questions use this recorded analysis, not re-read files.
                      </p>
                    </div>
                  </details>
                )}
                <p className="glass-output-meta">{entry.provider ? `${entry.provider} · ` : ''}{(entry.conversationId ?? current.conversationId) === current.conversationId ? 'Current conversation' : 'Earlier conversation · not sent as context'} · no project changes made.</p>
                {entry.conversationId && entry.conversationId !== current.conversationId &&
                  [...history, ...(reply ? [reply] : [])].map(item => item.conversationId).lastIndexOf(entry.conversationId) === index && (
                  <button type="button" className="glass-chip glass" disabled={busy || liveActive} onClick={() => {
                    brief.reset()
                    update(previous => resumeConversation(previous, entry.conversationId!))
                    closePanel()
                    input.current?.focus()
                  }}>Continue this conversation</button>
                )}
              </article>
            )
          })}
          <button type="button" className="glass-chip glass" onClick={() => onNavigate('resumption-log')}>Open Resumption Log</button>
        </section>}
        {reply && replyMeta && !historyOpen && (
          <article className="glass-output glass">
            {(reply.provider || replyMeta.isAttachment) && (
              <div className={styles.panelMetaRow}>
                {reply.provider && <span className={styles.metaText}>{reply.provider}</span>}
                {replyMeta.isAttachment && <span className={styles.metaBadgeMuted}>Temporary · not stored</span>}
              </div>
            )}
            {reply.question && <p className="glass-output-question">{reply.question}</p>}
            <div className="glass-output-text"><ReactMarkdown remarkPlugins={[remarkGfm]} components={answerComponents}>{reply.text}</ReactMarkdown></div>
            {(replyMeta.isAttachment || replyMeta.selectionRationale || replyMeta.processingDisclosure) && (
              <details className={styles.detailsDisclosure}>
                <summary>Model selection &amp; file details</summary>
                <div className={styles.detailsDisclosureBody}>
                  {reply.attachments && reply.attachments.length > 0 && (
                    <p>
                      <strong>Files:</strong>{' '}
                      {reply.attachments.map(a => `${a.name} (${formatFileSize(a.size)}${a.note ? ` · ${a.note}` : ''})`).join(', ')}
                    </p>
                  )}
                  {replyMeta.selectionRationale && <p><strong>Model selection:</strong> {replyMeta.selectionRationale}</p>}
                  <p>
                    {replyMeta.processingDisclosure || 'Analyzed once for this turn; this app stores only the analysis, not the file.'}{' '}
                    Follow-up questions use this recorded analysis, not re-read files.
                  </p>
                </div>
              </details>
            )}
            <p className="glass-output-meta">{reply.provider ? `${reply.provider} · ` : ''}Conversation context · {isReplySavedAsAction ? `saved as next action for ${replyMission?.title}.` : 'no project changes made until you save.'}</p>
          </article>
        )}
      </div>
      <footer className={styles.panelFooter}>
        <button type="button" className="glass-chip glass" onClick={() => { closePanel(); input.current?.focus() }}>Continue conversation</button>
      </footer>
      </dialog>

      <div className="glass-dock" hidden={access.state !== 'owner'}>
        {access.state === 'owner' && !immersive && !reviewActive && !hasAttachments && tool !== 'demo' && (!nowStage || composerInUse) && (
          <div className={styles.operations} role="group" aria-label="How should Codex respond?">
            {(Object.keys(lenses) as Lens[]).map(key => (
              <button key={key} type="button" data-operation={key} aria-pressed={tool === key}
                disabled={busy || preparingFiles || voice.active}
                onClick={() => {
                  setTool(tool === key ? null : key)
                  setSubmitNotice('')
                  input.current?.focus()
                }}>{lenses[key].label}</button>
            ))}
          </div>
        )}
        {isLens(tool) && !hasAttachments && !immersive && <p className={styles.operationHint} role="status">{lenses[tool].hint} This turn only.</p>}
        {busy && <div className={styles.busyDockAction}><button type="button" className="glass-chip glass" onClick={() => {
          sending.current = null
          if (analyzing) {
            analyzeAbortRef.current?.abort()
            analyzeAbortRef.current = null
            setAnalyzing(false)
            setSubmitNotice('File analysis cancelled. Your attached files and draft are still here.')
          } else {
            brief.reset()
            setSubmitNotice('Request cancelled. Your text is still here. The server may finish processing it.')
          }
        }}>Cancel request</button></div>}
        {(brief.status === 'error' || Boolean(analyzeError)) && !analyzeVisitor && <button type="button" className="glass-chip glass" onClick={() => void send()}>Try again</button>}
        {(sendStatus || voice.status) && (
          <div className={`glass glass-output ${styles.statusNoticeBox}`} style={{ marginBottom: 8, padding: '10px 12px', borderRadius: 16 }}>
            <p id="home-submit-status" className="glass-note" role="status">{sendStatus}</p>
            <p id="home-voice-status" className="glass-note" role="status">{voice.status}</p>
            {(brief.visitor || analyzeVisitor) && <button type="button" className="glass-chip glass" style={{ minHeight: 44, marginTop: 8 }} onClick={() => onNavigate('controls')}>Sign in to your existing account</button>}
          </div>
        )}
        <input
          ref={fileInput}
          type="file"
          multiple
          accept={HOME_ATTACH_ACCEPT}
          className={styles.hiddenFileInput}
          data-testid="home-attachment-input"
          aria-label="Attach files"
          tabIndex={-1}
          onChange={event => void onFilePickerChange(event)}
        />
        <dialog
          ref={toolSheet}
          className={styles.toolsDialog}
          aria-label="Codex tools"
          onCancel={() => setSheetOpen(false)}
          onClose={() => setSheetOpen(false)}
          onClick={event => { if (event.target === event.currentTarget) closeTools() }}
        >
          <div className={styles.toolsHeader}>
            <span>Codex tools</span>
            <button type="button" aria-label="Close tools" onClick={closeTools}>✕</button>
          </div>
          <div className={styles.toolsList} id="glass-tools" role="menu" aria-label="Tools">
          <button type="button" role="menuitem" onClick={() => pick('ask')}>Ask Codex</button>
          <button type="button" role="menuitem" disabled={hasAttachments || preparingFiles} onClick={() => pick('demo')}>Try an example</button>
          <button type="button" role="menuitem" onClick={() => pick('brief')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" /></svg>Daily Brief
          </button>
          <button type="button" role="menuitem" onClick={() => pick('triage')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>Triage
          </button>
          <button type="button" role="menuitem" disabled={busy || voice.active || reviewActive || preparingFiles || tool === 'demo'} onClick={openFilePicker}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>Photos, camera or files
          </button>
          <button type="button" role="menuitem" onClick={() => pick('prompt')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16l-1 4zM14 6l3 3" /></svg>Help me write a prompt
          </button>
          </div>
        </dialog>
        {hasAttachments && (
          <div className={styles.attachmentTray} data-over-limit={attachmentsTooBig ? 'true' : undefined}>
            <div className={styles.attachmentList} role="list" aria-label="Attached files">
              {attachments.map(item => (
                <div key={item.id} className={styles.attachmentChip} role="listitem">
                  {item.previewUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={item.previewUrl} alt={item.originalName} className={styles.attachmentThumb} />
                  ) : (
                    <span className={styles.attachmentBadge} aria-hidden="true">
                      {attachmentBadgeLabel(item.file, item.kind)}
                    </span>
                  )}
                  <div className={styles.attachmentInfo}>
                    <span className={styles.attachmentName} title={item.originalName}>{item.originalName}</span>
                    <span className={styles.attachmentMeta}>
                      {formatFileSize(item.file.size)}
                      {item.transformNote ? ` · ${item.transformNote}` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={styles.attachmentRemove}
                    aria-label={`Remove ${item.originalName}`}
                    disabled={busy}
                    onClick={() => removeAttachment(item.id)}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
            <div className={styles.attachmentFooter}>
              <span className={styles.attachmentSummary}>
                {attachments.length === 1 ? '1 file' : `${attachments.length} files`} · {formatFileSize(attachmentBytes)} / {formatFileSize(MAX_ATTACH_BYTES)} · Analyzed once, not stored
              </span>
              <button
                type="button"
                className={styles.attachmentAddMore}
                disabled={busy || preparingFiles || voice.active}
                onClick={openFilePicker}
              >
                + Add files
              </button>
            </div>
          </div>
        )}
        {tool && !isLens(tool) && <p className="glass-note">{tool === 'demo' ? 'One example only. No saved project context sent. The exchange stays in tab history.' : noTextNeeded ? `${TOOL_LABEL[tool]} uses saved missions. No question is needed.` : tool === 'brief' || tool === 'triage' ? 'Your typed text will be sent to Ask Codex instead.' : tool === 'prompt' ? 'Your text will be included in Prompt help.' : 'Your text will be sent to Ask Codex.'}</p>}
        {tool && !isLens(tool) && (
          <button type="button" className="glass-tool-tag" style={{ marginBottom: 8 }} aria-label={`Remove ${TOOL_LABEL[tool]}`} onClick={() => { setTool(null); setSubmitNotice(''); input.current?.focus() }}>
            <span>{TOOL_LABEL[tool]}</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        )}
        {access.state === 'checking' && <p className="glass-note" role="status">Checking account access…</p>}
        {access.state !== 'owner' && access.state !== 'checking' && (
          <p className="glass-note" role="status">
            {access.state === 'unconfigured'
              ? 'AI is not configured on the server. Your text is still here.'
              : 'This browser account cannot use AI. '}
            {access.state !== 'unconfigured' && (
              <button type="button" className="underline" style={{ minHeight: 44 }} onClick={requestSignIn}>
                Sign in to your existing account
              </button>
            )}
            {access.state !== 'unconfigured' && ' to use it. Your draft stays here.'}
          </p>
        )}
        <form className="glass-pill glass" onSubmit={event => { event.preventDefault(); void send() }}>
          <button type="button" className="glass-round glass-plus" aria-label="Open tools" aria-expanded={sheetOpen} aria-controls="glass-tools" disabled={busy || voice.active} onClick={() => setSheetOpen(open => !open)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </button>
          <textarea
            ref={input}
            rows={1}
            value={text}
            onChange={event => { const value = event.target.value; setText(value); setComposerExpanded(value.includes('\n') || value.length > 80); setSubmitNotice(''); setAnalyzeError('') }}
            onKeyDown={onKeyDown}
            onFocus={() => { setSheetOpen(false); setComposerFocused(true) }}
            onBlur={() => setComposerFocused(false)}
            placeholder={hasAttachments ? 'Add a question about your files (optional)' : noTextNeeded ? `${TOOL_LABEL[tool!]} · or type a question` : 'Ask Codex'}
            aria-label="Ask Codex"
            aria-describedby={sendStatus || voice.status ? 'home-submit-status home-voice-status' : undefined}
            autoComplete="off"
            enterKeyHint="send"
            maxLength={QUESTION_LIMIT}
          />
          <button type="button" className="glass-round glass-go" aria-label={voice.active ? 'Stop voice input' : 'Voice input'} aria-pressed={voice.active} onClick={voice.toggle} disabled={busy || voice.phase === 'stopping'}>
            {voice.active ? <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" /></svg>
              : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v3" /></svg>}
          </button>
          <button type="submit" className="glass-round glass-go" data-ready={ready ? 'true' : undefined} aria-label="Send" disabled={!ready}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
          </button>
        </form>
        <div className={`${styles.dockBar} home-dock-controls`} hidden={nowStage && !composerInUse}>
          <fieldset className={styles.modelChoice} disabled={busy || voice.active || reviewActive}>
            <legend>Intelligence</legend>
            <button type="button" aria-pressed={current.tier !== 'deep'} onClick={() => update(prev => ({ ...prev, tier: 'routine' }))}>Economy</button>
            <button type="button" aria-pressed={current.tier === 'deep'} onClick={() => update(prev => ({ ...prev, tier: 'deep' }))}>Deep</button>
          </fieldset>
          <CodexLiveVoice
            missions={conversationProject ? (voiceProject ? [voiceProject] : []) : missions ?? []}
            primaryMissionId={conversationProject ?? primaryMission?.id ?? null}
            tier={current.tier === 'deep' ? 'deep' : 'routine'}
            disabled={Boolean(conversationProject && !voiceProject) || reviewActive || busy || voice.active || missions === null || Boolean(loadError) || !brief.configured || access.state !== 'owner'}
            transcriptOpen={voiceTranscriptOpen}
            onTranscriptTransition={transitionPresentation}
            onPhaseChange={setLivePhase}
            initialEntries={activeLiveEntries(current)}
            onEntriesChange={entries => update(previous => withActiveLiveEntries(previous, entries.slice(-40)))}
            onControlsChange={onLiveVoiceControls}
            onSnapshotChange={setLiveSnapshot}
            onSaveAnswer={saveLiveAnswer}
            onOpenMission={() => onNavigate('mission')}
            canSave={Boolean(conversationProject ? voiceProject : primaryMission)}
            onAnswer={answer => {
              update(previous => ({
                ...previous,
                history: previous.reply ? [...previous.history, previous.reply].slice(-6) : previous.history,
                reply: { ...(conversationProject && { routedMissionId: conversationProject }), question: answer.question, text: answer.text, label: 'Live Codex', provider: answer.provider, actionTitle: answer.actionTitle },
              }))
              setSavedReplyText(null)
              setSavedReplyMissionId(null)
              setSaveReplyError(null)
            }}
          />
        </div>
        <p className="glass-note home-runtime-note">Continue here or in Mission. Recent conversation stays in this browser tab.</p>
      </div>
    </section>
  )
}
