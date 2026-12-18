import type { ProjectSource } from './projectReview'

// A bounded inspection of a known revision, scoped by the caller to the
// configured engineering mission. Never infer working behavior from code.
export function uploadCapability(focus: string, missionId: string): ProjectSource | null {
  if (!/\b(?:files?|documents?|pdfs?|attachments?)\b/i.test(focus) ||
      !/\b(?:upload(?:ing|s|ed)?|attach(?:ing|ments?|ed)?|picker)\b/i.test(focus)) return null
  const revision = 'fb414a3bdff65132b5c1ef13972125a33fc11b9a'
  return {
    id: 'repository:legacy-codex/HomeTab.tsx@' + revision,
    kind: 'repository', missionId, label: 'Home attachment path · source inspection',
    status: 'Code at fb414a3 only. Deployment, device behavior and storage unverified.',
    url: 'https://github.com/edwardemoryphotography/legacy-codex/blob/' + revision + '/src/components/tabs/HomeTab.tsx#L1106-L1158',
    text: 'At fb414a3, HomeTab.tsx (lines 430, 513–530, 1106–1158) has a + menu with Photos, camera or files, a multiple file picker and an attachment tray. It sends selected files with available mission and conversation context to /api/analyze. missionFiles.ts lists images, PDF, TXT, MD, CSV and JSON, 4 MiB total. This inspection does not establish which dialog the user means, successful analysis on their device, or that an original file persists after reopening.',
    truncated: false,
  }
}
