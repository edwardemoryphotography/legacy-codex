/** @vitest-environment jsdom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import BoomerangSuggestions from './BoomerangSuggestions'
import type { BoomerangFinder, BoomerangResult, SeenItems } from '@/hooks/useBoomerangFinder'
import type { TerritoryEntity } from '@/lib/territoryEntities'
import type { Mission } from '@/types'
import type { TerritoryWorkspace } from '@/hooks/useTerritoryWorkspace'

const suggestion = {
  id: 'pair', relation: 'repeats the gap in', sharedStructure: 'A result travels without its method.',
  missingBridge: 'No item says what the method is.', disproof: 'Guests repeat the work alone.',
  source: { kind: 'mission' as const, id: 'm1', label: 'Portrait workshop', type: 'mission', field: 'why', quote: 'a photo but not the method' },
  target: { kind: 'territory_node' as const, id: 'e1', label: 'Teach the method', type: 'doctrine', field: 'name', quote: 'Teach the method' },
}
const mission = { id: 'm1', title: 'Portrait workshop', why: 'They leave with a photo but not the method' } as unknown as Mission
const entity = { id: 'e1', kind: 'doctrine', label: 'Teach the method', description: '', signal: null, cluster: null } as unknown as TerritoryEntity
const saved = { missions: [mission], entities: [entity] }
const done = (result: Partial<BoomerangResult> = {}, seen: SeenItems = saved) => ({
  state: { status: 'done', result: { suggestions: [suggestion], dropped: 0, considered: 4, truncated: false, ...result }, seen }, find: vi.fn(),
}) as unknown as BoomerangFinder
const workspace = (overrides: Partial<TerritoryWorkspace> = {}) => ({ links: [], linksRead: 'ok', createLink: vi.fn().mockResolvedValue({ ok: true }), ...overrides }) as unknown as TerritoryWorkspace
const link = (from: [string, string], to: [string, string]) => ({ id: 'l1', fromKind: from[0], fromId: from[1], toKind: to[0], toId: to[1], relation: 'x', provenance: 'person', createdAt: '' })

describe('BoomerangSuggestions', () => {
  it('shows every part of a suggestion, and saves nothing until Save is tapped', async () => {
    const ws = workspace()
    const { container } = render(<BoomerangSuggestions finder={done()} workspace={ws} {...saved} />)
    expect(screen.getByText('Suggested, not saved')).toBeTruthy()
    for (const text of ['A result travels without its method.', 'No item says what the method is.', 'Guests repeat the work alone.', '“a photo but not the method”']) expect(container.textContent).toContain(text)
    expect(container.innerHTML).not.toMatch(/ember|ffb05c/i)
    expect(ws.createLink).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Relationship to save'), { target: { value: 'teaches' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))
    await waitFor(() => expect(ws.createLink).toHaveBeenCalledTimes(1))
    expect(ws.createLink).toHaveBeenCalledWith({ fromKind: 'mission', fromId: 'm1', toKind: 'territory_node', toId: 'e1', relation: 'teaches', fromLabel: 'Portrait workshop', toLabel: 'Teach the method' })
  })

  it('refuses a relationship the database would reject, and shows a failed save', async () => {
    const ws = workspace({ createLink: vi.fn().mockResolvedValue({ ok: false, error: 'Could not save that connection. Nothing was changed.' }) })
    render(<BoomerangSuggestions finder={done()} workspace={ws} {...saved} />)
    const input = screen.getByLabelText('Relationship to save')
    for (const value of [' ', 'r'.repeat(81)]) {
      fireEvent.change(input, { target: { value } })
      fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))
    }
    expect(ws.createLink).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: 'teaches' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))
    expect(await screen.findByText('Could not save that connection. Nothing was changed.')).toBeTruthy()
    expect(screen.getByText('Suggested, not saved')).toBeTruthy()
  })

  it('takes "saved" only from the saved connections, in either direction', () => {
    const reversed = link(['territory_node', 'e1'], ['mission', 'm1'])
    const { rerender } = render(<BoomerangSuggestions finder={done()} workspace={workspace({ links: [reversed] as TerritoryWorkspace['links'] })} {...saved} />)
    expect(screen.getByText('Connection saved')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Save connection' })).toBeNull()
    rerender(<BoomerangSuggestions finder={done()} workspace={workspace()} {...saved} />)
    expect(screen.getByText('Suggested, not saved')).toBeTruthy()
  })

  it.each([
    ['deleted', { ...saved, entities: [] }],
    ['renamed', { ...saved, entities: [{ ...entity, label: 'Other' }] }],
    ['edited so the quote is gone', { ...saved, missions: [{ ...mission, why: 'Something else' }] }],
  ])('stops offering a suggestion whose item was %s', (_name, now) => {
    render(<BoomerangSuggestions finder={done()} workspace={workspace()} {...now} />)
    expect(screen.getByText('Out of date')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Save connection' })).toBeNull()
  })

  it.each([
    ['older than the server’s text', { missions: [{ ...mission, why: 'Older text' }], entities: [] }],
    ['still unread', { missions: null, entities: null }],
  ])('keeps a fresh suggestion when this tab’s list was %s', (_name, list) => {
    render(<BoomerangSuggestions finder={done({}, list)} workspace={workspace()} {...list} />)
    expect(screen.getByRole('button', { name: 'Save connection' })).toBeTruthy()
  })

  it('does not call an item changed when the saved list could not be read', () => {
    render(<BoomerangSuggestions finder={done()} workspace={workspace()} missions={null} entities={null} />)
    expect(screen.getByText('Suggested, not saved')).toBeTruthy()
  })

  it('cannot save while saved connections are unread', () => {
    render(<BoomerangSuggestions finder={done()} workspace={workspace({ linksRead: 'failed' })} {...saved} />)
    expect(screen.getByRole('button', { name: 'Save connection' })).toHaveProperty('disabled', true)
  })

  it.each([
    [{ suggestions: [], considered: 1 }, /at least two missions or entities/],
    [{ suggestions: [], dropped: 3 }, /No suggestion passed the checks/],
    [{ suggestions: [] }, /No connection was found/],
    [{ dropped: 2 }, /2 more left out/],
    [{ truncated: true }, /40 most recently updated missions/],
  ])('words the result honestly: %j', (result, copy) => {
    render(<BoomerangSuggestions finder={done(result)} workspace={workspace()} {...saved} />)
    expect(screen.getByText(copy)).toBeTruthy()
  })
})
