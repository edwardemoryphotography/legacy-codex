'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import type { BoomerangSuggestion } from '@/lib/boomerangSuggestions'
import type { TerritoryEntity } from '@/lib/territoryEntities'
import type { Mission } from '@/types'

export interface BoomerangResult { suggestions: BoomerangSuggestion[]; dropped: number; considered: number; truncated: boolean; provider?: string; model?: string }
// What this tab was showing when the search began, so a later edit here can be
// told apart from a list that was already older than the server's.
export interface SeenItems { missions: Mission[] | null; entities: TerritoryEntity[] | null }
type State = { status: 'idle' | 'running' | 'visitor' } | { status: 'error'; error: string } | { status: 'done'; result: BoomerangResult; seen: SeenItems }

const UNFINISHED_COPY = 'The search for boomerangs did not finish. Nothing was changed. Try again.'

// One owner-gated search per tap. It never runs on its own and never writes.
export function useBoomerangFinder() {
  const [state, setState] = useState<State>({ status: 'idle' })
  const controllerRef = useRef<AbortController | null>(null)
  useEffect(() => () => controllerRef.current?.abort(), [])

  const find = useCallback(async (seen: SeenItems) => {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setState({ status: 'running' })
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/territory-boomerangs', {
        method: 'POST',
        signal: controller.signal,
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
      })
      if (controller.signal.aborted) return
      if (res.status === 403) { setState({ status: 'visitor' }); return }
      const data = await res.json()
      if (controller.signal.aborted) return
      if (res.ok && Array.isArray(data?.suggestions)) setState({ status: 'done', result: data as BoomerangResult, seen })
      else setState({ status: 'error', error: typeof data?.error === 'string' ? data.error : UNFINISHED_COPY })
    } catch {
      // Offline, or a platform error page: never show the raw browser message.
      if (!controller.signal.aborted) setState({ status: 'error', error: UNFINISHED_COPY })
    }
  }, [])

  return { state, find }
}
export type BoomerangFinder = ReturnType<typeof useBoomerangFinder>
