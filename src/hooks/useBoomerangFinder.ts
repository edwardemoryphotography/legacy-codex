'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import type { BoomerangSuggestion } from '@/lib/boomerangSuggestions'

export interface BoomerangResult { suggestions: BoomerangSuggestion[]; dropped: number; considered: number; truncated: boolean; provider?: string; model?: string }
type State = { status: 'idle' | 'running' | 'visitor' } | { status: 'error'; error: string } | { status: 'done'; result: BoomerangResult }

// One owner-gated search per tap. It never runs on its own and never writes.
export function useBoomerangFinder() {
  const [state, setState] = useState<State>({ status: 'idle' })
  const controllerRef = useRef<AbortController | null>(null)
  useEffect(() => () => controllerRef.current?.abort(), [])

  const find = useCallback(async () => {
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
      if (!res.ok || !Array.isArray(data?.suggestions)) throw new Error(data?.error)
      setState({ status: 'done', result: data as BoomerangResult })
    } catch (err) {
      if (controller.signal.aborted) return
      setState({ status: 'error', error: (err instanceof Error && err.message) || 'The search for boomerangs did not finish. Nothing was changed.' })
    }
  }, [])

  return { state, find }
}
export type BoomerangFinder = ReturnType<typeof useBoomerangFinder>
