import { describe, expect, it } from 'vitest'
import { BOOMERANG_CASES } from './boomerangCasebook'
import { casebookSky, isCrowded, layoutSky, nearestStar, overviewLabels, savedSky, type StarSky } from './starMap'
import { buildTerritoryGraph } from './territoryGraph'
import type { Mission } from '@/types'

// Hand-built rows: they exercise the layout, they are not saved account data.
const mission = (id: string, overrides: Partial<Mission> = {}): Mission => ({
  id, title: `Mission ${id}`, why: '', finishLine: null, evidenceRequirement: null, state: 'candidate', blocker: 'waiting',
  capacityMismatch: false, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', ...overrides,
})
const saved = (count: number) => savedSky(buildTerritoryGraph(Array.from({ length: count }, (_, i) => mission(`m${i}`)), [], [], []))
const join = (a: StarSky, b: StarSky): StarSky => ({ stars: [...a.stars, ...b.stars], lines: [...a.lines, ...b.lines] })

describe('casebookSky', () => {
  const sky = casebookSky()
  const ids = new Set(sky.stars.map(star => star.id))

  it('has one star per casebook lesson, and none is left unconnected', () => {
    expect(sky.stars.filter(star => star.kind === 'casebook-lesson')).toHaveLength(BOOMERANG_CASES.length)
    for (const star of sky.stars) expect(sky.lines.some(line => line.from === star.id || line.to === star.id), star.name).toBe(true)
    for (const line of sky.lines) expect(ids.has(line.from) && ids.has(line.to)).toBe(true)
  })

  it('draws a lesson-to-record line only where that lesson really cites the record', () => {
    const cites = sky.lines.filter(line => line.to.startsWith('record:'))
    expect(cites.length).toBeGreaterThan(0)
    for (const line of cites) {
      const item = BOOMERANG_CASES.find(c => `case:${c.id}` === line.from)!
      expect(item.sources.some(source => `record:${source.url ?? source.label}` === line.to), `${line.from} → ${line.to}`).toBe(true)
    }
  })

  it('never says a lesson has been shown to carry over', () => {
    for (const star of sky.stars.filter(s => s.kind === 'casebook-lesson')) expect(star.note).toContain('Not yet proven')
  })

  it('gives every cited record a readable name instead of a web address', () => {
    for (const star of sky.stars.filter(s => s.kind === 'record')) expect(star.name).not.toMatch(/https?:|restricted/)
  })
})

describe('layoutSky', () => {
  it('places every star inside the sky, the same way every time', () => {
    const sky = join(saved(6), casebookSky())
    for (const [w, h] of [[358, 560], [1040, 640], [320, 480]]) {
      const points = layoutSky(sky, w, h)
      expect(points.size).toBe(sky.stars.length)
      for (const p of points.values()) {
        expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(w)
        expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(h)
      }
      expect(layoutSky(sky, w, h)).toEqual(points)
    }
  })

  it('never joins saved work to the casebook, on the page or in the lines', () => {
    const sky = join(saved(6), casebookSky())
    const group = new Map(sky.stars.map(star => [star.id, star.group]))
    for (const line of sky.lines) expect(group.get(line.from)).toBe(group.get(line.to))
    const points = layoutSky(sky, 358, 560)
    const ys = (g: string) => sky.stars.filter(star => star.group === g).map(star => points.get(star.id)!.y)
    expect(Math.max(...ys('saved'))).toBeLessThan(Math.min(...ys('casebook')))
  })

  it('stays quick and keeps every star findable with a large, busy account', () => {
    const missions = Array.from({ length: 60 }, (_, i) => mission(`m${i}`))
    const events = missions.flatMap(m => ['delta_lesson_confirmed', 'delta_corrected'].flatMap(type => [0, 1, 2].map(i => (
      { id: `${m.id}${type}${i}`, mission_id: m.id, type, detail: JSON.stringify({ rule: `rule ${i}`, reason: `reason ${i}` }), created_at: '2026-01-01T00:00:00Z' }))))
    const sky = join(savedSky(buildTerritoryGraph(missions, [], events, [])), casebookSky())
    expect(isCrowded(sky)).toBe(true)
    const start = performance.now()
    const points = layoutSky(sky, 358, 560)
    expect(performance.now() - start).toBeLessThan(1500)
    expect(points.size).toBe(sky.stars.length)
  })
})

describe('nearestStar', () => {
  it('gives each drawn star its own tap, on a phone, for small and large accounts', () => {
    for (const count of [3, 10, 20, 60]) {
      const sky = join(saved(count), casebookSky())
      const points = layoutSky(sky, 358, 560)
      const drawn = sky.stars.filter(star => !isCrowded(sky) || star.major || star.group === 'casebook')
      for (const star of drawn.filter(item => item.major)) expect(nearestStar(drawn, points, points.get(star.id)!, 30), `${star.name} of ${count}`).toBe(star.id)
      const wrong = drawn.filter(star => nearestStar(drawn, points, points.get(star.id)!, 30) !== star.id)
      expect(wrong.length / drawn.length, `${count} missions`).toBeLessThan(0.06)
    }
  })

  it('ignores a tap on empty sky', () => {
    const sky = saved(1)
    expect(nearestStar(sky.stars, layoutSky(sky, 358, 560), { x: -500, y: -500 }, 30)).toBeNull()
  })
})

describe('overviewLabels', () => {
  it('keeps names on screen and never lets two cover each other', () => {
    const sky = join(saved(14), casebookSky())
    const points = layoutSky(sky, 358, 560)
    const labels = overviewLabels(sky, points, 358)
    expect(labels.size).toBeGreaterThan(3)
    expect(labels.has('casebook')).toBe(true)
    const boxes = [...labels].map(([id, label]) => {
      const p = points.get(id)!
      const half = label.text.length * 4.1
      return { l: p.x + label.shift - half, r: p.x + label.shift + half, y: p.y }
    })
    boxes.forEach((a, i) => {
      expect(a.l).toBeGreaterThanOrEqual(0)
      expect(a.r).toBeLessThanOrEqual(358)
      boxes.slice(i + 1).forEach(b => expect(a.l < b.r && a.r > b.l && Math.abs(a.y - b.y) < 24).toBe(false))
    })
  })
})
