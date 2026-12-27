// Shared low-level UI primitives for Legacy Codex
// Styled via Living Aurora semantic token classes in tokens.css & globals.css.

import type { CSSProperties, KeyboardEventHandler, ReactNode, Ref } from 'react'

export type ActionVariant = 'primary' | 'secondary' | 'tertiary' | 'ghost' | 'danger'
export type BadgeTone = 'teal' | 'amber' | 'error' | 'success' | 'muted'

function joinClasses(...parts: Array<string | undefined | false>) {
  return parts.filter(Boolean).join(' ')
}

/* ─── Card ───────────────────────────────────────────────────── */
export function Card({
  children,
  className,
  style,
  highlight,
  id,
  role,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}: {
  children: ReactNode
  className?: string
  style?: CSSProperties
  highlight?: 'teal' | 'amber' | 'error' | 'success'
  id?: string
  role?: string
  'aria-label'?: string
  'aria-labelledby'?: string
}) {
  return (
    <div
      id={id}
      role={role}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      data-highlight={highlight}
      className={joinClasses('card', 'ui-card', className)}
      style={style}
    >
      {children}
    </div>
  )
}

/* ─── Section title / subtitle ───────────────────────────────── */
export function SectionTitle({
  children,
  className,
  as: TagName = 'h2',
  id,
}: {
  children: ReactNode
  className?: string
  as?: 'h1' | 'h2' | 'h3'
  id?: string
}) {
  return (
    <TagName id={id} className={joinClasses('ui-section-title', className)}>
      {children}
    </TagName>
  )
}

export function SectionSubtitle({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <p className={joinClasses('ui-section-subtitle', className)}>
      {children}
    </p>
  )
}

/* ─── Label ──────────────────────────────────────────────────── */
export function FieldLabel({
  htmlFor,
  children,
  className,
}: {
  htmlFor?: string
  children: ReactNode
  className?: string
}) {
  return (
    <label htmlFor={htmlFor} className={joinClasses('ui-field-label', className)}>
      {children}
    </label>
  )
}

/* ─── Input ──────────────────────────────────────────────────── */
export function Input({
  id,
  name,
  type = 'text',
  value,
  defaultValue,
  onChange,
  onKeyDown,
  placeholder,
  readOnly,
  disabled,
  required,
  autoComplete,
  enterKeyHint,
  className,
  inputRef,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}: {
  id?: string
  name?: string
  type?: string
  value?: string
  defaultValue?: string
  onChange?: (v: string) => void
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>
  placeholder?: string
  readOnly?: boolean
  disabled?: boolean
  required?: boolean
  autoComplete?: string
  enterKeyHint?: 'enter' | 'done' | 'go' | 'next' | 'previous' | 'search' | 'send'
  className?: string
  inputRef?: Ref<HTMLInputElement>
  'aria-label'?: string
  'aria-describedby'?: string
}) {
  return (
    <input
      ref={inputRef}
      id={id}
      name={name}
      type={type}
      value={value}
      defaultValue={defaultValue}
      onChange={e => onChange?.(e.target.value)}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      readOnly={readOnly}
      disabled={disabled}
      required={required}
      autoComplete={autoComplete}
      enterKeyHint={enterKeyHint}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      className={joinClasses('ui-input', className)}
    />
  )
}

/* ─── Textarea ───────────────────────────────────────────────── */
export function Textarea({
  id,
  name,
  value,
  onChange,
  onKeyDown,
  placeholder,
  rows = 6,
  compact = false,
  disabled,
  required,
  autoComplete,
  className,
  textareaRef,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}: {
  id?: string
  name?: string
  value?: string
  onChange?: (v: string) => void
  onKeyDown?: KeyboardEventHandler<HTMLTextAreaElement>
  placeholder?: string
  rows?: number
  compact?: boolean
  disabled?: boolean
  required?: boolean
  autoComplete?: string
  className?: string
  textareaRef?: Ref<HTMLTextAreaElement>
  'aria-label'?: string
  'aria-describedby'?: string
}) {
  return (
    <textarea
      id={id}
      name={name}
      ref={textareaRef}
      value={value}
      onChange={e => onChange?.(e.target.value)}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      rows={rows}
      disabled={disabled}
      required={required}
      autoComplete={autoComplete}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      data-compact={compact ? 'true' : undefined}
      className={joinClasses('ui-textarea', className)}
    />
  )
}

/* ─── Select ─────────────────────────────────────────────────── */
export function Select({
  id,
  name,
  value,
  onChange,
  onKeyDown,
  disabled,
  className,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  children,
}: {
  id?: string
  name?: string
  value?: string
  onChange?: (v: string) => void
  onKeyDown?: KeyboardEventHandler<HTMLSelectElement>
  disabled?: boolean
  className?: string
  'aria-label'?: string
  'aria-describedby'?: string
  children: ReactNode
}) {
  return (
    <select
      id={id}
      name={name}
      value={value}
      onChange={e => onChange?.(e.target.value)}
      onKeyDown={onKeyDown}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      className={joinClasses('ui-select', className)}
    >
      {children}
    </select>
  )
}

/* ─── Action button (strict 3-tier >= 44px grammar) ──────────── */
export function ActionBtn({
  onClick,
  disabled,
  children,
  variant = 'primary',
  type = 'button',
  className,
  title,
  'aria-expanded': ariaExpanded,
  'aria-controls': ariaControls,
  'aria-pressed': ariaPressed,
  'aria-label': ariaLabel,
}: {
  onClick?: () => void
  disabled?: boolean
  children: ReactNode
  variant?: ActionVariant
  type?: 'button' | 'submit' | 'reset'
  className?: string
  title?: string
  'aria-expanded'?: boolean
  'aria-controls'?: string
  'aria-pressed'?: boolean
  'aria-label'?: string
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      aria-pressed={ariaPressed}
      aria-label={ariaLabel}
      className={joinClasses('interactive-control', 'btn', `btn-${variant}`, className)}
    >
      {children}
    </button>
  )
}

/* ─── Compact action button (strict 3-tier >= 44px grammar) ──── */
export function ActionChip({
  onClick,
  disabled,
  children,
  variant = 'secondary',
  type = 'button',
  className,
  title,
  'aria-expanded': ariaExpanded,
  'aria-controls': ariaControls,
  'aria-pressed': ariaPressed,
  'aria-label': ariaLabel,
}: {
  onClick?: () => void
  disabled?: boolean
  children: ReactNode
  variant?: ActionVariant
  type?: 'button' | 'submit' | 'reset'
  className?: string
  title?: string
  'aria-expanded'?: boolean
  'aria-controls'?: string
  'aria-pressed'?: boolean
  'aria-label'?: string
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      aria-pressed={ariaPressed}
      aria-label={ariaLabel}
      className={joinClasses('interactive-control', 'btn', 'btn-chip', `btn-${variant}`, className)}
    >
      {children}
    </button>
  )
}

/* ─── Tag ────────────────────────────────────────────────────── */
export function Tag({
  variant,
  children,
  className,
}: {
  variant: 'resolved' | 'fail' | 'open'
  children: ReactNode
  className?: string
}) {
  return (
    <span
      data-variant={variant}
      className={joinClasses('ui-tag', className)}
      style={{ flexShrink: 0 }}
    >
      {children}
    </span>
  )
}

/* ─── Badge ──────────────────────────────────────────────────── */
export function Badge({
  tone = 'muted',
  wrap = false,
  children,
  className,
}: {
  tone?: BadgeTone
  wrap?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <span
      data-tone={tone}
      data-wrap={wrap ? 'true' : undefined}
      className={joinClasses('ui-badge', className)}
      style={{ flexShrink: wrap ? undefined : 0 }}
    >
      {children}
    </span>
  )
}

/* ─── Helper line ────────────────────────────────────────────── */
export function HelperLine({
  children,
  variant,
  className,
  role,
}: {
  children: ReactNode
  variant?: 'error' | 'success'
  className?: string
  role?: string
}) {
  return (
    <p
      role={role}
      data-variant={variant}
      className={joinClasses('ui-helper-line', className)}
    >
      {children}
    </p>
  )
}
