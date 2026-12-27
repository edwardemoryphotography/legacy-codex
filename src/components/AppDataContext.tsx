'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { Mission } from '@/types'

type AppData = {
  noteDrafts: Record<string, string>
  setNoteDraft: (missionId: string, note: string) => void
  territoryMissions: Mission[]
  upsertMissionInTerritory: (mission: Mission) => void
  revision: number
  bumpRevision: () => void
}

const AppDataContext = createContext<AppData | null>(null)

export function AppDataProvider({ children }: { children: ReactNode }) {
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
    noteDrafts, setNoteDraft, territoryMissions, upsertMissionInTerritory, revision, bumpRevision,
  }), [noteDrafts, setNoteDraft, territoryMissions, upsertMissionInTerritory, revision, bumpRevision])
  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
}

export function useAppData() {
  return useContext(AppDataContext)
}
