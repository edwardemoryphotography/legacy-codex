import { describe, it, expect, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import {
  ActionBtn,
  ActionChip,
  Badge,
  Card,
  FieldLabel,
  HelperLine,
  Input,
  SectionSubtitle,
  SectionTitle,
  Select,
  Tag,
  Textarea,
} from './ui'

describe('ui.tsx Living Aurora primitives', () => {
  it('renders class-driven Card without inline glass overrides and forwards highlight/ARIA', () => {
    render(
      <Card id="focus-card" role="region" aria-label="Primary focus" highlight="teal" className="custom-card">
        Focus body
      </Card>,
    )
    const card = screen.getByRole('region', { name: 'Primary focus' })
    expect(card).toHaveAttribute('id', 'focus-card')
    expect(card).toHaveAttribute('data-highlight', 'teal')
    expect(card).toHaveClass('card', 'ui-card', 'custom-card')
    expect(card.style.background).toBe('')
    expect(card.style.backdropFilter).toBe('')
  })

  it('renders SectionTitle, SectionSubtitle, FieldLabel, and HelperLine with semantic classes', () => {
    render(
      <>
        <SectionTitle as="h3" id="sec-heading">Mission Workspace</SectionTitle>
        <SectionSubtitle>Active focus details</SectionSubtitle>
        <FieldLabel htmlFor="next-step">Next step</FieldLabel>
        <HelperLine variant="error" role="alert">Required field</HelperLine>
      </>,
    )
    const heading = screen.getByRole('heading', { level: 3, name: 'Mission Workspace' })
    expect(heading).toHaveClass('ui-section-title')
    expect(heading).toHaveAttribute('id', 'sec-heading')
    expect(screen.getByText('Active focus details')).toHaveClass('ui-section-subtitle')
    expect(screen.getByText('Next step')).toHaveClass('ui-field-label')
    const alert = screen.getByRole('alert')
    expect(alert).toHaveClass('ui-helper-line')
    expect(alert).toHaveAttribute('data-variant', 'error')
  })

  it('forwards aria-label, aria-describedby, onKeyDown, and onChange on Input', () => {
    const onChange = vi.fn()
    const onKeyDown = vi.fn()
    render(
      <Input
        aria-label="Finish line"
        aria-describedby="finish-hint"
        value="Draft ready"
        onChange={onChange}
        onKeyDown={onKeyDown}
        className="extra-input"
      />,
    )
    const input = screen.getByRole('textbox', { name: 'Finish line' })
    expect(input).toHaveClass('ui-input', 'extra-input')
    expect(input).toHaveAttribute('aria-describedby', 'finish-hint')
    fireEvent.change(input, { target: { value: 'Shipped' } })
    expect(onChange).toHaveBeenCalledWith('Shipped')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onKeyDown).toHaveBeenCalledTimes(1)
  })

  it('forwards aria-label, aria-describedby, disabled, compact, and onKeyDown on Textarea', () => {
    const onChange = vi.fn()
    const onKeyDown = vi.fn()
    render(
      <Textarea
        aria-label="Starting point note"
        aria-describedby="note-hint"
        compact
        value="Left off on step 2"
        onChange={onChange}
        onKeyDown={onKeyDown}
      />,
    )
    const textarea = screen.getByRole('textbox', { name: 'Starting point note' })
    expect(textarea).toHaveClass('ui-textarea')
    expect(textarea).toHaveAttribute('data-compact', 'true')
    expect(textarea).toHaveAttribute('aria-describedby', 'note-hint')
    fireEvent.change(textarea, { target: { value: 'Step 3' } })
    expect(onChange).toHaveBeenCalledWith('Step 3')
    fireEvent.keyDown(textarea, { key: 'Enter', metaKey: true })
    expect(onKeyDown).toHaveBeenCalledTimes(1)
  })

  it('forwards aria-label, disabled, className, and onChange on Select', () => {
    const onChange = vi.fn()
    render(
      <Select aria-label="Mission filter" disabled className="extra-select" value="all" onChange={onChange}>
        <option value="all">All</option>
        <option value="primary">Primary</option>
      </Select>,
    )
    const select = screen.getByRole('combobox', { name: 'Mission filter' })
    expect(select).toHaveClass('ui-select', 'extra-select')
    expect(select).toBeDisabled()
    fireEvent.change(select, { target: { value: 'primary' } })
    expect(onChange).toHaveBeenCalledWith('primary')
  })

  it('supports strict 3-tier + danger variants, aria-pressed, title, and type on ActionBtn & ActionChip', () => {
    const onPrimary = vi.fn()
    const onToggle = vi.fn()
    render(
      <>
        <ActionBtn variant="primary" type="submit" onClick={onPrimary} title="Commit step">
          Save next action
        </ActionBtn>
        <ActionBtn variant="tertiary" aria-pressed={true} onClick={onToggle} className="lens-btn">
          Missions
        </ActionBtn>
        <ActionBtn variant="danger">Abandon</ActionBtn>
        <ActionChip variant="ghost" aria-pressed={false} title="Refresh">
          Refresh saved actions
        </ActionChip>
      </>,
    )

    const submit = screen.getByRole('button', { name: 'Save next action' })
    expect(submit).toHaveAttribute('type', 'submit')
    expect(submit).toHaveAttribute('title', 'Commit step')
    expect(submit).toHaveClass('interactive-control', 'btn', 'btn-primary')
    expect(submit.style.background).toBe('')
    fireEvent.click(submit)
    expect(onPrimary).toHaveBeenCalledTimes(1)

    const toggle = screen.getByRole('button', { name: 'Missions' })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(toggle).toHaveClass('btn', 'btn-tertiary', 'lens-btn')

    const danger = screen.getByRole('button', { name: 'Abandon' })
    expect(danger).toHaveClass('btn', 'btn-danger')

    const chip = screen.getByRole('button', { name: 'Refresh saved actions' })
    expect(chip).toHaveAttribute('aria-pressed', 'false')
    expect(chip).toHaveClass('btn', 'btn-chip', 'btn-ghost')
  })

  it('prevents flex shrinkage on Badge (unless wrap=true) and Tag so count badges never clip', () => {
    render(
      <>
        <Badge tone="teal">40</Badge>
        <Badge tone="amber" wrap>Long explanatory badge text</Badge>
        <Tag variant="resolved">Verified</Tag>
      </>,
    )

    const countBadge = screen.getByText('40')
    expect(countBadge).toHaveClass('ui-badge')
    expect(countBadge).toHaveAttribute('data-tone', 'teal')
    expect(countBadge.style.flexShrink).toBe('0')

    const wrappedBadge = screen.getByText('Long explanatory badge text')
    expect(wrappedBadge).toHaveAttribute('data-wrap', 'true')
    expect(wrappedBadge.style.flexShrink).toBe('')

    const tag = screen.getByText('Verified')
    expect(tag).toHaveClass('ui-tag')
    expect(tag).toHaveAttribute('data-variant', 'resolved')
    expect(tag.style.flexShrink).toBe('0')
  })
})
