# Deploy verification — December 9, 2026 (snapshot rolling-window CI)

Working deployed interface resolution after PR #244’s verify-failure note returned: the durable #245 harden survived PR-state churn, but the evidence bridge’s rolling window later dropped historical PRs #227/#229 entirely.

## What happened

1. Automated evidence-bridge commits on `main` keep rewriting `public/notes/evidence-snapshot.json` without running `ci` and retain about twenty recent PRs.
2. After #245, disposition for recorded open/closed #227 was adaptive — but by Dec 9 the live file no longer contained #227 or #229 at all (`generatedAt` 2026-12-09T09:58:37Z). Naming `#229` therefore became `insufficient_evidence` / `unresolved_reference`, failing `coordination.test.ts` on unchanged `main` and on PR #244 tip `0e5dae1`.
3. This tip freezes the historical #227/#229 resume contract on recorded states from tip `6721bec`, and makes the live-file check follow whatever the rolling window still holds (plus an explicit unresolved path when #229 has rolled off).

## Ladder

- **Merged** — [PARTIAL] · tip open on [PR #249](https://github.com/edwardemoryphotography/legacy-codex/pull/249); production already carries #240/#243/#245 layout + earlier snapshot harden
- **Deployed ✓ (tip)** — Vercel project **`frontend`** preview Ready `dpl_DiXpd5FzFbPryN6ZsvAs7gUQdxLn` · tip `25e62b5`
  - Stable review alias: https://snapshot-ci-preview-legacy-codex.vercel.app
  - Deployment URL: https://frontend-imise43b4-edwardemoryphotographys-projects.vercel.app
  - Git branch alias: https://frontend-git-cursor-dep-062b6e-edwardemoryphotographys-projects.vercel.app
- **Deployed ✓ (production shell)** — https://legacy-codex.vercel.app · HTML 200; Living Aurora; Talk live; 24px quick-row CSS; fresh-stage `overflow:hidden auto`; analyze/brief GET `{configured:true}`
- **Runtime Verified ✓ (local)** — `CI=1 npm test -- --run --maxWorkers=2` → 883 passed / 3 skipped; `tsc --noEmit` clean; `check:immersive` 8/8; lint 0 errors
- **Runtime Verified ✓ (CI + tip shell)** — CI `verify` SUCCESS on tip; tip `vercel curl` HTML carries Living Aurora + Talk live
- **DEVICE-VERIFIED / OWNER-ACCEPTED** — [MISSING]
- **Live** — production interface already Live from prior merges; this tip is CI resilience only until merge

## Checks run

| Check | Result |
| --- | --- |
| `CI=1 npm test -- --run --maxWorkers=2` | 883 passed / 3 skipped |
| `npx tsc --noEmit` | pass |
| `npm run check:immersive` | pass (8/8) |
| `npm run lint` | 0 errors |
| CI `verify` on tip | SUCCESS — https://github.com/edwardemoryphotography/legacy-codex/actions/runs/48354934691 |
| Tip preview Ready | `dpl_DiXpd5FzFbPryN6ZsvAs7gUQdxLn` |
| Alias | `snapshot-ci-preview-legacy-codex.vercel.app` → tip Ready |
| Production shell markers | 24px icons + `overflow:hidden auto` + Living Aurora + Talk live + analyze/brief configured |
| Physical iPhone acceptance | [MISSING] |

## Root cause

Evidence-bridge snapshot commits skip GitHub Actions. Tests that read the live bridge file must not freeze specific historical PR numbers or clocks — only contracts over recorded presence/state, plus a separate frozen historical fixture when a specific past incident must stay covered.

## Verdict

**SHIP WITH FLAGS** — restores green `verify` against the live bridge file; working production interface confirmed; owner iPhone acceptance unchanged; tip CI resilience not Live until #249 merges.
