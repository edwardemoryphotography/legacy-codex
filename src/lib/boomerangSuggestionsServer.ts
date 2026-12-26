import { entityItem, linkRefs, MAX_BOOMERANG_ITEMS, missionItem, type BoomerangItem, type BoomerangLink } from './boomerangSuggestions'
import type { projectUserClient } from './projectReviewServer'

export interface BoomerangSources { items: BoomerangItem[]; links: BoomerangLink[]; truncated: boolean }

// Reads through the caller's own RLS client, filtered by user id on top of RLS.
// Throws when any read fails: without all three, a candidate can be neither
// checked against real items nor compared with saved connections. The signal
// bounds the reads, so a stalled one cannot use up the model's time.
export async function loadBoomerangSources(client: ReturnType<typeof projectUserClient>, userId: string, signal: AbortSignal): Promise<BoomerangSources> {
  const [missions, nodes, links] = await Promise.all([
    client.from('missions').select('id,title,why,finish_line,blocker').eq('user_id', userId).order('updated_at', { ascending: false }).limit(MAX_BOOMERANG_ITEMS + 1).abortSignal(signal),
    client.from('territory_nodes').select('id,kind,label,description,cluster').eq('user_id', userId).order('updated_at', { ascending: false }).limit(MAX_BOOMERANG_ITEMS + 1).abortSignal(signal),
    client.from('territory_links').select('from_kind,from_id,to_kind,to_id,relation').eq('user_id', userId).order('created_at', { ascending: false }).limit(1000).abortSignal(signal),
  ])
  if (missions.error || nodes.error || links.error) throw new Error('Saved Territory could not be read.')
  return {
    items: [
      ...(missions.data ?? []).slice(0, MAX_BOOMERANG_ITEMS).map(missionItem),
      ...(nodes.data ?? []).slice(0, MAX_BOOMERANG_ITEMS).map(entityItem),
    ],
    links: (links.data ?? []).map(linkRefs),
    truncated: (missions.data?.length ?? 0) > MAX_BOOMERANG_ITEMS || (nodes.data?.length ?? 0) > MAX_BOOMERANG_ITEMS,
  }
}
