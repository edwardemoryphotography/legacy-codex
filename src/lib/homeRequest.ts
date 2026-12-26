// A one-turn operation, never a mission mutation or provider choice.
export const lenses = {
  memory: { label: 'Memory', hint: 'Recall the evidence and flag what’s missing.' },
  router: { label: 'Router', hint: 'Choose one move and explain why it comes first.' },
  inhibition: { label: 'Inhibition', hint: 'Challenge the weakest assumption.' },
} as const
export type Lens = keyof typeof lenses
export function isLens(value: unknown): value is Lens {
  return typeof value === 'string' && Object.hasOwn(lenses, value)
}

export const DEMO_LABEL = 'Demonstration'
export type HomeTool = Lens | 'demo' | 'brief' | 'triage' | 'ask' | 'prompt'
export const QUESTION_LIMIT = 8000
const PROMPT_HELP = 'Help me write a clear, specific prompt an AI can act on, for this: '
export const PROMPT_LIMIT = QUESTION_LIMIT - PROMPT_HELP.length
export function promptHelpQuestion(text: string) {
  return PROMPT_HELP + text.slice(0, PROMPT_LIMIT)
}

/** Text is intent. A text-free tool never silently consumes a question. */
export function homeRequest(tool: HomeTool | null, text: string): { mode: 'question' | 'daily_brief' | 'triage'; question?: string; lens?: Lens; demo?: true; label: string } {
  const question = text.trim()
  if (question && tool === 'demo') return { mode: 'question', question, demo: true, label: DEMO_LABEL }
  if (question && isLens(tool)) return { mode: 'question', question, lens: tool, label: lenses[tool].label }
  if (tool === 'prompt' && question) return { mode: 'question', question: promptHelpQuestion(question), label: 'Prompt help' }
  if (question) return { mode: 'question', question, label: 'Ask Codex' }
  if (tool === 'brief') return { mode: 'daily_brief', label: 'Daily Brief' }
  if (tool === 'triage') return { mode: 'triage', label: 'Triage' }
  return { mode: 'question', question: '', label: 'Ask Codex' }
}

/** Keep the selected Primary inside the same bounded, aligned context roster. */
export function homeMissionRoster<T extends { id: string; state: string }>(missions: T[]): T[] {
  const primary = missions.find(mission => mission.state === 'primary')
  return (primary ? [primary, ...missions.filter(mission => mission.id !== primary.id)] : missions).slice(0, 40)
}
