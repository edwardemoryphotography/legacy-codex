import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it } from 'vitest'
import { ActionBtn, Badge, Input, Tag, Textarea } from './ui'

afterEach(cleanup)

it('passes accessible names and pressed state through to the real controls', () => {
  render(<>
    <Input aria-label="Finish line for Ship prints" placeholder="Exact finish line…" />
    <Textarea aria-label="Ask about your missions" placeholder="Ask anything…" />
    <ActionBtn aria-pressed>Map</ActionBtn>
  </>)
  expect(screen.getByRole('textbox', { name: 'Finish line for Ship prints' })).toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'Ask about your missions' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Map', pressed: true })).toBeInTheDocument()
})

it('puts a base under the badge tint so the page background cannot dull it', () => {
  expect(renderToStaticMarkup(<Badge tone="amber">Personal</Badge>))
    .toContain('background:linear-gradient(var(--amber-soft), var(--amber-soft)) var(--badge-base, transparent)')
  expect(renderToStaticMarkup(<Tag variant="open">Open</Tag>)).toContain('var(--badge-base, transparent)')
})
