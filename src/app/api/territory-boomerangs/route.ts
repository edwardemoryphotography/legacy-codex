import { NextRequest, NextResponse } from 'next/server'
import { BOOMERANG_TOOL, boomerangPrompt, parseSuggestions } from '@/lib/boomerangSuggestions'
import { loadBoomerangSources, type BoomerangSources } from '@/lib/boomerangSuggestionsServer'
import { TERRITORY_BOOMERANG_SYSTEM_PROMPT } from '@/lib/cognitiveDoctrine'
import { isModelChainConfigured, runProviderChainReviewStep } from '@/lib/modelProviderChain'
import { projectUserClient } from '@/lib/projectReviewServer'
import { deltaOwner } from '@/lib/supabase/deltaAuth'

export const runtime = 'nodejs'
export const maxDuration = 60

// Owner-only and read-only. The request body is never read: saved items come
// from the caller's own RLS client, and this route writes nothing.
export async function POST(req: NextRequest) {
  // One budget for the whole request, inside maxDuration, so a slow read still
  // ends in this route's own answer.
  const deadlineAt = Date.now() + 52_000
  const owner = await deltaOwner(req)
  if ('response' in owner) return owner.response
  if (!isModelChainConfigured()) return NextResponse.json({ error: 'No model provider is configured on the server.' }, { status: 503 })

  let sources: BoomerangSources
  try {
    sources = await loadBoomerangSources(projectUserClient(owner.url, req.headers.get('Authorization') ?? ''), owner.userId, AbortSignal.timeout(8_000))
  } catch {
    console.error('/api/territory-boomerangs failed [read]')
    return NextResponse.json({ error: 'Your saved Territory could not be read, so nothing was searched. Nothing was changed.' }, { status: 503 })
  }
  const { items, links, truncated } = sources
  if (items.length < 2) return NextResponse.json({ suggestions: [], dropped: 0, considered: items.length, truncated })

  try {
    const result = await runProviderChainReviewStep({
      tier: 'routine',
      deadlineAt,
      system: TERRITORY_BOOMERANG_SYSTEM_PROMPT,
      userContent: boomerangPrompt(items, links),
      maxTokens: 8_000,
      requireToolOutput: true,
      tool: BOOMERANG_TOOL,
    })
    const { suggestions, dropped } = parseSuggestions(result.toolInput, items, links)
    console.info('Territory boomerang search', { provider: result.provider, model: result.model, shown: suggestions.length, dropped })
    return NextResponse.json({ suggestions, dropped, considered: items.length, truncated, provider: result.provider, model: result.model })
  } catch {
    console.error('/api/territory-boomerangs failed [provider]')
    return NextResponse.json({ error: 'The search for boomerangs did not finish. Nothing was changed. Try again.' }, { status: 503 })
  }
}
