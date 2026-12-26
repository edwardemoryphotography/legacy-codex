import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { ActionBtn, Input, Textarea } from './ui'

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
