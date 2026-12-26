# Deploy verification — December 22, 2026 (working interface + #255 CI tip)

Working deployed interface confirmed Live on production while open PR [#255](https://github.com/edwardemoryphotography/legacy-codex/pull/255) adds a merge gate that checks Codex’s published state on the exact head commit. That PR changes CI/docs only; it does not alter the application shell.

## Tip / production

- Production Ready: `dpl_5Mh7ExHfwBJwMUEwcNfMJh5XwP4Q` · commit `38e9d74` (#254) · [legacy-codex.vercel.app](https://legacy-codex.vercel.app)
- Vercel project: **`frontend`** (not `legacy-codex`)
- #255 tip Ready: `dpl_9LYrddLTqCL8JHHTCR9GCziumxSP` · commit `ef6381f` · branch `ci/codex-review-gate`
- Stable review alias: [codex-review-gate-preview-legacy-codex.vercel.app](https://codex-review-gate-preview-legacy-codex.vercel.app) → tip Ready
- Git branch alias: [frontend-git-ci-codex-r-ebb525-edwardemoryphotographys-projects.vercel.app](https://frontend-git-ci-codex-r-ebb525-edwardemoryphotographys-projects.vercel.app)
- Codex review on exact head `ef6381f`: completed, no unresolved findings (P1 draft→ready status gap fixed in the same tip)
- Status docs tip branch: `cursor/deployed-interface-and-notion-68f9`

## Ladder

- **Merged** — production shell carries #254 (`38e9d74`). #255 remains open (CI gate not yet on `main`)
- **Deployed ✓ (production)** — `frontend` Ready `dpl_5Mh7ExHfwBJwMUEwcNfMJh5XwP4Q` aliased to [legacy-codex.vercel.app](https://legacy-codex.vercel.app)
- **Deployed ✓ (review alias)** — Ready `dpl_9LYrddLTqCL8JHHTCR9GCziumxSP` → [codex-review-gate-preview-legacy-codex.vercel.app](https://codex-review-gate-preview-legacy-codex.vercel.app)
- **Runtime Verified ✓** — production HTML 200; Living Aurora default; Talk live; curly What’s on your mind? in client chunk; quick-row SVG `width/height:24px`; fresh-stage `overflow:hidden auto`; `/api/analyze` and `/api/brief` GET `{configured:true}`; tip preview carries the same shell markers; local `check:review-gate` 11/11, `check:immersive` 8/8, `tsc --noEmit` clean
- **DEVICE-VERIFIED / OWNER-ACCEPTED** — [MISSING]
- **Live ✓** — production working interface Live on #254; #255 tip is CI-only and does not change the Live shell

## Checks run

| Check | Result |
| --- | --- |
| Production HTML / CSS / JS markers | Living Aurora, Talk live, curly What’s on your mind?, 24×24 quick-row icons, `overflow:hidden auto` |
| Production `/api/analyze` + `/api/brief` GET | `{configured:true}` |
| Tip preview HTML + `/api/analyze` | Living Aurora, Talk live, home shell; `{configured:true}` |
| Codex review on `ef6381f` | completed, no findings |
| `npm run check:review-gate` | 11 pass |
| `npm run check:immersive` | 8 pass |
| `npx tsc --noEmit` | pass |
| Physical iPhone acceptance | [MISSING] |

## Context for #255

Rule 5 required waiting for Codex before merge, but agents still merged while reviews were running. #255 adds `scripts/codex-review-gate.mjs` and a `codex-review` commit status so merges can require the exact reviewed head. The draft→ready lifecycle gap Codex filed as P1 is already fixed on tip `ef6381f`. The workflow has no live run on `main` until that PR merges; a repository rule requiring the status is still an owner decision.

## Verdict

**SHIP WITH FLAGS** — working production interface is Live; #255 tip Ready and Codex-clean for the CI gate; owner iPhone acceptance still open; do not treat Preview or this status tip as production Live for the gate itself.
