# Deploy verification — December 9–10, 2026 (snapshot rolling-window CI)

Working deployed interface resolution after PR #244’s verify-failure note returned: the durable #245 harden survived PR-state churn, but the evidence bridge’s rolling window later dropped historical PRs #227/#229 entirely.

## What happened

1. Automated evidence-bridge commits on `main` keep rewriting `public/notes/evidence-snapshot.json` without running `ci` and retain about twenty recent PRs.
2. After #245, disposition for recorded open/closed #227 was adaptive — but by Dec 9 the live file no longer contained #227 or #229 at all (`generatedAt` 2026-12-09T09:58:37Z). Naming `#229` therefore became `insufficient_evidence` / `unresolved_reference`, failing `coordination.test.ts` on unchanged `main` and on PR #244 tip `0e5dae1`.
3. Tip #249 froze the historical #227/#229 resume contract on recorded states from tip `6721bec`, and made the live-file check follow whatever the rolling window still holds (plus an explicit unresolved path when #229 has rolled off).

## Ladder

- **Merged ✓** — [PR #249](https://github.com/edwardemoryphotography/legacy-codex/pull/249) merged `75e3dc5` (2026-12-10T21:02:41Z)
- **Deployed ✓ (production)** — Vercel project **`frontend`** production Ready `dpl_GtxqbPsVPCPLdMsXZu3u3iwdEu5c` · commit `75e3dc5` · aliases https://legacy-codex.vercel.app
- **Deployed ✓ (review alias)** — preview Ready `dpl_BFFMrjuJ1E9TKCSeZoAezR1acUGv` → https://snapshot-ci-preview-legacy-codex.vercel.app (`frontend-mw8jqdyum-…`; prior tip Ready `dpl_2C5cR5z2YN51wUriNctjXTizH6KC` retained as historical)
- **Runtime Verified ✓ (production shell, Dec 10)** — HTML 200; Living Aurora; Talk live; curly “What’s on your mind?”; 24px quick-row CSS; fresh-stage `overflow:hidden auto`; absent `sd-step-tag .codex-header`; analyze/brief GET `{configured:true}`
- **Runtime Verified ✓ (local)** — `CI=1 npm test -- --run --maxWorkers=2` → 883 passed / 3 skipped; `tsc --noEmit` clean; `check:immersive` 8/8; lint 0 errors
- **DEVICE-VERIFIED / OWNER-ACCEPTED** — [MISSING]
- **Live ✓** — production shell Live on the merged tip; CI resilience now in `main`

## Checks run

| Check | Result |
| --- | --- |
| `CI=1 npm test -- --run --maxWorkers=2` | 883 passed / 3 skipped |
| `npx tsc --noEmit` | pass |
| `npm run check:immersive` | pass (8/8) |
| `npm run lint` | 0 errors |
| Merge | #249 → `75e3dc5` |
| Production Ready | `dpl_GtxqbPsVPCPLdMsXZu3u3iwdEu5c` |
| Review alias | `snapshot-ci-preview-legacy-codex.vercel.app` → `dpl_BFFMrju…` |
| Production shell markers | 24px icons + `overflow:hidden auto` + Living Aurora + Talk live + analyze/brief configured |
| Physical iPhone acceptance | [MISSING] |

## Root cause

Evidence-bridge snapshot commits skip GitHub Actions. Tests that read the live bridge file must not freeze specific historical PR numbers or clocks — only contracts over recorded presence/state, plus a separate frozen historical fixture when a specific past incident must stay covered.

## Dec 10 reconfirm

After merge, production auto-deployed `75e3dc5` as Ready `dpl_GtxqbPs…`. Shell markers remain Live. Tip review alias was refreshed to Ready `dpl_BFFMrju…` for the Dec 10 verification branch.

## Verdict

**SHIP WITH FLAGS** — working production interface Live on merged #249; CI resilience is on `main`; owner iPhone acceptance still open.
