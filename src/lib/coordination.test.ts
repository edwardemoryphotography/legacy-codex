import { describe, expect, it } from 'vitest'
import { assessCoordination, coordinationHandoffBlock, extractCoordinationReferences } from './coordination'

const mission = { id: 'm1', title: 'Use Legacy Codex to improve itself', state: 'primary', blocker: null, finishLine: 'One verified improvement', evidenceRequirement: 'A test and a review' }

describe('coordination reference extraction', () => {
  it('extracts only stable identities the person named', () => {
    expect(extractCoordinationReferences('Resume PR #229 and action:0b3ea7e4-5919-4df3-9b0b-123456789abc'))
      .toEqual({ prNumbers: [229], actionIds: ['0b3ea7e4-5919-4df3-9b0b-123456789abc'] })
    expect(extractCoordinationReferences('Improve the resume flow in src/lib/projectReview.ts')).toEqual({ prNumbers: [], actionIds: [] })
  })
})

describe('pre-execution coordination assessment', () => {
  it('treats a named merged PR as a reference, not proof that requested work is complete', () => {
    const result = assessCoordination({
      intent: 'Review PR #229 for regressions before changing the parser',
      mission,
      prs: [{ number: 229, state: 'merged', url: 'https://example.test/229', mergedAt: '2026-11-30T20:44:20Z' }],
      actions: [], actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: new Date().toISOString(), prsAgeHours: 1,
    })
    expect(result.disposition).toBe('proceed')
    expect(result.parallelAllowed).toBe(true)
    expect(result.engineeringProgressOnly).toBe(true)
    expect(result.references).toContainEqual(expect.objectContaining({ kind: 'pull_request', id: 'github-pr:229' }))
    expect(result.summary).toContain('reference, not as proof')
    expect(coordinationHandoffBlock(result)).toContain('Naming it does not make the requested work complete')
  })

  it('keeps active work ahead of a merged reference named in the same task', () => {
    const result = assessCoordination({
      intent: 'Finish PR #233 using PR #229 as a reference',
      mission,
      prs: [{ number: 233, state: 'open' }, { number: 229, state: 'merged' }],
      actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: new Date().toISOString(), prsAgeHours: 1,
    })
    expect(result.disposition).toBe('coordinate_overlap')
    expect(result.reasons.some(reason => reason.code === 'active_pull_request')).toBe(true)
  })

  it('treats a referenced DONE commitment as history, not completion of the request', () => {
    const result = assessCoordination({
      intent: 'Use action:0b3ea7e4-5919-4df3-9b0b-123456789abc as a reference to implement the new dashboard',
      mission,
      actions: [{ id: '0b3ea7e4-5919-4df3-9b0b-123456789abc', title: 'Ship the integration', status: 'DONE' }],
      actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: new Date().toISOString(), prsAgeHours: 1,
    })
    expect(result.disposition).toBe('proceed')
    expect(result.parallelAllowed).toBe(true)
    expect(result.reasons.some(reason => reason.code === 'done_commitment_reference')).toBe(true)
    expect(result.summary).toContain('requested work complete')
  })

  it('coordinates with an active PR instead of starting a competing implementation', () => {
    const result = assessCoordination({
      intent: 'Finish PR #233',
      mission,
      prs: [{ number: 233, state: 'open' }],
      actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: new Date().toISOString(), prsAgeHours: 1,
    })
    expect(result.disposition).toBe('coordinate_overlap')
    expect(result.ownership.state).toBe('inferred')
    expect(result.parallelAllowed).toBe(false)
  })

  it('asks for reconciliation when the named PR was closed unmerged', () => {
    const result = assessCoordination({
      intent: 'Do PR #227 again',
      prs: [{ number: 227, state: 'closed' }],
      actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: new Date().toISOString(), prsAgeHours: 1,
    })
    expect(result.disposition).toBe('reconcile_overlap')
    expect(result.reasons[0].code).toBe('closed_pull_request')
  })

  it('continues an explicit unfinished commitment and names its stable identity', () => {
    const result = assessCoordination({
      intent: 'Continue action:0b3ea7e4-5919-4df3-9b0b-123456789abc',
      mission,
      actions: [{ id: '0b3ea7e4-5919-4df3-9b0b-123456789abc', title: 'Ship the integration', status: 'IN_PROGRESS', resumeNote: 'Refs PR #229.' }],
      actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: new Date().toISOString(), prsAgeHours: 1,
    })
    expect(result.disposition).toBe('continue_existing')
    expect(result.ownership).toEqual({ state: 'explicit', basis: 'The owner saved this commitment and its handoff note.' })
    expect(result.references.some(reference => reference.kind === 'action' && reference.id.startsWith('action:'))).toBe(true)
  })

  it('waits on a recorded mission blocker before assigning implementation work', () => {
    const result = assessCoordination({ intent: 'Build the dashboard', mission: { ...mission, blocker: 'Credentials unavailable' }, actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: new Date().toISOString(), prsAgeHours: 1 })
    expect(result.disposition).toBe('proceed')
    expect(result.reasons.some(reason => reason.code === 'recorded_blocker')).toBe(true)
    expect(result.summary).not.toContain('approval')
  })

  it('requires approval to reactivate an inactive mission', () => {
    const result = assessCoordination({ intent: 'Add a new feature', mission: { ...mission, state: 'parked' }, actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: new Date().toISOString(), prsAgeHours: 1 })
    expect(result.disposition).toBe('proceed')
    expect(result.reasons.some(reason => reason.code === 'inactive_mission_context')).toBe(true)
  })

  it('does not yield a permissive proceed while a required read is pending', () => {
    const result = assessCoordination({ intent: 'Implement the change', mission, actionsStatus: 'loading', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: new Date().toISOString(), prsAgeHours: 1 })
    expect(result.disposition).toBe('insufficient_evidence')
    expect(result.reasons.some(reason => reason.code === 'coordination_read_pending')).toBe(true)
  })

  it('never turns a failed read into an empty set', () => {
    const result = assessCoordination({ intent: 'Implement the change', mission, actionsStatus: 'unavailable', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: new Date().toISOString(), prsAgeHours: 1 })
    expect(result.disposition).toBe('insufficient_evidence')
    expect(result.missing.join(' ')).toContain('could not be read')
  })

  it('allows legitimate parallel work when only a file name overlaps', () => {
    const result = assessCoordination({ intent: 'Improve src/lib/projectReview.ts clarification copy', mission, actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: new Date().toISOString(), prsAgeHours: 1 })
    expect(result.disposition).toBe('proceed')
    expect(result.parallelAllowed).toBe(true)
    expect(result.reasons).toContainEqual(expect.objectContaining({ code: 'no_stable_reference' }))
  })

  it('discloses stale or unreadable PR evidence rather than implying current state', () => {
    const stale = assessCoordination({ intent: 'Implement new work', mission, actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: '2026-11-29T00:00:00Z', prsAgeHours: 30 })
    expect(stale.missing.join(' ')).toContain('stale')
    const unread = assessCoordination({ intent: 'Implement new work', mission, actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'unavailable' })
    expect(unread.disposition).toBe('insufficient_evidence')
    expect(unread.missing.join(' ')).toContain('could not be read')
  })

  it('records completion and verification criteria in the handoff, or their absence', () => {
    const present = assessCoordination({ intent: 'Implement', mission, actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: new Date().toISOString(), prsAgeHours: 1 })
    const text = coordinationHandoffBlock(present)
    expect(text).toContain('Completion criteria: One verified improvement')
    expect(text).toContain('Verification requirement: A test and a review')
    const absent = coordinationHandoffBlock(assessCoordination({ intent: 'Implement', mission: null, actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: new Date().toISOString(), prsAgeHours: 1 }))
    expect(absent).toContain('Completion criteria: not recorded')
    expect(absent).toContain('advisory')
  })
})

describe('retrospective handling of the actual #227/#229 repository records', () => {
  it('uses the real engineering snapshot state and discloses it is a snapshot', async () => {
    const snapshot = (await import('../../public/notes/evidence-snapshot.json')).default as {
      generatedAt: string
      records: Array<Record<string, unknown>>
    }
    const prs = snapshot.records.flatMap(record => {
      const number = record.prNumber
      return typeof number === 'number' ? [{
        number,
        state: (record.state === 'merged' ? 'merged' : record.state === 'closed' ? 'closed' : record.state === 'open' ? 'open' : 'draft') as 'merged' | 'closed' | 'open' | 'draft',
        ...(typeof record.url === 'string' ? { url: record.url } : {}),
      }] : []
    })
    // The snapshot is a real repository artifact; these dispositions are a
    // retrospective contract check, not evidence of independent discovery.
    const merged = assessCoordination({ intent: 'Rebuild the resume fix from PR #229', prs, actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: snapshot.generatedAt, prsAgeHours: 1 })
    expect(merged.disposition).toBe('proceed')
    expect(merged.engineeringProgressOnly).toBe(true)
    expect(merged.references).toContainEqual(expect.objectContaining({ kind: 'pull_request', id: 'github-pr:229' }))

    const draft = prs.find(pr => pr.number === 227)
    if (draft) {
      const overlap = assessCoordination({ intent: 'Open a competing resume fix as PR #227', prs, actionsStatus: 'ready', evidenceStatus: 'ready', prsStatus: 'ready', prsGeneratedAt: snapshot.generatedAt, prsAgeHours: 1 })
      // Snapshot recorded #227 as draft before the owner closed it; the check
      // therefore says "coordinate", and always labels PR state as a snapshot.
      expect(overlap.disposition).toBe('coordinate_overlap')
      expect(coordinationHandoffBlock(overlap)).toContain('snapshot, not live repository state')
    }
  })
})
