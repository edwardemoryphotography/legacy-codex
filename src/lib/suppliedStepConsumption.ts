// A suggested step lives in mission_events (delta_assistance_generated /
// delta_step_supplied) forever. Without this, completing the action saved
// from it changed nothing: the same step was re-offered from the same note
// and saved again. A real mission's Oct 27 note produced one step that was
// marked done twice and saved a third time.
//
// Consumption is read from the owner's own completions only. Nothing here
// marks an action done, invents completion evidence or rewrites history: the
// step stays in the ledger, and a step supplied again after the completion
// is a new request and is offered again.

export interface CompletedAction {
  id: string
  missionId: string
  title: string
  createdAt: string
  updatedAt: string
}

const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim()

/**
 * True once this step's work is DONE after it was suggested. Judged by the
 * action's last update, not its creation: saving a suggestion can replace an
 * older TODO row in place (replaceSavedActionAtomic keeps created_at).
 */
export function suppliedStepConsumed(step: { missionId: string; move: string; suggestedAt: string }, completed: CompletedAction[]): boolean {
  const suggested = Date.parse(step.suggestedAt)
  return completed.some(action => action.missionId === step.missionId && same(action.title, step.move) &&
    Date.parse(action.updatedAt) >= suggested)
}

type Completion = Omit<CompletedAction, 'createdAt'>

/** Earlier completions of the exact step that is open again, newest first. */
export function priorCompletions(open: { id: string; missionId: string; title: string }, completed: Completion[]): Completion[] {
  return completed.filter(action => action.id !== open.id && action.missionId === open.missionId && same(action.title, open.title))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
}

export function priorCompletionNotice(prior: Completion[]): string | null {
  if (!prior.length) return null
  const date = (value: string) => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const times = prior.length === 1 ? 'once before' : `${prior.length} times before`
  return `You marked this same step done ${times} (latest ${date(prior[0].updatedAt)}), and it was saved again from the same note. If it is finished, mark it done; if it is not, say what is still missing so the next step can change.`
}

type CompletedRow = { id: string; mission_id: string; action_title: string; created_at: string; updated_at: string }
type ActionsReader = { from: (table: string) => unknown }
type Page = PromiseLike<{ data: unknown; error: unknown }>
type Query = { not: (...a: unknown[]) => Query; eq: (...a: unknown[]) => Query; order: (...a: unknown[]) => Query; range: (from: number, to: number) => Page }

const COMPLETED_PAGE = 1000
const COMPLETED_PAGES = 10

/**
 * The owner's completed actions under RLS, paged in a stable order so that a
 * completion is not lost just because newer unrelated work was finished.
 * Never throws: a failed read is `null`, so callers offer steps as before
 * instead of hiding them on unread state or failing the rest of their load.
 */
export async function readCompletedActions(client: ActionsReader): Promise<CompletedAction[] | null> {
  try {
    const rows: CompletedRow[] = []
    for (let page = 0; page < COMPLETED_PAGES; page += 1) {
      const query = (client.from('actions') as { select: (cols: string) => Query }).select('id,mission_id,action_title,created_at,updated_at')
      const { data, error } = await query.not('mission_id', 'is', null).eq('status', 'DONE')
        .order('updated_at', { ascending: false }).order('id').range(page * COMPLETED_PAGE, page * COMPLETED_PAGE + COMPLETED_PAGE - 1)
      if (error || !Array.isArray(data)) return null
      rows.push(...(data as CompletedRow[]))
      if (data.length < COMPLETED_PAGE) break
    }
    return rows.map(row => ({ id: row.id, missionId: row.mission_id, title: row.action_title, createdAt: row.created_at, updatedAt: row.updated_at }))
  } catch {
    return null
  }
}
