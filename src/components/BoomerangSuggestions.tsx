'use client'

import { useState } from 'react'
import { ActionBtn, Badge, Card, FieldLabel, HelperLine, Input } from '@/components/ui'
import type { BoomerangFinder } from '@/hooks/useBoomerangFinder'
import type { TerritoryWorkspace } from '@/hooks/useTerritoryWorkspace'
import type { BoomerangSuggestion, SuggestionEnd } from '@/lib/boomerangSuggestions'
import { endpointNodeId } from '@/lib/territoryWorkspace'

const PROVIDERS: Record<string, string> = { anthropic: 'Claude', gemini: 'Gemini', openai: 'OpenAI' }

// Model suggestions only. Nothing is saved without a tap on Save connection,
// which uses the same write as the Connections form. No ember here: ember is
// reserved for a proven boomerang, and these are unproven.
export default function BoomerangSuggestions({ finder, workspace }: { finder: BoomerangFinder; workspace: TerritoryWorkspace }) {
  const { state } = finder
  if (state.status === 'running') return <HelperLine>Looking for shared structure in your saved items. This can take up to a minute.</HelperLine>
  if (state.status === 'error') return <HelperLine variant="error">{state.error}</HelperLine>
  if (state.status !== 'done') return null
  const { suggestions, dropped, considered, truncated, provider, model } = state.result
  return (
    <section aria-label="Boomerang suggestions" className="mb-4">
      {suggestions.length === 0 && (
        <HelperLine>
          {considered < 2 ? 'Save at least two missions or entities first. There is nothing to connect yet.'
            : dropped > 0 ? 'No suggestion could be backed by your saved text, so none is shown.'
              : 'No connection was found that your saved text supports.'}
        </HelperLine>
      )}
      {suggestions.map(suggestion => <SuggestionCard key={suggestion.id} suggestion={suggestion} workspace={workspace} />)}
      {suggestions.length > 0 && dropped > 0 && <HelperLine>{dropped} more left out: not backed by two saved items, already connected, or over the limit.</HelperLine>}
      {truncated && <HelperLine>Only your 40 most recently updated missions and 40 most recently updated entities were searched.</HelperLine>}
      {provider && PROVIDERS[provider] && <HelperLine>Economy · {PROVIDERS[provider]}{model ? ` · ${model}` : ''}</HelperLine>}
    </section>
  )
}

function SuggestionCard({ suggestion, workspace }: { suggestion: BoomerangSuggestion; workspace: TerritoryWorkspace }) {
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
      <Badge tone={connection ? 'success' : 'muted'}>{connection ? 'Connection saved' : 'Suggested, not saved'}</Badge>
      <h3 className="font-bold mt-2" style={{ overflowWrap: 'anywhere' }}>{source.label} ↔ {target.label}</h3>
      <Part label="Shared structure">{suggestion.sharedStructure}</Part>
      <Part label="Missing bridge">{suggestion.missingBridge}</Part>
      <Quote end={source} />
      <Quote end={target} />
      <Part label="What would disprove it">{suggestion.disproof}</Part>
      {!connection && (
        <div className="mt-3">
          <FieldLabel htmlFor={inputId}>Relationship to save</FieldLabel>
          <Input id={inputId} value={relation} onChange={setRelation} />
          <div className="mt-2">
            <ActionBtn variant="secondary" onClick={() => void save()} disabled={saving || workspace.linksRead !== 'ok'}>{saving ? 'Saving…' : 'Save connection'}</ActionBtn>
          </div>
        </div>
      )}
      {error && <HelperLine variant="error">{error}</HelperLine>}
    </Card>
  )
}

function Part({ label, children }: { label: string; children: string }) {
  return <p className="text-sm mt-2" style={{ overflowWrap: 'anywhere' }}><span style={{ color: 'var(--text-dim)' }}>{label}: </span>{children}</p>
}

function Quote({ end }: { end: SuggestionEnd }) {
  return <p className="text-sm mt-2" style={{ overflowWrap: 'anywhere' }}><span style={{ color: 'var(--text-dim)' }}>Saved in {end.label} ({end.field}): </span>“{end.quote}”</p>
}
