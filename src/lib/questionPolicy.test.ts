import { describe, expect, it } from 'vitest'
import { homeRequest, isLens } from './homeRequest'
import { questionPolicy } from './questionPolicy'

// Public-safe excerpts from the December 12 v23 recording. These exercise
// request construction only, never simulate an owner account or model answer.
describe('v23 conversation controls', () => {
  const question = 'Scale to 1 million users with $0 budget'
  it('keeps the directive intact and the operation separate', () => {
    for (const lens of ['memory', 'router', 'inhibition'] as const) {
      expect(homeRequest(lens, question)).toMatchObject({ mode: 'question', lens, question })
      expect(isLens(lens)).toBe(true)
      expect(questionPolicy(lens)).toContain('Strategic Delta')
    }
    expect(isLens(question)).toBe(false)
    expect(homeRequest(null, question)).not.toHaveProperty('lens')
  })
  it('applies different instructions and permits intent changes even after a veto', () => {
    expect(questionPolicy('memory')).toContain('recall')
    expect(questionPolicy('router')).toContain('one move')
    expect(questionPolicy('inhibition')).toContain('assumption')
    expect(questionPolicy()).toContain('demonstration')
    expect(questionPolicy()).toContain('established')
  })
})


it('keeps a demonstration separate from the next action', () => {
  const question = 'Scale to 1 million users with $0 budget'
  expect(homeRequest('demo', question)).toEqual({ mode: 'question', question, demo: true, label: 'Demonstration' })
})
