'use client'

import { createContext, useCallback, useContext, useMemo, useState, useEffect, useRef, type ReactNode } from 'react'
import type { Mission } from '@/types'

export type UndoStep = { id: string; status: 'TODO' | 'IN_PROGRESS'; note: string | null; updatedAt: string }

type AppData = {
  historyFailure: string | null
  reportHistoryFailure: (id: string) => void
  committed: boolean
  stepSaved: () => void
  undoByMission: Record<string, UndoStep | null>
  rememberUndo: (missionId: string, step: UndoStep | null) => void
  noteDrafts: Record<string, string>
  setNoteDraft: (missionId: string, note: string) => void
  territoryMissions: Mission[]
  upsertMissionInTerritory: (mission: Mission) => void
  revision: number
  bumpRevision: () => void
}

const AppDataContext = createContext<AppData | null>(null)

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [undoByMission, setUndo] = useState<Record<string, UndoStep | null>>({})
  const rememberUndo = useCallback((id: string, step: UndoStep | null) => {
    setUndo(previous => ({ ...previous, [id]: step }))
  }, [])
  const [historyFailure, reportHistoryFailure] = useState<string | null>(null)
  const [committed, setCommitted] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const stepSaved = useCallback(() => {
    window.clearTimeout(timer.current)
    setCommitted(true)
    timer.current = window.setTimeout(() => setCommitted(false), 1100)
  }, [])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})
  const [territoryMissions, setTerritoryMissions] = useState<Mission[]>([])
  const [revision, setRevision] = useState(0)
  const setNoteDraft = useCallback((missionId: string, note: string) => {
    setNoteDrafts(current => current[missionId] === note ? current : { ...current, [missionId]: note })
  }, [])
  const upsertMissionInTerritory = useCallback((mission: Mission) => {
    setTerritoryMissions(current => {
      const index = current.findIndex(item => item.id === mission.id)
      if (index === -1) return [mission, ...current]
      const next = current.slice()
      next[index] = mission
      return next
    })
    setRevision(value => value + 1)
  }, [])
  const bumpRevision = useCallback(() => setRevision(value => value + 1), [])
  const value = useMemo(() => ({
    historyFailure, reportHistoryFailure, committed, stepSaved, undoByMission, rememberUndo, noteDrafts, setNoteDraft, territoryMissions, upsertMissionInTerritory, revision, bumpRevision,
  }), [historyFailure, committed, stepSaved, undoByMission, rememberUndo, noteDrafts, setNoteDraft, territoryMissions, upsertMissionInTerritory, revision, bumpRevision])
  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
}

export function useAppData() {
  return useContext(AppDataContext)
}
