import { describe, expect, it, vi } from 'vitest'
import { loadProjectContext, type projectUserClient } from './projectReviewServer'

vi.mock('./projectLessonsServer', () => ({ loadConfirmedLessons: vi.fn(async () => []) }))

// Query fixtures check authenticated-context construction, not real missions,
// provider quality, or production-session continuity.
function contextClient(title: unknown) {
  const target = { id: 'm1', title: 'Print portfolio', finish_line: 'Prints are hung', why: '', updated_at: '2026-10-04T00:00:00Z' }
  return { from(table: string) {
    const query = {
      select() { return query }, eq() { return query }, neq() { return query }, in() { return query },
      order() { return query }, limit() { return query },
      single: async () => ({ data: target, error: null }),
      then(resolve: (value: unknown) => void) {
        resolve({ data: table === 'actions' ? [{ id: 'a1', action_title: title, status: 'TODO', resume_note: 'Open the saved list' }] : [], error: null, count: 0 })
      },
    }
    return query
  } } as unknown as ReturnType<typeof projectUserClient>
}

describe('project context resume identity', () => {
  it('preserves the complete bounded title even when the display label is clipped', async () => {
    const actionTitle = `Read the saved print checklist ${'carefully '.repeat(16)}`.trim()
    const context = await loadProjectContext(contextClient(actionTitle), 'u1', 'm1')
    const action = context.sources.find(source => source.id === 'action:a1')!
    expect(action.label).toHaveLength(160)
    expect(action.commitment).toEqual({ id: 'a1', missionId: 'm1', status: 'TODO', actionTitle })
  })
  it('carries a long saved title whole as resume authority, never truncated', async () => {
    const long = 'x'.repeat(302)
    expect((await loadProjectContext(contextClient(long), 'u1', 'm1')).sources.find(source => source.id === 'action:a1')?.commitment?.actionTitle).toBe(long)
    // Beyond the table's own 2,000-character bound the row is not trusted as a title.
    const context = await loadProjectContext(contextClient('x'.repeat(2_001)), 'u1', 'm1')
    expect(context.sources.find(source => source.id === 'action:a1')?.commitment?.actionTitle).toBeUndefined()
  })
  it('normalizes only outer whitespace and preserves a title at the exact bound', async () => {
    const actionTitle = 'x'.repeat(240)
    const context = await loadProjectContext(contextClient(`  ${actionTitle}  `), 'u1', 'm1')
    expect(context.sources.find(source => source.id === 'action:a1')?.commitment?.actionTitle).toBe(actionTitle)
  })
  it('invalidates cached context when the canonical action title changes', async () => {
    const before = await loadProjectContext(contextClient('Read the saved print checklist'), 'u1', 'm1')
    const after = await loadProjectContext(contextClient('Call the print lab'), 'u1', 'm1')
    expect(after.contextKey).not.toBe(before.contextKey)
  })
})

// Protocol fixtures for the #232 rule on this surface; not real rows.
function ledgerClient(rows: Record<string, unknown>[]) {
  const target = { id: 'm1', title: 'Print portfolio', finish_line: 'Prints are hung', why: '', updated_at: '2026-10-04T00:00:00Z' }
  return { from(table: string) {
    let openOnly = false
    const query = {
      select() { return query }, eq() { return query }, neq() { return query }, order() { return query }, limit() { return query },
      in(column: string) { if (column === 'status') openOnly = true; return query },
      single: async () => ({ data: target, error: null }),
      then(resolve: (value: unknown) => void) {
        resolve({ data: table === 'actions' ? rows.filter(row => !openOnly || row.status !== 'DONE') : [], error: null, count: 0 })
      },
    }
    return query
  } } as unknown as ReturnType<typeof projectUserClient>
}

describe('a step already marked done and open again', () => {
  const row = (id: string, status: string, updated_at: string, action_title = 'Outline the upload work') => ({ id, status, updated_at, action_title, resume_note: null })
  const repeat = (warnings: string[]) => warnings.filter(warning => warning.startsWith('Repeated step:'))
  const open = row('a3', 'IN_PROGRESS', '2026-12-01T01:21:29Z')

  it('tells the review and the reader, and leaves the commitment resumable', async () => {
    const context = await loadProjectContext(ledgerClient([open, row('a2', 'DONE', '2026-11-02T09:31:19Z', 'Outline the  upload work '), row('a1', 'DONE', '2026-11-01T05:37:32Z')]), 'u1', 'm1')
    expect(repeat(context.warnings)).toHaveLength(1)
    expect(repeat(context.warnings)[0]).toContain('action:a3')
    expect(repeat(context.warnings)[0]).toContain('2 times before (latest Nov 2)')
    expect(context.sources.find(source => source.id === 'action:a3')?.commitment?.status).toBe('IN_PROGRESS')
  })
  it('stays silent for a first attempt, different finished work, or no open step', async () => {
    const other = row('a1', 'DONE', '2026-11-01T05:37:32Z', 'Call the print lab')
    for (const rows of [[open], [open, other], [row('a2', 'DONE', '2026-11-02T09:31:19Z'), row('a1', 'DONE', '2026-11-01T05:37:32Z')]]) {
      expect(repeat((await loadProjectContext(ledgerClient(rows), 'u1', 'm1')).warnings)).toEqual([])
    }
  })
})
