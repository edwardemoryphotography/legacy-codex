import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Protocol test: which rows a failed review writes. The provider, account and
// database are stubs; nothing here is evidence of a real review.
const mocks = vi.hoisted(() => ({ insert: vi.fn(), step: vi.fn(), context: vi.fn() }))
const MISSION = '11111111-1111-4111-8111-111111111111'

vi.mock('@/lib/supabase/deltaAuth', () => ({ deltaReviewer: async () => ({ userId: 'u1', url: 'https://x.test', tester: false }) }))
vi.mock('@/lib/projectReviewServer', () => ({ projectUserClient: () => ({ from: () => ({ insert: mocks.insert }) }), loadProjectContext: mocks.context }))
vi.mock('@/lib/projectReviewStore', () => ({ projectIsReviewable: () => true, cachedProjectReview: async () => null }))
vi.mock('@/lib/modelProviderChain', async original => ({ ...await original<typeof import('@/lib/modelProviderChain')>(), isModelChainConfigured: () => true, runProviderChainReviewStep: mocks.step }))
import { POST } from './route'

const post = (tier = 'routine', extra = {}) => POST(new NextRequest('https://x.test/api/delta-review', { method: 'POST', headers: { Authorization: 'Bearer t' },
  body: JSON.stringify({ missionId: MISSION, finishLine: 'Prints are hung', tier, ...extra }) }))

describe('a review that fails', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'info').mockImplementation(() => {})
    mocks.insert.mockReset().mockResolvedValue({ error: null })
    mocks.step.mockReset()
    mocks.context.mockReset().mockResolvedValue({ mission: { id: MISSION, title: 'Private title', finish_line: 'Prints are hung', state: 'active' }, sources: [], warnings: [], contextKey: 'k', lessons: [], hasEvidenceConflict: false, interventionEvidence: null, engineeringFreshness: null })
  })
  const attempts = [{ provider: 'gemini', model: 'm', reason: 'timed_out', elapsedMs: 22_000 }]

  it('leaves one row with codes and timings, and no project text', async () => {
    mocks.step.mockRejectedValue(Object.assign(new Error('Private title timed out'), { attempts }))
    expect((await post()).status).toBe(503)
    expect(mocks.insert).toHaveBeenCalledTimes(1)
    const row = mocks.insert.mock.calls[0]![0]
    expect(row).toMatchObject({ user_id: 'u1', mission_id: MISSION, type: 'delta_review_failed' })
    expect(JSON.parse(row.detail)).toMatchObject({ tier: 'routine', stage: 'review', reason: 'timed_out', answeredBy: null, attempts })
    expect(row.detail).not.toContain('Private title')
  })
  it('records an answer the gates refused', async () => {
    mocks.step.mockResolvedValue({ stopReason: 'max_tokens', toolInput: null, text: '', provider: 'openai', model: 'answering', attempts })
    expect((await post()).status).toBe(502)
    expect(JSON.parse(mocks.insert.mock.calls[0]![0].detail)).toMatchObject({ stage: 'validation', reason: 'no_structured_output', answeredBy: { provider: 'openai', model: 'answering' }, attempts })
  })
  it('names the provider of an incomplete deep draft', async () => {
    mocks.step.mockResolvedValue({ stopReason: 'max_tokens', toolInput: null, text: '', provider: 'openai', model: 'drafting', attempts })
    expect((await post('deep')).status).toBe(502)
    expect(JSON.parse(mocks.insert.mock.calls[0]![0].detail)).toMatchObject({ stage: 'draft', reason: 'draft_incomplete', answeredBy: { provider: 'openai', model: 'drafting' }, attempts })
  })
  it('keeps the draft fallbacks when the critique then fails', async () => {
    const critique = [{ provider: 'openai', model: 'c', reason: 'timed_out', elapsedMs: 9 }]
    mocks.step.mockResolvedValueOnce({ stopReason: 'end_turn', toolInput: null, text: 'draft', provider: 'openai', model: 'drafting', attempts })
      .mockRejectedValueOnce(Object.assign(new Error('timeout'), { attempts: critique }))
    expect((await post('deep')).status).toBe(503)
    expect(JSON.parse(mocks.insert.mock.calls[0]![0].detail)).toMatchObject({ stage: 'critique', answeredBy: null, attempts: [...attempts, ...critique] })
  })
  it('records a comparison whose control answer was refused, naming the control provider', async () => {
    const context = await mocks.context()
    const source = (id: string, kind: string) => ({ id, kind, label: id, missionId: MISSION, status: 'stub', text: 'stub', truncated: false })
    mocks.context.mockResolvedValue({ ...context, ruleId: 'r1', summary: { included: [], excluded: [], requested: [{ key: '#235', state: 'outside recent window' }] },
      sources: [source('lesson:r1', 'lesson'), source('evidence:requested-pull-requests', 'evidence')] })
    const fallback = [{ provider: 'anthropic', model: 'c', reason: 'timed_out', elapsedMs: 9 }]
    mocks.step.mockResolvedValueOnce({ stopReason: 'tool_use', toolInput: {}, text: '', provider: 'gemini', model: 'treatment', attempts })
      .mockResolvedValueOnce({ stopReason: 'tool_use', toolInput: {}, text: '', provider: 'openai', model: 'control', attempts: fallback })
    expect((await post('routine', { compareEvidenceKey: 'k' })).status).toBe(502)
    expect(mocks.step).toHaveBeenCalledTimes(2)
    expect(mocks.insert).toHaveBeenCalledTimes(1)
    const row = mocks.insert.mock.calls[0]![0]
    expect(row.type).toBe('delta_review_failed')
    expect(JSON.parse(row.detail)).toMatchObject({ stage: 'review', reason: 'control_invalid', answeredBy: { provider: 'openai', model: 'control' }, attempts: [...attempts, ...fallback] })
  })
  it('gives the same response when the record itself cannot be written', async () => {
    mocks.step.mockRejectedValue(new Error('timeout'))
    mocks.insert.mockRejectedValue(new Error('offline'))
    expect((await post()).status).toBe(503)
  })
})
