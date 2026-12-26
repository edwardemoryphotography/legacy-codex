import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { uploadCapability } from './uploadCapability'
import { compactEvidenceSources } from './reviewPacket'
import { HOME_ATTACH_ACCEPT, MAX_ATTACH_BYTES } from './missionFiles'

it('anchors the upload inspection to the Home picker and analysis path', () => {
  const home = readFileSync('src/components/tabs/HomeTab.tsx', 'utf8')
  const source = uploadCapability('file and document upload', '')!
  expect(home).toContain('Photos, camera or files')
  expect(home).toContain('fileInput.current?.click()')
  expect(home).toContain("formData.append('files', item.file)")
  expect(home).toContain("fetch('/api/analyze'")
  expect(MAX_ATTACH_BYTES).toBe(4 * 1024 * 1024)
  expect(HOME_ATTACH_ACCEPT).toContain('.pdf,.txt,.md,.csv,.json')
  expect(compactEvidenceSources([source]).sources[0].text).toEqual(source.text)
  expect(uploadCapability('Compare moves with AI', '')).toBeNull()
})
