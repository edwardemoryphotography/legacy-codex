import { compactEvidenceSources, evidenceControl, inspectReviewPacket, NAMED_PR_SOURCE } from './reviewPacket'
import { withCurrentFreshness } from './engineeringEvidence'
import { parseProjectReview, type ProjectReview } from './projectReview'
import { unsupportedReviewAssertions } from './claimIntegrity'
import { measureTransfer } from './structuralTransfer'
import type { loadProjectContext, projectUserClient } from './projectReviewServer'

export async function cachedProjectReview(client: ReturnType<typeof projectUserClient>, userId: string, context: Awaited<ReturnType<typeof loadProjectContext>>, tier?: 'routine' | 'deep'): Promise<ProjectReview | null> {
  let reviews = client.from('mission_events').select('detail').eq('user_id', userId)
    .eq('mission_id', context.mission.id).eq('type', 'delta_reviewed')
  // Match the exact write keys from the current and previous hour before
  // taking the newest row. Another tier must not hide a reusable review.
  if (tier) {
    const hour = Math.floor(Date.now() / 3_600_000)
    const prefix = `review:${tier}:${context.contextKey}:`
    reviews = reviews.in('idempotency_key', [`${prefix}${hour}`, `${prefix}${hour - 1}`])
  }
  const cached = await reviews.order('created_at', { ascending: false }).limit(1)
  if (cached.error) throw new Error('Could not read the previous review.')
  if (!cached.data?.[0]) return null
  try {
    const previous = JSON.parse(cached.data[0].detail) as ProjectReview
    const packet = previous.tier === 'routine' ? compactEvidenceSources(context.sources).sources : context.sources
    const receipt = inspectReviewPacket(context, packet)
    if (receipt.blocked) return null
    receipt.economy = previous.evidenceReceipt?.economy
    const pair = previous.evidenceReceipt?.comparison
    if (pair) {
      const control = evidenceControl(receipt, packet)
      if (!control || previous.tier !== 'routine') return null
      const proposal = parseProjectReview(JSON.stringify(pair.baseline), control.sources, context.mission.id)
      if (!proposal || unsupportedReviewAssertions(proposal).length) return null
      receipt.control = previous.evidenceReceipt?.control
      receipt.comparison = { ...pair, baseline: proposal, withheld: control.withheld }
    }
    const valid = parseProjectReview(JSON.stringify(previous), packet, context.mission.id)
    const age = Date.now() - Date.parse(previous.reviewedAt)
    if (valid && unsupportedReviewAssertions(valid).length) return null
    if (previous.missionId !== context.mission.id || previous.finishLine !== context.mission.finish_line || previous.contextKey !== context.contextKey || !valid || !Number.isFinite(age) || age < 0 || age > 3_600_000) return null
    // Economy and Deep are different work products. Never let one restore as the other.
    if (tier && previous.tier !== tier) return null
    const candidateBaseline = previous.transferObservation?.baseline
      ? parseProjectReview(JSON.stringify(previous.transferObservation.baseline), packet.filter(source => source.kind !== 'lesson' && source.id !== NAMED_PR_SOURCE), context.mission.id) : null
    const baseline = candidateBaseline && !unsupportedReviewAssertions(candidateBaseline).length ? candidateBaseline : null
    // Recompute the classification; never trust a stored/model-written claim of
    // inheritance. Old observations without intervention provenance are unknown.
    const transferObservation = measureTransfer({ baseline, after: valid, sources: packet, lessons: context.lessons,
      missionId: context.mission.id, requestContextAdded: previous.transferObservation?.interventionBasis?.requestContextAdded !== false, reviewedAt: previous.reviewedAt, interventionEvidence: context.interventionEvidence })
    // Restore only after matching the versioned context and rebuilding its exact tier packet.
    return { ...previous, ...valid, transferObservation, evidenceReceipt: receipt,
      sources: packet,
      warnings: withCurrentFreshness(previous.warnings?.length ? previous.warnings : context.warnings, context.engineeringFreshness), cached: true }
  } catch { return null }
}

export function projectIsReviewable(context: Awaited<ReturnType<typeof loadProjectContext>>): boolean {
  return ['primary', 'secondary'].includes(context.mission.state) &&
    Boolean(context.mission.finish_line) && !context.mission.blocker && !context.mission.capacity_mismatch &&
    !context.hasEvidenceConflict
}
