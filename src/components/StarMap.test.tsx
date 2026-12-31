/** @vitest-environment jsdom */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import StarMap from './StarMap'
import type { TerritoryEntity } from '@/lib/territoryEntities'
import type { TerritoryLink } from '@/lib/territoryWorkspace'
import type { Mission } from '@/types'

// Hand-built rows: they exercise the controls, they are not saved account data.
const missions: Mission[] = [{
  id: 'm1', title: 'Alpha', why: '', finishLine: null, evidenceRequirement: null, state: 'primary', blocker: null,
  capacityMismatch: false, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
}]
const entity = (id: string, label: string): TerritoryEntity => ({ id, kind: 'project', label, description: '', signal: null, cluster: null, createdAt: '', updatedAt: '' })
const entities = [entity('p1', 'Print studio'), entity('p2', 'Workshop')]
const link = (id: string, fromKind: TerritoryLink['fromKind'], fromId: string, toId: string, relation: string): TerritoryLink =>
  ({ id, fromKind, fromId, toKind: 'territory_node', toId, relation, provenance: 'person', createdAt: '' })
const territoryLinks = [link('l1', 'mission', 'm1', 'p1', 'serves'), link('l2', 'territory_node', 'p1', 'p2', 'feeds')]
const NONE: never[] = []

const show = (props: Partial<Parameters<typeof StarMap>[0]> = {}) => {
  const all = { missions, actions: NONE, links: NONE, evidence: NONE, entities, territoryLinks, withCasebook: false, onOpen: vi.fn(), onOpenEntity: vi.fn(), ...props }
  const view = render(<StarMap {...all} />)
  return { ...view, all, sky: screen.getByTestId('star-map') }
}

describe('StarMap', () => {
  it('keeps every saved connection when only one kind is highlighted', () => {
    const { sky } = show({ only: 'project' })
    fireEvent.click(within(sky).getByRole('button', { name: 'Project: Print studio' }))
    expect(within(sky).getByText('Connected to 2')).toBeTruthy()
    expect(within(sky).getByRole('button', { name: /Alpha\s*serves/ })).toBeTruthy()
  })

  it('lists connections between two entities, with where each was saved', () => {
    const { container } = show()
    const list = container.querySelector('details')!
    expect(within(list).getAllByText(/feeds:/)).toHaveLength(2)
    expect(within(list).getAllByText('(territory_links · person)').length).toBeGreaterThan(0)
  })

  it('still answers the keyboard straight after a drag', () => {
    const { sky } = show()
    fireEvent.click(within(sky).getByRole('button', { name: 'Mission: Alpha' }))
    fireEvent.pointerDown(sky, { clientX: 20, clientY: 20, button: 0 })
    fireEvent.pointerMove(sky, { clientX: 120, clientY: 20 })
    fireEvent.pointerUp(sky, { clientX: 120, clientY: 20 })
    fireEvent.click(within(sky).getByRole('button', { name: 'Project: Print studio' }))
    expect(within(sky).getByRole('region', { name: 'Print studio' })).toBeTruthy()
  })

  it('taps the star under the finger, and Escape returns to everything', () => {
    const { sky } = show()
    const star = within(sky).getByRole('button', { name: 'Project: Workshop' })
    fireEvent.click(sky, { clientX: parseFloat(star.style.left) + 9, clientY: parseFloat(star.style.top) - 6 })
    expect(within(sky).getByRole('region', { name: 'Workshop' })).toBeTruthy()
    fireEvent.keyDown(sky, { key: 'Escape' })
    expect(within(sky).queryByRole('region')).toBeNull()
  })

  it('opens a star from anywhere on its name, and never from the end of a drag', () => {
    const { sky } = show()
    const star = within(sky).getByRole('button', { name: 'Project: Workshop' })
    const at = { clientX: parseFloat(star.style.left) + 34, clientY: parseFloat(star.style.top) + 40, detail: 1 }
    fireEvent.click(within(star).getByText('Workshop'), at)
    expect(within(sky).getByRole('region', { name: 'Workshop' })).toBeTruthy()

    fireEvent.pointerDown(sky, { clientX: 20, clientY: 20, button: 0 })
    fireEvent.pointerMove(sky, { clientX: 120, clientY: 20 })
    fireEvent.pointerUp(sky, { clientX: 120, clientY: 20 })
    fireEvent.click(within(sky).getByRole('button', { name: 'Project: Print studio' }), { detail: 1 })
    expect(within(sky).getByRole('region', { name: 'Workshop' })).toBeTruthy()
  })

  it('lets go of a casebook star when the casebook is hidden', () => {
    const { sky, rerender, all } = show({ withCasebook: true })
    fireEvent.click(within(sky).getByRole('button', { name: /Goose Cookbook/ }))
    rerender(<StarMap {...all} withCasebook={false} />)
    rerender(<StarMap {...all} withCasebook />)
    expect(within(sky).queryByRole('region')).toBeNull()
  })
})
