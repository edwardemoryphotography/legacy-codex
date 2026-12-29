// Territory's star map. Every star is a saved record or a public casebook
// lesson, and every line is a relationship that already exists in one of them.
// Nothing is inferred here: the casebook has no saved link to anyone's own
// missions, so the two are laid out side by side and never joined.
import { BOOMERANG_CASES, type BoomerangCase } from './boomerangCasebook'
import { GROUP_OF_STATE } from './territory'
import { TERRITORY_SIGNAL_LABELS } from './territoryEntities'
import type { GraphEdge, GraphNode, GraphNodeKind } from './territoryGraph'

export type StarKind = GraphNodeKind | 'casebook' | 'record' | 'casebook-lesson'
export interface Star {
  id: string
  kind: StarKind
  group: 'saved' | 'casebook'
  name: string
  note: string
  /** Named in the overview when there is room. The rest are named on tap. */
  major: boolean
  missionId?: string
  entityId?: string
  quiet?: boolean
}
export interface StarLine { from: string; to: string; why: string; source: string }
export interface StarSky { stars: Star[]; lines: StarLine[] }
export interface Point { x: number; y: number }

export const STAR_KIND_LABELS: Record<StarKind, string> = {
  mission: 'Mission', action: 'Unfinished action', blocker: 'Blocker', lesson: 'Confirmed lesson', correction: 'Correction', evidence: 'Evidence',
  project: 'Project', doctrine: 'Doctrine', constraint: 'Constraint',
  casebook: 'Codex’s own lessons', record: 'Where lessons came from', 'casebook-lesson': 'Casebook lesson',
}

const MAJOR = new Set<GraphNodeKind>(['mission', 'project', 'doctrine', 'constraint'])
const UNKNOWN = 'Unknown: nothing saved yet'

export function savedSky(graph: { nodes: GraphNode[]; edges: GraphEdge[] }): StarSky {
  return {
    stars: graph.nodes.map(node => ({
      id: node.id,
      kind: node.kind,
      group: 'saved' as const,
      name: node.label,
      note: node.kind === 'mission' ? `Saved as ${node.state}. Done when: ${node.detail || UNKNOWN}`
        : node.entityId ? [node.detail || UNKNOWN, node.signal && `Signal: ${TERRITORY_SIGNAL_LABELS[node.signal]}.`, node.cluster && `Cluster: ${node.cluster}.`].filter(Boolean).join(' ') : '',
      major: MAJOR.has(node.kind),
      missionId: node.missionId || undefined,
      entityId: node.entityId,
      quiet: node.state ? GROUP_OF_STATE[node.state] !== 'active' : undefined,
    })),
    lines: graph.edges.map(edge => ({ from: edge.from, to: edge.to, why: edge.label, source: edge.provenance })),
  }
}

// Plain names for the records the casebook cites. Matched on the citation
// itself, so a record without a name here still appears under its own label.
const RECORD_NAMES: [match: string, name: string][] = [
  ['GOOSE-COOKBOOK.md', 'Goose Cookbook'],
  ['Nov 2–3, 2025 owner session archive', 'First sessions, November 2025'],
  ['builder-continuity-2026-10-31.md', 'Builder check, October 31'],
  ['Aug 9, 2026 origin conversation', 'August 9 conversation'],
  ['nextaction-contract-2026-11-03.md', 'Next-step rules, November 3'],
  ['structural-transfer-2026-10-16.md', 'Transfer check, October 16'],
  ['Oct 7, 2026 MasterChef account', 'MasterChef account, October 7'],
  ['docs/architecture/data-ownership.md', 'Where each fact lives'],
  ['/pull/122', 'The three-page assignment, change 122'],
]
const recordName = (source: { url?: string; label: string }) => {
  const key = `${source.url ?? ''} ${source.label}`
  const pull = /\/pull\/(\d+)$/.exec(source.url ?? '')
  return RECORD_NAMES.find(([match]) => key.includes(match))?.[1] ?? (pull ? `Change ${pull[1]}` : source.label)
}

export function casebookSky(cases: readonly BoomerangCase[] = BOOMERANG_CASES): StarSky {
  const records = new Map<string, { name: string; lessons: Set<string> }>()
  for (const item of cases) for (const source of item.sources) {
    const key = source.url ?? source.label
    const record = records.get(key) ?? { name: recordName(source), lessons: new Set<string>() }
    record.lessons.add(item.id)
    records.set(key, record)
  }
  // A record only one lesson cites connects nothing, so it is not a star.
  const shared = [...records].filter(([, record]) => record.lessons.size > 1)
  const root: Star = {
    id: 'casebook', kind: 'casebook', group: 'casebook', name: 'Boomerang Casebook', major: true,
    note: `${cases.length} lessons Codex kept from its own history. None is proven to carry over on its own yet.`,
  }
  const lines: StarLine[] = shared.map(([key]) => ({ from: `record:${key}`, to: root.id, why: 'cited in the casebook', source: 'Boomerang Casebook' }))
  for (const item of cases) {
    const cited = shared.filter(([, record]) => record.lessons.has(item.id))
    for (const [key] of cited) lines.push({ from: `case:${item.id}`, to: `record:${key}`, why: 'the lesson cites this record', source: item.id })
    if (cited.length === 0) lines.push({ from: `case:${item.id}`, to: root.id, why: 'kept in the casebook', source: item.id })
  }
  return {
    stars: [
      root,
      ...shared.map(([key, record]): Star => ({
        id: `record:${key}`, kind: 'record', group: 'casebook', name: record.name, major: record.name === 'Goose Cookbook',
        note: `${record.lessons.size} casebook lessons cite this record.`,
      })),
      ...cases.map((item): Star => ({
        id: `case:${item.id}`, kind: 'casebook-lesson', group: 'casebook', name: item.title, major: false,
        note: `${item.sharedStructure}.${item.inheritance === 'not-demonstrated' ? ' Not yet proven to carry over on its own.' : ''}`,
      })),
    ],
    lines,
  }
}

// Small seeded generator: the same records always make the same sky.
function seeded(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

const GRAVITY = 5
interface Box { left: number; top: number; right: number; bottom: number }

function place(stars: Star[], lines: StarLine[], box: Box): [string, Point][] {
  const n = stars.length
  if (n === 0) return []
  const w = box.right - box.left
  const h = box.bottom - box.top
  const index = new Map(stars.map((star, i) => [star.id, i]))
  const pairs = lines.flatMap(line => {
    const a = index.get(line.from)
    const b = index.get(line.to)
    return a === undefined || b === undefined || a === b ? [] : [[a, b] as const]
  })
  const degree = new Array<number>(n).fill(0)
  for (const [a, b] of pairs) { degree[a]++; degree[b]++ }
  const mass = stars.map((star, i) => (star.major ? 2.2 : 1) + Math.min(1.4, degree[i] * 0.1))
  const ideal = Math.sqrt((w * h) / n) * 0.62
  const centre = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }
  const x: number[] = []
  const y: number[] = []
  const inset: number[] = []
  stars.forEach((star, i) => {
    const random = seeded(star.id)
    // Well-connected stars start near the middle so their neighbours can ring them.
    const spread = 1 / Math.sqrt(1 + degree[i] * 0.6)
    x[i] = centre.x + (random() - 0.5) * w * spread
    y[i] = centre.y + (random() - 0.5) * h * spread
    // Uneven margins keep stars from lining up along the edge of the box.
    inset[i] = random() ** 2 * Math.min(w, h) * 0.12
  })
  const steps = n > 160 ? 160 : 320
  for (let step = 0; step < steps; step++) {
    const fx = new Array<number>(n).fill(0)
    const fy = new Array<number>(n).fill(0)
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        const dx = x[a] - x[b] || 0.01
        const dy = y[a] - y[b] || 0.01
        const d2 = dx * dx + dy * dy
        const push = (ideal * ideal * mass[a] * mass[b] * 0.5) / d2
        fx[a] += dx * push; fy[a] += dy * push
        fx[b] -= dx * push; fy[b] -= dy * push
      }
    }
    for (const [a, b] of pairs) {
      const dx = x[a] - x[b]
      const dy = y[a] - y[b]
      const d = Math.hypot(dx, dy) || 0.01
      const pull = ((d - ideal) / d) * (0.9 / Math.sqrt(Math.max(1, Math.min(degree[a], degree[b])))) * Math.min(3, d / ideal)
      fx[a] -= dx * pull; fy[a] -= dy * pull
      fx[b] += dx * pull; fy[b] += dy * pull
    }
    // A pull to the middle, scaled to the box so a tall sky stays tall.
    for (let i = 0; i < n; i++) {
      fx[i] -= ((x[i] - centre.x) / w) * GRAVITY * ideal * mass[i]
      fy[i] -= ((y[i] - centre.y) / h) * GRAVITY * ideal * mass[i]
    }
    const limit = ideal * 0.5 * (1 - step / steps) + 0.4
    for (let i = 0; i < n; i++) {
      const force = Math.hypot(fx[i], fy[i]) || 1
      const move = Math.min(limit, force * 0.2) / force
      x[i] = Math.min(box.right - inset[i], Math.max(box.left + inset[i], x[i] + fx[i] * move))
      y[i] = Math.min(box.bottom - inset[i], Math.max(box.top + inset[i], y[i] + fy[i] * move))
    }
  }
  return stars.map((star, i) => [star.id, { x: Math.round(x[i]), y: Math.round(y[i]) }])
}

// Past this many steps, blockers, lessons and so on, a phone cannot give each
// one room for a finger. They then wait, unseen, around the star they belong to
// and appear when it is tapped.
const CROWD = 36
export const isCrowded = (sky: StarSky) => sky.stars.filter(star => star.group === 'saved' && !star.major).length > CROWD

/** Positions for one screen size. Saved work and the casebook never share space. */
export function layoutSky(sky: StarSky, width: number, height: number): Map<string, Point> {
  const area: Box = { left: 30, top: 60, right: Math.max(31, width - 30), bottom: Math.max(61, height - 40) }
  if (isCrowded(sky)) {
    const drawn = { stars: sky.stars.filter(star => star.group === 'casebook' || star.major), lines: sky.lines }
    return ringMinorStars(sky, layoutSky(drawn, width, height), width, height)
  }
  const saved = sky.stars.filter(star => star.group === 'saved')
  const casebook = sky.stars.filter(star => star.group === 'casebook')
  if (saved.length === 0 || casebook.length === 0) return new Map(place(sky.stars, sky.lines, area))
  const share = Math.min(0.68, Math.max(0.42, saved.length / sky.stars.length))
  const gap = 44
  const [a, b]: [Box, Box] = width >= height * 1.15
    ? [{ ...area, right: area.left + (area.right - area.left) * share - gap / 2 }, { ...area, left: area.left + (area.right - area.left) * share + gap / 2 }]
    : [{ ...area, bottom: area.top + (area.bottom - area.top) * share - gap / 2 }, { ...area, top: area.top + (area.bottom - area.top) * share + gap / 2 }]
  return new Map([...place(saved, sky.lines, a), ...place(casebook, sky.lines, b)])
}

function ringMinorStars(sky: StarSky, points: Map<string, Point>, width: number, height: number) {
  const placed = new Map(points)
  const owned = new Map<string, string[]>()
  for (const star of sky.stars) {
    if (star.group !== 'saved' || star.major) continue
    const line = sky.lines.find(item => item.from === star.id || item.to === star.id)
    if (!line) continue
    const owner = line.from === star.id ? line.to : line.from
    owned.set(owner, [...(owned.get(owner) ?? []), star.id])
  }
  for (const [owner, ids] of owned) {
    const at = points.get(owner)
    if (!at) continue
    ids.forEach((id, i) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * (i + 0.5)) / ids.length
      placed.set(id, {
        x: Math.round(Math.min(width - 4, Math.max(4, at.x + 46 * Math.cos(angle)))),
        y: Math.round(Math.min(height - 4, Math.max(4, at.y + 46 * Math.sin(angle)))),
      })
    })
  }
  return placed
}

/** The star a finger meant: the closest one in reach, with named stars slightly easier to hit. */
export function nearestStar(stars: Star[], points: Map<string, Point>, at: Point, reach: number): string | null {
  let best: string | null = null
  let least = Infinity
  for (const star of stars) {
    const p = points.get(star.id)
    if (!p) continue
    const distance = Math.hypot(p.x - at.x, p.y - at.y)
    const score = distance - (star.major ? reach * 0.2 : 0)
    if (distance <= reach && score < least) { best = star.id; least = score }
  }
  return best
}

export interface StarLabel { text: string; shift: number }

/** Names that fit without covering each other or leaving the sky, most connected first. */
export function overviewLabels(sky: StarSky, points: Map<string, Point>, width: number): Map<string, StarLabel> {
  const degree = new Map<string, number>()
  for (const line of sky.lines) for (const id of [line.from, line.to]) degree.set(id, (degree.get(id) ?? 0) + 1)
  const taken: Box[] = []
  const labels = new Map<string, StarLabel>()
  const ordered = sky.stars.filter(star => star.major)
    // The casebook is always named, so its stars are never mistaken for saved work.
    .sort((a, b) => Number(b.kind === 'casebook') - Number(a.kind === 'casebook') || Number(a.quiet ?? false) - Number(b.quiet ?? false) || (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0) || a.id.localeCompare(b.id))
  for (const star of ordered) {
    const at = points.get(star.id)
    if (!at) continue
    const text = shorten(star.name, 24)
    const half = text.length * 4.1 + 4
    const shift = Math.max(half + 6 - at.x, 0) || Math.min(width - 6 - half - at.x, 0)
    const box = { left: at.x + shift - half, right: at.x + shift + half, top: at.y + 8, bottom: at.y + 32 }
    if (taken.some(other => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) continue
    taken.push(box)
    labels.set(star.id, { text, shift: Math.round(shift) })
  }
  return labels
}

export const shorten = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value)
