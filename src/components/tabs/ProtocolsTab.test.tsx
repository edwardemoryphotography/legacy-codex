import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import ProtocolsTab from './ProtocolsTab'

afterEach(() => { cleanup(); localStorage.clear() })

it('shows the saved values on return, and saving one edit keeps the others', () => {
  const saved = { localFile: 'NO', repo: 'https://github.com/a/b', url: 'https://saved.example', exported: '2026-01-02', savedAt: 'earlier' }
  localStorage.setItem('codex_v38_deploy', JSON.stringify(saved))
  render(<ProtocolsTab />)
  expect(screen.getByLabelText('Public URL')).toHaveValue('https://saved.example')
  fireEvent.change(screen.getByLabelText('Local file saved'), { target: { value: 'YES' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(JSON.parse(localStorage.getItem('codex_v38_deploy')!)).toMatchObject({ localFile: 'YES', repo: saved.repo, url: saved.url, exported: saved.exported })
})
