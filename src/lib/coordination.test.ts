import { describe, expect, it } from 'vitest'
import {
  assessCoordination, coordinationHandoffBlock, extractCoordinationReferences, prRepository, SNAPSHOT_MAX_AGE_HOURS,
} from './coordination'

const mission = {
  id: 'm1', title: 'Use Legacy Codex to improve itself', state: 'primary', blocker: null,
  finishLine: 'One verified improvement', evidenceRequirement: 'A test and a review',
}
const fresh = { actionsStatus: 'ready' as const, evidenceStatus: 'ready' as const, prsStatus: 'ready' as const, prsGeneratedAt: '2026-12-01T06:00:00Z', prsAgeHours: 1 }

function assess(overrides: Partial<Parameters<typeof assessCoordination>[0]>) {
  const { mission: overrideMission, ...rest } = overrides
  return assessCoordination({ intent: 'Implement the change', mission: overrideMission ?? mission, ...fresh, ...rest })
}

describe('canonical reference extraction', () => {
  it('requires numeric boundaries and repository qualification where available', () => {
    expect(extractCoordinationReferences('Finish #229, then review #1229 and PR #22')).toEqual({
      prRefs: [{ number: 229, repository: null }, { number: 1229, repository: null }, { number: 22, repository: null }],
      actionIds: [],
    })
    expect(extractCoordinationReferences('edwardemoryphotography/legacy-codex#229 and action:0b3ea7e4-5919-4df3-9b0b-123456789abc')).toEqual({
      prRefs: [{ number: 229, repository: 'edwardemoryphotography/legacy-codex' }],
      actionIds: ['0b3ea7e4-5919-4df3-9b0b-123456789abc'],
    })
    expect(extractCoordinationReferences('Improve src/lib/projectReview.ts')).toEqual({ prRefs: [], actionIds: [] })
  })

  it('derives a canonical repository only from explicit fields', () => {
    expect(prRepository({ repository: 'github:Owner/Repo' })).toBe('owner/repo')
    expect(prRepository({ url: 'https://github.com/owner/repo/pull/9' })).toBe('owner/repo')
    expect(prRepository({})).toBeNull()
  })
})

describe('pre-execution coordination assessment', () => {
  it('coordinates with active work and records unknown, not inferred, agent ownership', () => {
    const result = assess({ intent: 'Finish PR #233', prs: [{ number: 233, repository: 'owner/repo', state: 'open' }] })
    expect(result.disposition).toBe('coordinate_overlap')
    expect(result.parallelAllowed).toBe(false)
    expect(result.ownership).toEqual(expect.objectContaining({ owner: 'unknown', executionState: 'in-progress', historical: false }))
    expect(result.references).toContainEqual(expect.objectContaining({ kind: 'pull_request', id: 'github-pr:owner/repo#233' }))
  })

  it('keeps merged work a reference, never completion', () => {
    const result = assess({ intent: 'Review PR #229 before changing the parser', prs: [{ number: 229, repository: 'owner/repo', state: 'merged' }] })
    expect(result.disposition).toBe('proceed')
    expect(result.parallelAllowed).toBe(true)
    expect(result.engineeringProgressOnly).toBe(true)
    expect(result.ownership).toEqual(expect.objectContaining({ executionState: 'done', historical: true }))
    expect(result.summary).toContain('reference, not as proof')
    expect(coordinationHandoffBlock(result)).toContain('Naming it does not make the requested work complete')
  })

  it('keeps active work ahead of a merged reference named in the same task', () => {
    const result = assess({
      intent: 'Finish PR #233 using PR #229 as a reference',
      prs: [{ number: 233, state: 'open' }, { number: 229, state: 'merged' }],
    })
    expect(result.disposition).toBe('coordinate_overlap')
    expect(result.reasons.some(reason => reason.code === 'active_pull_request')).toBe(true)
  })

  it('reconciles closed work and marks it historical', () => {
    const result = assess({ intent: 'Do PR #227 again', prs: [{ number: 227, state: 'closed' }] })
    expect(result.disposition).toBe('reconcile_overlap')
    expect(result.ownership).toEqual(expect.objectContaining({ executionState: 'done', historical: true }))
  })

  it('finds a relevant second commitment instead of trusting the first unfinished row', () => {
    const result = assess({
      intent: 'Continue the resume identity repair for PR #229',
      actions: [
        { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', title: 'Unrelated dashboard work', status: 'TODO' },
        { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', title: 'Resume identity repair', status: 'IN_PROGRESS', resumeNote: 'Refs owner/repo#229.' },
      ],
      prs: [{ number: 229, repository: 'owner/repo', state: 'merged' }],
    })
    expect(result.disposition).toBe('continue_existing')
    expect(result.references).toContainEqual(expect.objectContaining({ id: 'action:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' }))
    expect(result.reasons.some(reason => reason.code === 'other_open_commitment')).toBe(true)
    expect(result.ownership).toEqual(expect.objectContaining({ owner: 'human', executionState: 'in-progress' }))
  })

  it('continues an explicitly named unfinished commitment', () => {
    const result = assess({
      intent: 'Continue action:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      actions: [{ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', title: 'Ship the integration', status: 'TODO' }],
    })
    expect(result.disposition).toBe('continue_existing')
    expect(result.ownership).toEqual(expect.objectContaining({ owner: 'human', executionState: 'not-started' }))
  })

  it('does not match a note by substring or partial number', () => {
    const base = {
      intent: 'Implement new dashboard after PR #229',
      actions: [{ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', title: 'Old work', status: 'IN_PROGRESS' as const, resumeNote: 'See PR #1229 for the previous approach.' }],
      prs: [{ number: 229, repository: 'owner/repo', state: 'merged' as const }],
    }
    expect(assess(base).disposition).toBe('proceed')
    const exact = assess({
      ...base,
      actions: [{ ...base.actions[0], resumeNote: 'Refs owner/repo#229.' }],
    })
    expect(exact.disposition).toBe('continue_existing')
  })

  it('keeps a named DONE commitment as history, not completion', () => {
    const result = assess({
      intent: 'Use action:dddddddd-dddd-4ddd-8ddd-dddddddddddd as a reference',
      actions: [{ id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', title: 'Ship the integration', status: 'DONE' }],
    })
    expect(result.disposition).toBe('proceed')
    expect(result.parallelAllowed).toBe(true)
    expect(result.reasons.some(reason => reason.code === 'done_commitment_reference')).toBe(true)
    expect(result.ownership).toEqual(expect.objectContaining({ owner: 'human', executionState: 'done', historical: true }))
  })

  it('does not issue a proceed conclusion while a read is pending, failed, stale or unresolved', () => {
    const pending = assess({ actionsStatus: 'loading' })
    expect(pending.disposition).toBe('insufficient_evidence')
    expect(pending.completeness).toBe('incomplete')
    expect(pending.reasons.some(reason => reason.code === 'coordination_read_pending')).toBe(true)

    const failed = assess({ actionsStatus: 'unavailable' })
    expect(failed.disposition).toBe('insufficient_evidence')

    const stale = assess({ prsGeneratedAt: '2026-11-29T00:00:00Z', prsAgeHours: SNAPSHOT_MAX_AGE_HOURS + 1 })
    expect(stale.disposition).toBe('insufficient_evidence')
    expect(stale.freshness.state).toBe('stale')
    expect(stale.missing.join(' ')).toContain('stale')

    const unknownAge = assess({ prsGeneratedAt: null, prsAgeHours: null })
    expect(unknownAge.disposition).toBe('insufficient_evidence')
    expect(unknownAge.freshness.state).toBe('unknown')

    const unresolved = assess({ intent: 'Fix PR #9999', prs: [] })
    expect(unresolved.disposition).toBe('insufficient_evidence')
    expect(unresolved.missing.join(' ')).toContain('PR #9999')
  })

  it('does not let a blocker or parked mission become an authorization gate', () => {
    const blocked = assess({ intent: 'Build the dashboard', mission: { ...mission, blocker: 'Credentials unavailable' } })
    expect(blocked.disposition).toBe('proceed')
    expect(blocked.reasons.some(reason => reason.code === 'recorded_blocker')).toBe(true)
    expect(blocked.summary).not.toContain('approval')

    const parked = assess({ intent: 'Add a feature', mission: { ...mission, state: 'parked' } })
    expect(parked.disposition).toBe('proceed')
    expect(parked.reasons.some(reason => reason.code === 'inactive_mission_context')).toBe(true)
  })

  it('allows legitimate parallel work and says discovery is identity-only', () => {
    const result = assess({ intent: 'Improve src/lib/projectReview.ts clarification copy' })
    expect(result.disposition).toBe('proceed')
    expect(result.parallelAllowed).toBe(true)
    expect(result.discovery).toBe('exact-identity')
    expect(result.completeness).toBe('complete')
    expect(result.reasons).toContainEqual(expect.objectContaining({ code: 'no_stable_reference' }))
  })

  it('keeps the durable handoff bounded while retaining required fields under adversarial volume', () => {
    const longTitle = 'A' + 'x'.repeat(118)
    const result = assessCoordination({
      intent: 'Continue action:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      mission: null,
      actions: Array.from({ length: 20 }, (_, index) => ({
        id: `${String(index).padStart(8, '0')}-bbbb-4bbb-8bbb-bbbbbbbbbbbb`,
        title: `${longTitle} ${index}`,
        status: 'TODO' as const,
        resumeNote: `Refs owner/repo#${229 + index}.`,
      })),
      prs: Array.from({ length: 20 }, (_, index) => ({ number: 229 + index, repository: 'owner/repo', state: 'open' as const })),
      ...fresh,
    })
    const block = coordinationHandoffBlock(result)
    expect(block.length).toBeLessThanOrEqual(4_000)
    expect(block).toContain('Coordination check (pre-execution, advisory)')
    expect(block).toContain('Discovery: exact-identity')
    expect(block).toContain('- Completeness:')
    expect(block).toContain('- Completion criteria: not recorded')
    expect(block).toContain('- Verification requirement: not recorded')
    expect(block).toContain('- Evidence freshness:')
    expect(block).toContain('- Missing or unresolved:')
    expect(block.trim().endsWith('- This check is advisory. It does not execute, assign, approve, save or verify work.')).toBe(true)
  })

  it('reserves reference space before optional reasons and reports omissions', () => {
    const longUnrelated = 'U' + 'y'.repeat(118)
    const result = assess({
      intent: 'Finish PR #233',
      actions: [
        { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', title: 'First linked commitment', status: 'TODO', resumeNote: 'Refs owner/repo#233.' },
        { id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', title: 'Second linked commitment', status: 'IN_PROGRESS', resumeNote: 'Also owner/repo#233.' },
        ...Array.from({ length: 8 }, (_, index) => ({
          id: `${String(index).padStart(8, '0')}-9999-4999-8999-999999999999`,
          title: `${longUnrelated} ${index}`,
          status: 'TODO' as const,
        })),
      ],
      prs: [{ number: 233, repository: 'owner/repo', state: 'open' }],
    })
    const block = coordinationHandoffBlock(result)
    expect(block.length).toBeLessThanOrEqual(4_000)
    expect(block).toContain('- References:')
    expect(block).toContain('action:eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')
    expect(block).toContain('action:ffffffff-ffff-4fff-8fff-ffffffffffff')
    expect(block).toContain('Evidence freshness:')
    expect(block).toContain('This check is advisory')
  })

  it('preserves every canonical reference for the assembler instead of truncating the assessment', () => {
    const linked = Array.from({ length: 11 }, (_, index) => ({
      id: `${String(index).padStart(8, '0')}-cccc-4ccc-8ccc-cccccccccccc`,
      title: `Linked commitment ${index}`,
      status: 'TODO' as const,
      resumeNote: 'Refs owner/repo#100.',
    }))
    const result = assess({ intent: 'Finish PR #100', actions: linked, prs: [{ number: 100, repository: 'owner/repo', state: 'open' }] })
    expect(result.references.filter(reference => reference.kind === 'action')).toHaveLength(11)
    expect(result.missing.join(' ')).not.toContain('omitted')
    expect(result.references).toContainEqual(expect.objectContaining({ id: 'action:00000010-cccc-4ccc-8ccc-cccccccccccc' }))
  })

  it('keeps the reported size bound and omits disclosed entries under mixed volume', () => {
    const linked = Array.from({ length: 5 }, (_, index) => ({
      id: `${String(index).padStart(8, '0')}-dddd-4ddd-8ddd-dddddddddddd`,
      title: 'D' + 'z'.repeat(118),
      status: 'TODO' as const,
      resumeNote: 'Refs owner/repo#100.',
    }))
    const unrelated = Array.from({ length: 7 }, (_, index) => ({
      id: `${String(index + 20).padStart(8, '0')}-eeee-4eee-8eee-eeeeeeeeeeee`,
      title: 'U' + 'y'.repeat(118),
      status: 'TODO' as const,
    }))
    const result = assess({
      intent: 'Finish owner/repo#100 owner/repo#101 owner/repo#102 owner/repo#103 and #9001 #9002 #9003 #9004 #9005',
      prs: [100, 101, 102, 103].map(number => ({ number, repository: 'owner/repo', state: 'open' as const })),
      actions: [...linked, ...unrelated],
    })
    const block = coordinationHandoffBlock(result)
    expect(block.length).toBeLessThanOrEqual(4_000)
    expect(block).toContain('- Evidence freshness:')
    expect(block.trim().endsWith('- This check is advisory. It does not execute, assign, approve, save or verify work.')).toBe(true)
  })

  it('surfaces linked commitments even when an active PR drives the disposition', () => {
    const result = assess({
      intent: 'Finish PR #233',
      actions: [
        { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', title: 'First linked commitment', status: 'TODO', resumeNote: 'Refs owner/repo#233.' },
        { id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', title: 'Second linked commitment', status: 'IN_PROGRESS', resumeNote: 'Also owner/repo#233.' },
        { id: '99999999-9999-4999-8999-999999999999', title: 'Unrelated', status: 'TODO' },
      ],
      prs: [{ number: 233, repository: 'owner/repo', state: 'open' }],
    })
    expect(result.disposition).toBe('coordinate_overlap')
    expect(result.references).toContainEqual(expect.objectContaining({ id: 'action:eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' }))
    expect(result.references).toContainEqual(expect.objectContaining({ id: 'action:ffffffff-ffff-4fff-8fff-ffffffffffff' }))
    expect(result.reasons.some(reason => reason.code === 'existing_commitments_with_active_work')).toBe(true)
    expect(result.reasons.some(reason => reason.code === 'multiple_relevant_commitments')).toBe(true)
    expect(result.reasons.some(reason => reason.code === 'other_open_commitment')).toBe(true)
  })
})

describe('retrospective handling of the actual #227/#229 repository records', () => {
  // Frozen historical records from the bridge before its rolling window dropped
  // these numbers (last seen on main tip 6721bec / generatedAt 2026-12-03). The
  // live file is rewritten without CI and keeps ~20 recent PRs, so #227/#229
  // cannot remain a hard dependency of CI.
  const historicalResumePrs = [
    {
      number: 229,
      repository: 'edwardemoryphotography/legacy-codex',
      state: 'merged' as const,
      url: 'https://github.com/edwardemoryphotography/legacy-codex/pull/229',
    },
    {
      number: 227,
      repository: 'edwardemoryphotography/legacy-codex',
      state: 'closed' as const,
      url: 'https://github.com/edwardemoryphotography/legacy-codex/pull/227',
    },
  ]

  it('treats the historical #227/#229 resume records as reference, not completion', () => {
    const merged = assess({ intent: 'Rebuild the resume fix from PR #229', prs: historicalResumePrs })
    expect(merged.disposition).toBe('proceed')
    expect(merged.engineeringProgressOnly).toBe(true)
    expect(merged.references).toContainEqual(expect.objectContaining({ kind: 'pull_request', id: expect.stringContaining('#229') }))

    const overlap = assess({ intent: 'Open a competing resume fix as PR #227', prs: historicalResumePrs })
    expect(overlap.disposition).toBe('reconcile_overlap')
    expect(coordinationHandoffBlock(overlap)).toContain('periodic snapshot, not live repository state')
  })

  it('uses the real engineering snapshot state and discloses it is a snapshot', async () => {
    const snapshot = (await import('../../public/notes/evidence-snapshot.json')).default as {
      generatedAt: string
      records: Array<Record<string, unknown>>
    }
    const prs = snapshot.records.flatMap(record => {
      const number = record.prNumber
      return typeof number === 'number' ? [{
        number,
        repository: typeof record.source === 'string' ? /^github:([^#]+)#\d+$/.exec(record.source)?.[1] ?? null : null,
        state: (record.state === 'merged' ? 'merged' : record.state === 'closed' ? 'closed' : record.state === 'open' ? 'open' : 'draft') as 'merged' | 'closed' | 'open' | 'draft',
        ...(typeof record.url === 'string' ? { url: record.url } : {}),
      }] : []
    })
    // Bridge rewrites this file without CI and may drop older PR numbers from
    // its rolling window. Prefer the historical resume PRs when present;
    // otherwise exercise the same contract against whatever the live file still
    // records so CI stays green without freezing specific numbers.
    const historicalMerged = prs.find(pr => pr.number === 229)
    const liveMerged = historicalMerged ?? prs.find(pr => pr.state === 'merged')
    expect(liveMerged).toBeTruthy()
    const mergedAsk = assess({ intent: `Rebuild the resume fix from PR #${liveMerged!.number}`, prs })
    if (liveMerged!.state === 'merged') {
      expect(mergedAsk.disposition).toBe('proceed')
      expect(mergedAsk.engineeringProgressOnly).toBe(true)
      expect(mergedAsk.references).toContainEqual(expect.objectContaining({
        kind: 'pull_request',
        id: expect.stringContaining(`#${liveMerged!.number}`),
      }))
    } else {
      expect(mergedAsk.disposition).toBe(
        liveMerged!.state === 'closed' ? 'reconcile_overlap' : 'coordinate_overlap',
      )
    }

    // Named historical PR absent from the rolling window is unresolved, not
    // silent proceed — that is the Dec 9 failure mode on #244 / main.
    if (!historicalMerged) {
      const rolledOff = assess({ intent: 'Rebuild the resume fix from PR #229', prs })
      expect(rolledOff.disposition).toBe('insufficient_evidence')
      expect(rolledOff.reasons.some(reason => reason.code === 'unresolved_reference')).toBe(true)
    }

    const prior = prs.find(pr => pr.number === 227)
      ?? prs.find(pr => pr.state === 'closed' || pr.state === 'open' || pr.state === 'draft')
    if (prior) {
      const overlap = assess({ intent: `Open a competing resume fix as PR #${prior.number}`, prs })
      // Disposition follows the recorded state: open/draft → coordinate;
      // closed unmerged → reconcile; merged → proceed as reference only.
      expect(overlap.disposition).toBe(
        prior.state === 'closed'
          ? 'reconcile_overlap'
          : prior.state === 'merged'
            ? 'proceed'
            : 'coordinate_overlap',
      )
      expect(coordinationHandoffBlock(overlap)).toContain('periodic snapshot, not live repository state')
    }
  })
})
