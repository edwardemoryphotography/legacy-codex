'use client'

import { useState } from 'react'
import { ActionBtn, Badge, Card, FieldLabel, HelperLine, Input } from '@/components/ui'
import type { BoomerangFinder, BoomerangResult, SeenItems } from '@/hooks/useBoomerangFinder'
import type { TerritoryWorkspace } from '@/hooks/useTerritoryWorkspace'
import { entityItem, isStillSaved, missionItem, type BoomerangSuggestion, type SuggestionEnd } from '@/lib/boomerangSuggestions'
import type { TerritoryEntity } from '@/lib/territoryEntities'
import { endpointNodeId } from '@/lib/territoryWorkspace'
import type { Mission } from '@/types'

const PROVIDERS: Record<string, string> = { anthropic: 'Claude', gemini: 'Gemini', openai: 'OpenAI' }

// Model suggestions only. Nothing is saved without a tap on Save connection,
// which uses the same write as the Connections form. No ember here: ember is
// reserved for a proven boomerang, and these are unproven.
export default function BoomerangSuggestions({ finder, workspace, missions, entities }: {
  finder: BoomerangFinder
  workspace: TerritoryWorkspace
  missions: Mission[] | null
  entities: TerritoryEntity[] | null
}) {
  const { state } = finder
  // The status line stays mounted, so a screen reader announces each change.
  return (
    <>
      <div role="status">
        {state.status === 'running' && <HelperLine>Looking for shared structure in your saved items. This can take up to a minute.</HelperLine>}
        {state.status === 'error' && <HelperLine variant="error">{state.error}</HelperLine>}
        {state.status === 'done' && <HelperLine>{summary(state.result)}</HelperLine>}
      </div>
      {state.status === 'done' && <Results result={state.result} seen={state.seen} now={{ missions, entities }} workspace={workspace} />}
    </>
  )
}

function summary({ suggestions, dropped, considered }: BoomerangResult): string {
  if (suggestions.length) return `${suggestions.length} suggested. Nothing is saved until you tap Save connection.`
  if (considered < 2) return 'Save at least two missions or entities first. There is nothing to connect yet.'
  return dropped > 0 ? 'No suggestion passed the checks, so none is shown.' : 'No connection was found that your saved text supports.'
}

function Results({ result, seen, now, workspace }: { result: BoomerangResult; seen: SeenItems; now: SeenItems; workspace: TerritoryWorkspace }) {
  const { suggestions, dropped, truncated, provider, model } = result
  // Out of date only when the item changed in this tab since the search began.
  // The server's text can be newer than this tab's list, and that is not stale.
  const isCurrent = (end: SuggestionEnd) => {
    const find = ({ missions, entities }: SeenItems) => (end.kind === 'mission' ? missions : entities)?.find(item => item.id === end.id)
    const before = find(seen)
    const after = find(now)
    if (!before || before === after || !(end.kind === 'mission' ? now.missions : now.entities)) return true
    if (!after) return false
    const item = end.kind === 'mission' ? missionItem({ ...after, finish_line: (after as Mission).finishLine }) : entityItem({ ...after })
    return item.label === end.label && isStillSaved(end, item)
  }
  return (
    <section aria-label="Boomerang suggestions" className="mt-3 mb-4">
      {suggestions.map(suggestion => (
        <SuggestionCard key={suggestion.id} suggestion={suggestion} workspace={workspace} current={isCurrent(suggestion.source) && isCurrent(suggestion.target)} />
      ))}
      {suggestions.length > 0 && dropped > 0 && <HelperLine>{dropped} more left out by the checks or the limit of five.</HelperLine>}
      {truncated && <HelperLine>Only your 40 most recently updated missions and 40 most recently updated entities were searched.</HelperLine>}
      {provider && PROVIDERS[provider] && <HelperLine>Economy · {PROVIDERS[provider]}{model ? ` · ${model}` : ''}</HelperLine>}
    </section>
  )
}

function SuggestionCard({ suggestion, workspace, current }: { suggestion: BoomerangSuggestion; workspace: TerritoryWorkspace; current: boolean }) {
  const { source, target } = suggestion
  const [relation, setRelation] = useState(suggestion.relation)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const a = endpointNodeId(source.kind, source.id)
  const b = endpointNodeId(target.kind, target.id)
  // Read from the saved connections themselves, so removing one is reflected.
  const connection = workspace.links.find(link => {
    const from = endpointNodeId(link.fromKind, link.fromId)
    const to = endpointNodeId(link.toKind, link.toId)
    return (from === a && to === b) || (from === b && to === a)
  })
  const save = async () => {
    if (!relation.trim()) { setError('Name the relationship first.'); return }
    if (relation.trim().length > 80) { setError('Keep the relationship to 80 characters or fewer.'); return }
    setSaving(true)
    setError('')
    const result = await workspace.createLink({
      fromKind: source.kind, fromId: source.id, toKind: target.kind, toId: target.id,
      relation, fromLabel: source.label, toLabel: target.label,
    })
    setSaving(false)
    if (!result.ok) setError(result.error)
  }
  const inputId = `boomerang-relation-${suggestion.id}`
  return (
    <Card className="mb-3">
      <span role="status"><Badge tone={connection ? 'success' : 'muted'}>{connection ? 'Connection saved' : current ? 'Suggested, not saved' : 'Out of date'}</Badge></span>
      {!current && <HelperLine>One of these items has changed or was removed, so this no longer matches your saved text. Search again for a fresh suggestion.</HelperLine>}
      <h3 className="font-bold mt-2" style={{ overflowWrap: 'anywhere' }}>{source.label} ↔ {target.label}</h3>
      <Part label="Shared structure">{suggestion.sharedStructure}</Part>
      <Part label="Missing bridge">{suggestion.missingBridge}</Part>
      <Quote end={source} />
      <Quote end={target} />
      <Part label="What would disprove it">{suggestion.disproof}</Part>
      {!connection && current && (
        <div className="mt-3">
          <FieldLabel htmlFor={inputId}>Relationship to save</FieldLabel>
          <Input id={inputId} value={relation} onChange={setRelation} />
          <div className="mt-2">
            <ActionBtn variant="secondary" onClick={() => void save()} disabled={saving || workspace.linksRead !== 'ok'}>{saving ? 'Saving…' : 'Save connection'}</ActionBtn>
          </div>
        </div>
      )}
      <div role="alert">{error && <HelperLine variant="error">{error}</HelperLine>}</div>
    </Card>
  )
}

function Part({ label, children }: { label: string; children: string }) {
  return <p className="text-sm mt-2" style={{ overflowWrap: 'anywhere' }}><span style={{ color: 'var(--text-dim)' }}>{label}: </span>{children}</p>
}

function Quote({ end }: { end: SuggestionEnd }) {
  return <p className="text-sm mt-2" style={{ overflowWrap: 'anywhere' }}><span style={{ color: 'var(--text-dim)' }}>Saved in {end.label} ({end.field}): </span>“{end.quote}”</p>
}
