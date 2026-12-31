'use client'

import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { readableBriefText, singleMissionRequest, UNKNOWN_LINE, type BriefMode } from '@/lib/dailyBrief'
import { deriveNextAction, type AcceptanceSnapshot, type NextActionReadState } from '@/lib/nextAction'
import type { OpenAction } from '@/lib/territory'
import type { BriefRunner } from '@/hooks/useBriefRunner'
import type { ReadState } from '@/hooks/useMissionTerritory'
import type { Mission } from '@/types'
import { ActionBtn, Badge, Card, FieldLabel, HelperLine, Select, Textarea } from '@/components/ui'

type Wall = 'blocker' | 'action'

export const ACTIONS_READ_FAILED_COPY = 'Unfinished actions could not be read right now, so Architect Scan is off and Break Wall can only use saved blockers. Nothing was changed.'

// /api/brief is owner-only. A visitor's 403 is an expected boundary, not a
// failure: say so plainly, like Mission does for its owner-only review.
export const BRIEF_VISITOR_COPY = 'AI features only run on the owner account, and this browser’s account is not it, so nothing was sent. Your missions are still saved privately.'

const MODE_LABELS: Partial<Record<BriefMode, string>> = { architect: 'Architect Scan', unblock: 'Break Wall', triage: 'Triage', question: 'Ask' }

// Model calls about ONE mission. Render with key={mission.id} so the chosen
// wall and question reset with the mission; the parent resets the runner.
export default function MissionBriefPanel({ mission, action, acceptance = null, actionsRead, brief, withTriageAndAsk = false, territoryContext = false }: {
  mission: Mission
  action: OpenAction | null
  acceptance?: AcceptanceSnapshot | null
  actionsRead: ReadState
  brief: BriefRunner
  withTriageAndAsk?: boolean
  // Territory only: the server also reads this mission's saved one-hop
  // connections and the saved energy level. Brief leaves it off.
  territoryContext?: boolean
}) {
  const [wall, setWall] = useState<Wall | ''>('')
  const [question, setQuestion] = useState('')
  const briefReadState: NextActionReadState =
    actionsRead === 'failed' ? 'error' : actionsRead === 'pending' ? 'loading' : 'loaded'
  const canonicalNextAction = deriveNextAction({
    readState: briefReadState,
    mission,
    delta: null,
    acceptance,
    savedAction: action
      ? {
          id: action.id,
          missionId: action.mission_id,
          title: action.action_title,
          status: action.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'TODO',
          resumeNote: action.resume_note,
          updatedAt: action.updated_at,
        }
      : null,
  })
  const hasSavedNextAction =
    canonicalNextAction.state === 'saved' || canonicalNextAction.state === 'in_progress'
  const walls: Wall[] = [...(mission.blocker?.trim() ? ['blocker' as const] : []), ...(hasSavedNextAction ? ['action' as const] : [])]
  const chosenWall = walls.includes(wall as Wall) ? (wall as Wall) : walls[0]
  const wallText = chosenWall === 'action' ? `unfinished action: ${canonicalNextAction.title}` : `blocker: ${mission.blocker}`
  const busy = brief.status === 'running'
  const unavailable = !brief.configured || brief.visitor

  const ask = (mode: BriefMode) => {
    const label = `${MODE_LABELS[mode]} · ${mission.title || 'Untitled mission'}${mode === 'unblock' ? ` · ${wallText}` : ''}`
    const body: Record<string, unknown> = singleMissionRequest(
      mode,
      mission,
      action,
      chosenWall ?? 'blocker',
      mode === 'question' ? question.trim() : undefined,
    )
    // Ask and Triage are ordinary conversation turns; they stay on Economy
    // even if the server default ever changes. Architect/Break Wall keep
    // their existing explicit Deep default.
    if (mode === 'question' || mode === 'triage') body.tier = 'routine'
    if (territoryContext) body.territoryContext = 'mission'
    void brief.run(mode, body, label)
  }
  const thinking = (mode: BriefMode) => busy && brief.activeMode === mode

  return (
    <div data-next-action-state={canonicalNextAction.state} data-next-action-read={canonicalNextAction.readState}>
      <div className="flex flex-wrap gap-2">
        {/* An unread action list is not an empty one: Architect Scan would
            report a saved commitment as unsaved, so it waits for the read. */}
        <ActionBtn variant="secondary" onClick={() => ask('architect')} disabled={busy || unavailable || actionsRead !== 'ok'}>
          {thinking('architect') ? 'Thinking…' : 'Architect Scan'}
        </ActionBtn>
        <ActionBtn variant="secondary" onClick={() => ask('unblock')} disabled={busy || unavailable || !chosenWall || actionsRead === 'pending'}>
          {thinking('unblock') ? 'Thinking…' : 'Break Wall'}
        </ActionBtn>
        {withTriageAndAsk && (
          <ActionBtn variant="secondary" onClick={() => ask('triage')} disabled={busy || unavailable}>
            {thinking('triage') ? 'Thinking…' : 'Triage'}
          </ActionBtn>
        )}
      </div>
      {brief.visitor && <HelperLine>{BRIEF_VISITOR_COPY}</HelperLine>}
      <div className="mt-3">
        {walls.length > 1 ? (
          <>
            <FieldLabel htmlFor={`wall-${mission.id}`}>Wall to break</FieldLabel>
            <Select id={`wall-${mission.id}`} value={chosenWall} onChange={value => { brief.reset(); setWall(value as Wall) }}>
              <option value="blocker">Blocker: {mission.blocker}</option>
              <option value="action">Unfinished action: {action?.action_title}</option>
            </Select>
          </>
        ) : chosenWall ? (
          <HelperLine>Break Wall uses the saved {wallText}</HelperLine>
        ) : (
          <HelperLine>Break Wall needs a saved blocker{actionsRead === 'failed' ? '' : ' or unfinished action'} on this mission. {UNKNOWN_LINE}.</HelperLine>
        )}
        {actionsRead === 'failed' && <HelperLine variant="error">{ACTIONS_READ_FAILED_COPY}</HelperLine>}
      </div>
      {withTriageAndAsk && (
        <div className="mt-3">
          <FieldLabel htmlFor={`ask-${mission.id}`}>Ask about this mission</FieldLabel>
          <Textarea id={`ask-${mission.id}`} value={question} onChange={setQuestion} rows={2} compact placeholder="Ask about this mission…" />
          <div className="mt-2">
            <ActionBtn variant="secondary" onClick={() => ask('question')} disabled={busy || unavailable || !question.trim()}>
              {thinking('question') ? 'Thinking…' : 'Ask'}
            </ActionBtn>
          </div>
        </div>
      )}
    </div>
  )
}

export function BriefOutput({ brief }: { brief: BriefRunner }) {
  if (!brief.output) return null
  const rawLabel = brief.outputLabel?.trim() || ''
  const parts = rawLabel.split(' · ').filter(Boolean)
  const isLongComposite = parts.length > 1 && rawLabel.length > 56
  const modeLabel = parts[0] || rawLabel
  const detailLabel = parts.slice(1).join(' · ')

  return (
    <Card style={{ fontSize: '0.92rem', lineHeight: 1.6, minWidth: 0, overflow: 'hidden' }}>
      {rawLabel && (
        isLongComposite ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0, maxWidth: '100%', marginBottom: '8px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', minWidth: 0, maxWidth: '100%' }}>
              <Badge tone="muted">{modeLabel}</Badge>
              <span
                title={detailLabel}
                style={{
                  flex: '1 1 160px',
                  minWidth: 0,
                  maxWidth: '100%',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  fontSize: '0.88rem',
                  fontWeight: 600,
                  color: 'var(--text)',
                }}
              >
                {detailLabel}
              </span>
            </div>
            <details style={{ minWidth: 0, maxWidth: '100%' }}>
              <summary style={{ cursor: 'pointer', fontSize: '0.78rem', color: 'var(--teal)', fontWeight: 600 }}>
                Full mission title
              </summary>
              <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--text-soft)', overflowWrap: 'anywhere' }}>
                {detailLabel}
              </p>
            </details>
          </div>
        ) : (
          <div style={{ marginBottom: '6px', minWidth: 0, maxWidth: '100%' }}>
            <Badge tone="muted" wrap>{rawLabel}</Badge>
          </div>
        )
      )}
      {brief.providerLabel && (
        <p style={{ margin: '0 0 10px', fontSize: '0.82rem', color: 'var(--text-soft)', minWidth: 0, overflowWrap: 'anywhere' }}>
          {brief.providerLabel}
        </p>
      )}
      <div className="codex-markdown keep-lines" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{readableBriefText(brief.output)}</ReactMarkdown>
      </div>
    </Card>
  )
}
