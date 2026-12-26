import { expect, it } from 'vitest'
import { buildTaskRoute, routeTokens } from './taskRouting'

// Owner's December 23 saved step. The URL is the object of the message.
const task = 'Text Beau and Bear https://legacy-codex.vercel.app/ and ask each to try it on one real problem in their business.'
const context = { mission: null, missionStatus: 'unavailable', evidence: [], evidenceStatus: 'unavailable' } as const
const options = { currentTool: 'Codex', stayHere: false, hybrid: false, priority: 'balanced' } as const

it('routes the actual outreach task by intent, without treating the link as a release', () => {
  const route = buildTaskRoute(task, { ...context, evidence: [] }, options, {})
  expect(routeTokens(task)).not.toContain('vercel')
  expect(route.primary.key).toBe('documentation')
  expect(route.primary.prompt).toContain(task)
  expect(route.primary.prompt).not.toContain('Deploy & release')
})
