'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { connectMissionSession, missionConnectionMessage } from '@/lib/supabase/missionSession'
import { rowToMission, type EvidenceRow, type MissionRow } from '@/components/tabs/MissionTab'
import type { MissionEventLite, OpenAction } from '@/lib/territory'
import type { Mission } from '@/types'
import { readCompletedActions, type CompletedAction } from '@/lib/suppliedStepConsumption'

export type ReadState = 'pending' | 'ok' | 'failed'

export interface MissionTerritory {
  accountId: string | null
  missions: Mission[] | null
  loadError: string
  actions: OpenAction[]
  actionsRead: ReadState
  events: (MissionEventLite & { id: string })[]
  eventsRead: ReadState
  evidence: (EvidenceRow & { mission_id: string })[]
  evidenceRead: ReadState
  // Lessons, retirements and corrections, read on their own so older saved
  // relationships are not pushed out by newer activity.
  links: (MissionEventLite & { id: string })[]
  linksRead: ReadState
  linksTruncated: boolean
  // The owner's own completed actions, read with events or decision history. A
  // suggested step saved and completed is not re-offered (suppliedStepConsumption).
  completed: CompletedAction[]
  completedRead: ReadState
}

// Most recent events only; older history is never needed for "last activity"
// or the latest reported capacity.
const EVENT_WINDOW = 500
const LINK_TYPES = ['delta_lesson_confirmed', 'delta_lesson_retired', 'delta_corrected']
const DECISION_TYPES = [...LINK_TYPES, 'delta_assistance_generated', 'delta_step_supplied', 'delta_accepted', 'finish_line_set']
const LINK_PAGE = 1000
const LINK_PAGES = 5

// Sends a read now. It is awaited later, so a rejection must not count as
// unhandled if an earlier read has already failed.
function start<T>(read: () => Promise<T>): Promise<T> {
  const sent = read()
  sent.catch(() => {})
  return sent
}

async function readLinks(userId: string, types: string[]): Promise<Pick<MissionTerritory, 'links' | 'linksTruncated'> | null> {
  const links: MissionTerritory['links'] = []
  for (let page = 0; page < LINK_PAGES; page += 1) {
    const res = await supabase.from('mission_events').select('id,mission_id,type,detail,created_at').eq('user_id', userId).in('type', types)
      .order('created_at', { ascending: false }).order('id').range(page * LINK_PAGE, page * LINK_PAGE + LINK_PAGE - 1)
    if (res.error) return null
    links.push(...((res.data ?? []) as MissionTerritory['links']))
    if ((res.data ?? []).length < LINK_PAGE) return { links, linksTruncated: false }
  }
  return { links, linksTruncated: true }
}

// Reads the signed-in person's own missions, their unfinished actions, and
// (optionally) recent mission events — all under RLS, all read-only. A failed
// secondary read is reported as failed, never as an empty list. The reads start
// together but are applied in order, so an accepted step is never shown as
// waiting while its completion is still loading.
export function useMissionTerritory({ withEvents = false, withDecisionHistory = false, refreshKey = 0 }: { withEvents?: boolean; withDecisionHistory?: boolean; refreshKey?: number } = {}): MissionTerritory {
  const [state, setState] = useState<MissionTerritory>({
    accountId: null, missions: null, loadError: '', actions: [], actionsRead: 'pending', events: [], eventsRead: withEvents ? 'pending' : 'ok', evidence: [], evidenceRead: withEvents ? 'pending' : 'ok', links: [], linksRead: withEvents ? 'pending' : 'ok', linksTruncated: false, completed: [], completedRead: withDecisionHistory ? 'pending' : 'ok',
  })

  useEffect(() => {
    let cancelled = false
    const patch = (next: Partial<MissionTerritory>) => { if (!cancelled) setState(prev => ({ ...prev, ...next })) }
    async function load() {
      patch({ missions: null, loadError: '', actionsRead: 'pending', ...(withEvents && { eventsRead: 'pending', linksRead: 'pending', evidenceRead: 'pending' }) })
      try {
        const user = await connectMissionSession()
        if (cancelled) return
        const missionsRead = start(async () => await supabase.from('missions').select('*').eq('user_id', user.id))
        const openRead = start(async () => await supabase.from('actions').select('id,mission_id,action_title,status,resume_note,updated_at', { count: withDecisionHistory ? 'exact' : undefined }).not('mission_id', 'is', null).neq('status', 'DONE'))
        const completedRead = withDecisionHistory || withEvents ? start(() => readCompletedActions(supabase)) : null
        const eventsRead = withEvents ? start(async () => await supabase.from('mission_events').select('id,mission_id,type,detail,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(EVENT_WINDOW)) : null
        const linksRead = withEvents ? start(() => readLinks(user.id, withDecisionHistory ? DECISION_TYPES : LINK_TYPES)) : null
        // RLS limits this to snapshots linked to the caller's own missions.
        const evidenceRead = withEvents ? start(async () => await supabase.from('evidence_snapshots').select('id,mission_id,source,kind,status,claim,observed_at,fetched_at', { count: withDecisionHistory ? 'exact' : undefined }).not('mission_id', 'is', null).order('observed_at', { ascending: false })) : null
        const { data, error } = await missionsRead
        if (error) throw error
        patch({ accountId: user.id, missions: ((data ?? []) as MissionRow[]).map(rowToMission) })
        // Reads already started together. Apply them in order so an accepted
        // step is never shown as waiting while its completion is still loading.
        const open = await openRead
        patch(open.error || (withDecisionHistory && open.count !== open.data?.length) ? { actionsRead: 'failed' } : { actions: (open.data ?? []) as OpenAction[], actionsRead: 'ok' })
        if (completedRead) {
          const completed = await completedRead
          patch(completed ? { completed, completedRead: 'ok' } : { completedRead: 'failed' })
        }
        if (!eventsRead || !linksRead || !evidenceRead) return
        const [ev, linked, snap] = await Promise.all([eventsRead, linksRead, evidenceRead])
        patch(ev.error ? { eventsRead: 'failed' } : { events: (ev.data ?? []) as MissionTerritory['events'], eventsRead: 'ok' })
        patch(linked ? { ...linked, linksRead: 'ok' } : { linksRead: 'failed' })
        const incomplete = withDecisionHistory && snap.count !== snap.data?.length
        patch(snap.error || incomplete ? { evidenceRead: 'failed' } : { evidence: (snap.data ?? []) as MissionTerritory['evidence'], evidenceRead: 'ok' })
      } catch (err) {
        patch({ loadError: missionConnectionMessage(err) })
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [withEvents, withDecisionHistory, refreshKey])

  return state
}
