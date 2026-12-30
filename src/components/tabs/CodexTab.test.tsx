// Exercise the real reference UI and its real corpus. No provider, auth,
// mission, or artifact doubles: opening this reference tab never signs in.
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import CodexTab from './CodexTab'

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  window.history.replaceState(null, '', '/')
})

describe('Goose Cookbook and multi-user doctrine separation in CodexTab', () => {
  it('finds and opens the North Star from a Goose search with primary-source links', async () => {
    render(<CodexTab />)
    fireEvent.change(screen.getByPlaceholderText('Search codex entries…'), { target: { value: 'goose' } })

    const entries = within(screen.getByRole('navigation', { name: 'Codex sections' }))
      .getAllByRole('button', { name: /North Star — Goose Cookbook/ })
    expect(entries).toHaveLength(1)
    fireEvent.click(entries[0])

    expect(await screen.findByRole('heading', { level: 1, name: 'North Star — Goose Cookbook' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Read the canonical Goose Cookbook' })).toHaveAttribute(
      'href',
      'https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md',
    )
    expect(screen.getByRole('link', { name: 'Reviewed source revision' })).toHaveAttribute(
      'href',
      'https://github.com/edwardemoryphotography/codex-system-architecture/blob/df5c24c04856bdd31338ab62713d236f7c4542e7/notion-wiki/docs/GOOSE-COOKBOOK.md',
    )
    expect(window.location.hash).toBe('#codex=root.north-star')
  })

  it('restores the source entry when the reference tab receives its saved entry link', async () => {
    window.history.replaceState(null, '', '/#codex=root.north-star')
    render(<CodexTab />)

    expect(await screen.findByRole('heading', { level: 1, name: 'North Star — Goose Cookbook' })).toBeVisible()
    expect(screen.getByRole('heading', { level: 2, name: 'From cookbook to MasterChef' })).toBeVisible()
    expect(screen.getByRole('heading', { level: 2, name: 'The Goose incident' })).toBeVisible()
  })

  it('never exposes owner-specific personal sections or deep links to guest/non-owner accounts', () => {
    window.history.replaceState(null, '', '/#codex=root.identity')
    render(<CodexTab />)

    expect(document.body.textContent).not.toContain('Edward Emory Photography')
    expect(document.body.textContent).not.toContain('Edward Frye')
    expect(screen.getByText(/Foundational doctrine · Goose Cookbook & Casebook/)).toBeInTheDocument()
    expect(screen.getByText(/Personal knowledge · Private to each account/)).toBeInTheDocument()

    // Searching for owner-specific personal content returns zero entries for non-owners.
    fireEvent.change(screen.getByPlaceholderText('Search codex entries…'), { target: { value: 'Edward Emory' } })
    expect(screen.getByText('No entries found.')).toBeInTheDocument()
  })

  it('lets the knowledge badges wrap so the page fits a phone', () => {
    render(<CodexTab />)
    const badges = [...screen.getByRole('list', { name: 'Knowledge layers' }).children]
    expect(badges).toHaveLength(3)
    badges.forEach(badge => expect(badge).toHaveStyle({ whiteSpace: 'normal' }))
  })
})
