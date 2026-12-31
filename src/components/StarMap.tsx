'use client'

import { useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { useMotionAllowed } from '@/hooks/useMotionAllowed'
import { buildTerritoryGraph, PER_KIND_LIMIT, type EvidenceLite, type GraphNodeKind } from '@/lib/territoryGraph'
import { casebookSky, isCrowded, layoutSky, nearestStar, overviewLabels, savedSky, shorten, STAR_KIND_LABELS, type Star, type StarKind } from '@/lib/starMap'
import type { MissionEventLite, OpenAction } from '@/lib/territory'
import type { TerritoryEntity } from '@/lib/territoryEntities'
import type { TerritoryLink } from '@/lib/territoryWorkspace'
import type { Mission } from '@/types'
import styles from './StarMap.module.css'

// Colour names the record type only; it never signals progress or certainty.
// Ember is absent on purpose: it is reserved for a proven boomerang.
const COLORS: Record<StarKind, string> = {
  mission: '#ffffff', project: '#cfc4ff', doctrine: '#5fd3c8', constraint: '#f0a9c8',
  action: '#9cc6f2', blocker: '#9cc6f2', lesson: '#9cc6f2', correction: '#9cc6f2', evidence: '#9cc6f2',
  casebook: '#5fd3c8', record: '#5fd3c8', 'casebook-lesson': '#7fa9d6',
}
const LEGEND: [color: string, label: string, kinds: StarKind[]][] = [
  [COLORS.mission, 'Missions', ['mission']],
  [COLORS.project, 'Projects', ['project']],
  [COLORS.constraint, 'Constraints', ['constraint']],
  [COLORS.action, 'Steps, blockers, lessons, corrections and evidence', ['action', 'blocker', 'lesson', 'correction', 'evidence']],
  [COLORS.doctrine, 'Doctrine and the records lessons came from', ['doctrine', 'casebook', 'record']],
  [COLORS['casebook-lesson'], 'Codex’s own casebook lessons', ['casebook-lesson']],
]
const DRAG_SLOP = 8
const REACH = 30
const DIRECT = 13
const WIDE = 640
const FALLBACK = { width: 390, height: 560 }

// Draws what savedSky and casebookSky return: tap a star to fly to it and read
// why each line exists. The overview leaves vertical swipes to the page, so the
// sky never traps a scrolling finger; a flown-to sky can be dragged.
export default function StarMap({ missions, actions, links, evidence, entities = [], territoryLinks = [], withCasebook, only = null, onOpen, onOpenEntity }: {
  missions: Mission[]
  actions: OpenAction[]
  links: (MissionEventLite & { id?: string })[]
  evidence: EvidenceLite[]
  entities?: TerritoryEntity[]
  territoryLinks?: TerritoryLink[]
  withCasebook: boolean
  /** Dims every other kind. Nothing is removed, so a star's connections stay complete. */
  only?: GraphNodeKind | null
  onOpen: (missionId: string) => void
  onOpenEntity?: (entityId: string) => void
}) {
  const motion = useMotionAllowed()
  const skyRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [size, setSize] = useState(FALLBACK)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{ x: number; y: number; from: { x: number; y: number }; moved: boolean } | null>(null)
  const suppressTap = useRef(false)

  useEffect(() => {
    const el = skyRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width)
      const height = Math.round(entry.contentRect.height)
      if (width > 0 && height > 0) setSize(prev => (prev.width === width && prev.height === height ? prev : { width, height }))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const saved = useMemo(() => savedSky(buildTerritoryGraph(missions, actions, links, evidence, entities, territoryLinks)), [missions, actions, links, evidence, entities, territoryLinks])
  const sky = useMemo(() => {
    if (!withCasebook) return saved
    const casebook = casebookSky()
    return { stars: [...saved.stars, ...casebook.stars], lines: [...saved.lines, ...casebook.lines] }
  }, [saved, withCasebook])
  const points = useMemo(() => layoutSky(sky, size.width, size.height), [sky, size])
  const labels = useMemo(() => overviewLabels(only ? { ...sky, stars: sky.stars.filter(star => star.kind === only) } : sky, points, size.width), [sky, points, size.width, only])
  const crowded = useMemo(() => isCrowded(sky), [sky])
  const byId = useMemo(() => new Map(sky.stars.map(star => [star.id, star])), [sky])

  // A star that is no longer in the sky is let go, not returned to later.
  if (selectedId && !byId.has(selectedId)) setSelectedId(null)
  const selected = selectedId ? byId.get(selectedId) ?? null : null
  const neighbours = selected
    ? sky.lines.filter(line => line.from === selected.id || line.to === selected.id)
      .map(line => ({ line, star: byId.get(line.from === selected.id ? line.to : line.from) }))
      .filter((item): item is { line: typeof item.line; star: Star } => Boolean(item.star))
    : []
  const near = new Set(neighbours.map(item => item.star.id))

  const isLit = (star: Star) => selected ? star.id === selected.id || near.has(star.id) : !only || star.kind === only
  const isDrawn = (star: Star) => !crowded || star.major || star.group === 'casebook' || Boolean(selected && isLit(star))

  const wide = size.width >= WIDE
  const zoom = selected ? (wide ? 1.5 : 1.8) : 1
  const at = selected ? points.get(selected.id) : undefined
  const focus = wide ? { x: (size.width - Math.min(380, size.width / 2)) / 2, y: size.height / 2 } : { x: size.width / 2, y: size.height * 0.27 }
  const camera = at ? { x: focus.x - at.x * zoom + offset.x, y: focus.y - at.y * zoom + offset.y } : { x: 0, y: 0 }

  const select = (id: string | null) => {
    setOffset({ x: 0, y: 0 })
    setDragging(false)
    setSelectedId(id)
  }
  useEffect(() => {
    if (selectedId) headingRef.current?.focus({ preventScroll: true })
  }, [selectedId])
  const showAll = () => {
    select(null)
    skyRef.current?.focus({ preventScroll: true })
  }

  const down = (e: PointerEvent) => {
    suppressTap.current = false
    if (!selected || e.button !== 0 || (e.target as Element).closest('[data-star-panel]')) return
    drag.current = { x: e.clientX, y: e.clientY, from: offset, moved: false }
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moved && Math.abs(dx) + Math.abs(dy) <= DRAG_SLOP) return
    d.moved = true
    suppressTap.current = true
    setDragging(true)
    setOffset({ x: d.from.x + dx, y: d.from.y + dy })
  }
  const end = () => {
    drag.current = null
    setDragging(false)
  }
  // One place decides every activation. Keyboard and assistive clicks name their
  // star. A finger gets the dot it is on, then the name it is on, then the
  // closest star, so two that sit near each other never steal each other's tap.
  const activate = (e: MouseEvent) => {
    const target = e.target as Element
    if (target.closest('[data-star-panel], [data-star-all]')) return
    const named = target.closest('[data-star]')?.getAttribute('data-star') ?? null
    if (named && e.detail === 0) { select(named); return }
    if (suppressTap.current) { suppressTap.current = false; return }
    const box = skyRef.current?.getBoundingClientRect()
    if (!box) return
    const point = { x: (e.clientX - box.left - camera.x) / zoom, y: (e.clientY - box.top - camera.y) / zoom }
    const drawn = sky.stars.filter(isDrawn)
    const lit = drawn.filter(isLit)
    const id = nearestStar(lit, points, point, DIRECT / zoom) ?? named
      ?? nearestStar(lit, points, point, REACH / zoom) ?? nearestStar(drawn, points, point, REACH / zoom)
    if (id) select(id)
  }

  const casebookCount = sky.stars.length - saved.stars.length
  const present = new Set(sky.stars.map(star => star.kind))

  return (
    <div className={styles.wrap}>
      <div
        ref={skyRef}
        className={styles.sky}
        data-testid="star-map"
        data-flown={selected ? 'true' : undefined}
        data-still={!motion || dragging ? 'true' : undefined}
        role="group"
        tabIndex={-1}
        aria-label={`Star map: ${saved.stars.length} saved, ${casebookCount} from the casebook, ${sky.lines.length} connections`}
        onClick={activate}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onPointerLeave={end}
        onKeyDown={e => { if (e.key === 'Escape' && selected) { e.stopPropagation(); showAll() } }}
      >
        <div className={styles.camera} style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${zoom})` }}>
          <svg className={styles.lines} width={size.width} height={size.height} aria-hidden="true">
            {sky.lines.map((line, i) => {
              const a = points.get(line.from)
              const b = points.get(line.to)
              const ends = [byId.get(line.from), byId.get(line.to)]
              if (!a || !b || !ends[0] || !ends[1] || !isDrawn(ends[0]) || !isDrawn(ends[1])) return null
              const on = selected && (line.from === selected.id || line.to === selected.id)
              const own = ends[0].group === 'saved'
              return (
                <line
                  key={`${line.from}|${line.to}|${line.why}|${i}`}
                  x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  stroke={on || own ? '#bfe6e0' : '#7fb0d6'}
                  strokeWidth={(on ? 2 : own ? 1.5 : 1) / zoom}
                  strokeOpacity={selected ? (on ? 0.95 : 0.1) : only ? (ends.some(end => end?.kind === only) ? 0.75 : 0.1) : own ? 0.75 : 0.34}
                />
              )
            })}
          </svg>
          {sky.stars.map(star => {
            const p = points.get(star.id)
            if (!p || !isDrawn(star)) return null
            const me = star.id === selected?.id
            const lit = isLit(star)
            // The panel gives the full name, so flown-to labels stay short enough to share the sky.
            const label = selected
              ? me || (near.has(star.id) && (star.major || (size.width >= 860 && near.size <= 7))) ? { text: shorten(star.name, 20), shift: 0 } : undefined
              : labels.get(star.id)
            const dot = me ? 18 : star.major ? 13 : star.kind === 'record' ? 9 : 6
            const hit = star.major ? 44 : 28
            const color = COLORS[star.kind]
            return (
              <button
                key={star.id}
                type="button"
                className={styles.star}
                // Small stars are reachable from a neighbour's list and from the text list below.
                tabIndex={star.major && lit ? 0 : -1}
                aria-label={`${STAR_KIND_LABELS[star.kind]}: ${star.name}`}
                aria-pressed={me}
                data-star={star.id}
                style={{ left: p.x, top: p.y, width: hit, height: hit, margin: -hit / 2, opacity: lit ? (star.quiet && !me ? 0.62 : 1) : 0.2, zIndex: me ? 3 : star.major ? 2 : 1, transform: `scale(${1 / zoom})` }}
              >
                <span className={styles.dot} style={{ width: dot, height: dot, background: color, boxShadow: `0 0 ${dot}px ${dot / 4}px ${color}${star.major || me ? '99' : '55'}` }} />
                {label && <span className={styles.name} data-me={me || undefined} style={{ top: hit / 2 + dot / 2 + 4, transform: `translateX(calc(-50% + ${label.shift}px))` }}>{label.text}</span>}
              </button>
            )
          })}
        </div>

        {!selected && (
          <p className={styles.count}>
            {crowded ? 'Tap a star to see its steps, blockers and lessons.' : 'Tap a star to see what it connects to.'}
          </p>
        )}
        {selected && (
          <>
            <button type="button" className={styles.all} data-star-all onClick={showAll}>See everything</button>
            <section className={styles.panel} data-star-panel aria-label={selected.name}>
              <p className={styles.kind}>{STAR_KIND_LABELS[selected.kind]}</p>
              <h3 ref={headingRef} tabIndex={-1} className={styles.title}>{selected.name}</h3>
              {selected.note && <p className={styles.note}>{selected.note}</p>}
              {selected.entityId && onOpenEntity
                ? <button type="button" className={styles.open} onClick={() => onOpenEntity(selected.entityId!)}>Open {STAR_KIND_LABELS[selected.kind].toLowerCase()}</button>
                : selected.missionId && <button type="button" className={styles.open} onClick={() => onOpen(selected.missionId!)}>Open mission</button>}
              <p className={styles.near}>{neighbours.length === 0 ? 'No saved connections yet.' : `Connected to ${neighbours.length}`}</p>
              {neighbours.map(({ line, star }, i) => (
                <button key={`${star.id}|${line.why}|${i}`} type="button" className={styles.row} onClick={() => select(star.id)}>
                  <span className={styles.rowDot} style={{ background: COLORS[star.kind] }} />
                  <span>
                    <span className={styles.rowName}>{star.name}</span>
                    <span className={styles.rowWhy}>{line.why}</span>
                  </span>
                </button>
              ))}
            </section>
          </>
        )}
      </div>

      <details className="mt-3">
        <summary style={{ cursor: 'pointer', minHeight: 44, display: 'list-item', paddingBlock: 10 }}>What the colours mean, and every saved connection as a list</summary>
        <ul className={styles.legend}>
          {LEGEND.filter(([, , kinds]) => kinds.some(kind => present.has(kind))).map(([color, label]) => (
            <li key={label}><span className={styles.rowDot} style={{ background: color }} />{label}</li>
          ))}
        </ul>
        <ul className="mt-2 text-sm" style={{ listStyle: 'none', padding: 0 }}>
          {saved.stars.filter(star => star.major).map(star => {
            const own = saved.lines.filter(line => line.from === star.id || line.to === star.id)
            return (
              <li key={star.id} className="mb-3">
                <button type="button" onClick={() => star.entityId ? onOpenEntity?.(star.entityId) : onOpen(star.missionId!)} style={{ fontWeight: 700, color: 'inherit', background: 'none', border: 0, padding: 0, cursor: 'pointer', textAlign: 'left' }}>
                  {star.name}
                </button>
                {own.length === 0 ? (
                  <p style={{ color: 'var(--text-dim)' }}>No saved links yet.</p>
                ) : (
                  <ul style={{ paddingLeft: 14 }}>
                    {own.map((line, i) => (
                      <li key={`${line.from}|${line.to}|${i}`} style={{ overflowWrap: 'anywhere' }}>
                        {line.why}: {byId.get(line.from === star.id ? line.to : line.from)?.name} <span style={{ color: 'var(--text-dim)' }}>({line.source})</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
        <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
          Shows up to {PER_KIND_LIMIT} recent lessons, corrections and evidence items per mission.
          {withCasebook ? ' The casebook is Codex’s own history. It is not joined to your work, because no such connection has been saved.' : ''}
        </p>
      </details>
    </div>
  )
}
