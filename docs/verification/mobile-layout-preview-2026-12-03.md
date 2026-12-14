# Deploy verification — December 3, 2026 (working interface + snapshot CI)

Working deployed interface resolution after PR #244’s verify failure note and main absorbing the Living Aurora mobile-layout fix.

## What happened

1. Automated evidence-bridge commits on `main` (`fa1403a`, `9deeb68`) rewrote `public/notes/evidence-snapshot.json` without running `ci`. Two tests that read the live file failed on unchanged `main` and on docs-only PR #244:
   - `coordination.test.ts` expected `coordinate_overlap` for PR #227 while the snapshot now records it `closed` → `reconcile_overlap`.
   - `engineeringEvidence.test.ts` aged from a frozen `NOW` (2026-11-30) while the snapshot `generatedAt` had moved to 2026-12-03, so “later” never crossed `STALE_AFTER_HOURS`.
2. Draft PR #240 (bounded 24×24 quick-row icons + fresh orb stage) merged to `main` as `61c0410` during this session and auto-deployed to production `frontend`.
3. This tip keeps the #243 cascade harden (full overflow override + keyboard/composing/live-voice exclusions) and hardens the two snapshot tests so the next bridge rewrite does not break `verify` again.

## Ladder

- **Merged** — [PARTIAL] · #240/`61c0410` is on `main`; cascade harden + snapshot-test tip still open on this PR
- **Deployed ✓ (production, base fix)** — Vercel project **`frontend`** production Ready after main absorbed #240 (alias https://legacy-codex.vercel.app). Tip cascade harden not yet on production.
- **Deployed ✓ (tip preview)** — `frontend` preview Ready `dpl_3Q4zsaTBcp4u4fDj5oQADLMNdmdP` · tip `6686105`
  - Stable review alias: https://mobile-layout-preview-legacy-codex.vercel.app
  - Deployment URL: https://frontend-1y9qs6l7i-edwardemoryphotographys-projects.vercel.app
  - Git branch alias: https://frontend-git-cursor-wor-91682d-edwardemoryphotographys-projects.vercel.app
- **Runtime Verified ✓ (shell)** — `npm run check:immersive` 8/8; local `vitest` 882 passed; CI `verify` SUCCESS; tip `vercel curl` HTML 200; 24px icon CSS; fresh-stage `overflow:hidden auto` + live-voice exclusions; analyze/brief GET configured; production 24px CSS present after #240
- **DEVICE-VERIFIED / OWNER-ACCEPTED** — [MISSING]
- **Live** — production Live with #240 icon/orb fix; cascade harden still tip-only until this PR merges

## Checks run

| Check | Result |
| --- | --- |
| `npx vitest run` (rebased tip) | 882 passed |
| `npm run check:immersive` | pass (8/8) |
| `npx tsc --noEmit` | pass |
| CI `verify` on tip | SUCCESS — https://github.com/edwardemoryphotography/legacy-codex/actions/runs/47206754080 |
| Tip preview Ready | `dpl_3Q4zsaTBcp4u4fDj5oQADLMNdmdP` |
| Alias | `mobile-layout-preview-legacy-codex.vercel.app` → tip Ready |
| Production after #240 | Live at `legacy-codex.vercel.app` / `dpl_Djegu8YvhC4Zh874ESyznd2JrnUe` with 24px icon CSS marker scan |
| Physical iPhone acceptance | [MISSING] |

## Verdict

**SHIP WITH FLAGS** — production now carries the #240 mobile-layout fix; tip Ready with cascade harden + CI resilience for bridge snapshots; owner iPhone acceptance still open; cascade harden not Live until merge.
