// Pure, deterministic graph model for Territory's star map (positions live in
// starMap.ts). Every edge is a relationship that already exists in saved data, and carries the table and
// column it came from. No edge is inferred, and no two missions are linked:
// there is no stored, human-confirmed mission-to-mission link yet.
import { GROUP_OF_STATE, type MissionEventLite, type OpenAction, type TerritoryGroup } from './territory'
import { sortTerritoryEntities, type TerritoryEntity, type TerritorySignal } from './territoryEntities'
import { endpointNodeId, type TerritoryLink } from './territoryWorkspace'
import type { Mission, MissionState } from '@/types'

export interface EvidenceLite {
  id: string
  mission_id: string
  kind: string
  status: string
  claim: string
  observed_at: string
}

export type GraphNodeKind = 'mission' | 'action' | 'blocker' | 'lesson' | 'correction' | 'evidence' | 'project' | 'doctrine' | 'constraint'

export interface GraphNode {
  id: string
  kind: GraphNodeKind
  missionId: string
  label: string
  // Missions only: the saved state and finish line.
  state?: MissionState
  detail?: string | null
  // Territory entities only. They have no mission owner.
  entityId?: string
  signal?: TerritorySignal | null
  cluster?: string | null
}

export interface GraphEdge {
  from: string
  to: string
  label: string
  provenance: string
  kind?: 'saved' | 'relation'
}

export const PER_KIND_LIMIT = 3
const GROUP_ORDER: TerritoryGroup[] = ['active', 'paused', 'completed', 'abandoned']

function parse(detail: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(detail)
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)

export function buildTerritoryGraph(
  missions: Mission[],
  actions: OpenAction[],
  events: (MissionEventLite & { id?: string })[],
  evidence: EvidenceLite[],
  entities: TerritoryEntity[] = [],
  territoryLinks: TerritoryLink[] = [],
) {
  const ordered = [...missions].sort((a, b) =>
    GROUP_ORDER.indexOf(GROUP_OF_STATE[a.state]) - GROUP_ORDER.indexOf(GROUP_OF_STATE[b.state]) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
  const retired = new Set(events.filter(e => e.type === 'delta_lesson_retired').map(e => text(parse(e.detail)?.lessonId)).filter(Boolean))
  const nodes: GraphNode[] = []
  const edges: GraphEdge[] = []

  for (const entity of sortTerritoryEntities(entities)) {
    nodes.push({
      id: endpointNodeId('territory_node', entity.id),
      kind: entity.kind,
      missionId: '',
      entityId: entity.id,
      label: entity.label,
      detail: entity.description || null,
      signal: entity.signal,
      cluster: entity.cluster,
    })
  }

  for (const mission of ordered) {
    const own = events.filter(e => e.mission_id === mission.id)
    const children: { id: string; kind: GraphNodeKind; label: string; edge: string; provenance: string }[] = []
    const action = actions.find(a => a.mission_id === mission.id)
    if (action) children.push({ id: `action:${action.id}`, kind: 'action', label: action.action_title, edge: 'unfinished action', provenance: 'actions.mission_id' })
    if (mission.blocker?.trim()) children.push({ id: `blocker:${mission.id}`, kind: 'blocker', label: mission.blocker, edge: 'blocker', provenance: 'missions.blocker' })
    own.filter(e => e.type === 'delta_lesson_confirmed' && !(e.id && retired.has(e.id))).slice(0, PER_KIND_LIMIT).forEach((e, i) => {
      const rule = text(parse(e.detail)?.rule)
      if (rule) children.push({ id: `lesson:${e.id ?? `${mission.id}:${i}`}`, kind: 'lesson', label: rule, edge: 'confirmed lesson', provenance: 'mission_events · delta_lesson_confirmed' })
    })
    own.filter(e => e.type === 'delta_corrected').slice(0, PER_KIND_LIMIT).forEach((e, i) => {
      const reason = text(parse(e.detail)?.reason) ?? text(parse(e.detail)?.move)
      if (reason) children.push({ id: `correction:${e.id ?? `${mission.id}:${i}`}`, kind: 'correction', label: reason, edge: 'correction', provenance: 'mission_events · delta_corrected' })
    })
    evidence.filter(e => e.mission_id === mission.id).slice(0, PER_KIND_LIMIT).forEach(e =>
      children.push({ id: `evidence:${e.id}`, kind: 'evidence', label: e.claim, edge: `evidence (${e.status})`, provenance: 'evidence_snapshots.mission_id' }))
    nodes.push({ id: `mission:${mission.id}`, kind: 'mission', missionId: mission.id, label: mission.title || 'Untitled mission', state: mission.state, detail: mission.finishLine })
    for (const child of children) {
      nodes.push({ id: child.id, kind: child.kind, missionId: mission.id, label: child.label })
      edges.push({ from: `mission:${mission.id}`, to: child.id, label: child.edge, provenance: child.provenance, kind: 'saved' })
    }
  }

  const nodeIds = new Set(nodes.map(node => node.id))
  for (const link of territoryLinks) {
    const from = endpointNodeId(link.fromKind, link.fromId)
    const to = endpointNodeId(link.toKind, link.toId)
    if (!nodeIds.has(from) || !nodeIds.has(to)) continue
    edges.push({ from, to, label: link.relation, provenance: `territory_links · ${link.provenance}`, kind: 'relation' })
  }

  return { nodes, edges }
}
