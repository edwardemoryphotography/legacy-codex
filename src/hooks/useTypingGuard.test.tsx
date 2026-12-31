import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useTypingGuard } from './useTypingGuard'

function Screen() {
  useTypingGuard()
  return <><textarea aria-label="note" /><input type="checkbox" aria-label="tick" /><input readOnly aria-label="link" /></>
}
const viewport = Object.assign(new EventTarget(), { height: 800, width: 390, offsetTop: 0, scale: 1 })
const flag = () => document.documentElement.dataset.typing
const move = (height: number, offsetTop: number) => act(() => {
  Object.assign(viewport, { height, offsetTop })
  viewport.dispatchEvent(new Event('resize'))
})
let coarse = true

beforeEach(() => {
  coarse = true
  Object.assign(viewport, { height: 800, offsetTop: 0 })
  vi.useFakeTimers()
  vi.stubGlobal('visualViewport', viewport)
  vi.stubGlobal('matchMedia', () => ({ matches: coarse }))
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })

it('hides the bar while typing and until the keyboard has really gone', () => {
  const view = render(<Screen />)
  const field = view.getByLabelText('note')
  act(() => field.focus())
  expect(flag()).toBe('true')
  move(500, 120)
  act(() => { field.blur(); vi.advanceTimersByTime(20) })
  expect(flag()).toBe('true')
  move(800, 0)
  expect(flag()).toBeUndefined()
})

it('brings the bar back even if the visible area never settles', () => {
  const view = render(<Screen />)
  const field = view.getByLabelText('note')
  act(() => field.focus())
  move(500, 120)
  act(() => { field.blur(); vi.advanceTimersByTime(1100) })
  expect(flag()).toBeUndefined()
})

it('ignores controls that open no keyboard, and mouse-driven screens', () => {
  const view = render(<Screen />)
  act(() => view.getByLabelText('tick').focus())
  expect(flag()).toBeUndefined()
  act(() => view.getByLabelText('link').focus())
  expect(flag()).toBeUndefined()
  view.unmount()
  coarse = false
  const desktop = render(<Screen />)
  act(() => desktop.getByLabelText('note').focus())
  expect(flag()).toBeUndefined()
})
