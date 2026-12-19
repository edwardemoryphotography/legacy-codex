# Deploy verification — December 1, 2026 (PR #235 fresh-engineering preview)

Working deployed interface for draft [PR #235](https://github.com/edwardemoryphotography/legacy-codex/pull/235) is **Ready on preview** at tip `502b015` (temporal-integrity correction over `bb98e18`). Production remains Live on `main` @ `3d32ab3` and was **not** promoted from this tip.

## Ladder

- **Merged** — [MISSING] · draft PR #235 open on `feat/fresh-engineering-coordination` → `main` · tip `502b015`
- **Deployed ✓** — Vercel project **`frontend`** preview Ready `dpl_7jwB8N2ggQK3Zhk5V8cAQuEKJB4C` · tip `502b015`
  - Stable review alias: https://fresh-engineering-preview-legacy-codex.vercel.app
  - Git branch alias: https://frontend-git-feat-fresh-6a3d29-edwardemoryphotographys-projects.vercel.app
  - Deployment URL: https://frontend-qh0osgb0o-edwardemoryphotographys-projects.vercel.app
- **Runtime Verified ✓ (shell)** — `vercel curl` on tip + stable alias:
  - HTML HTTP 200; `<title>Legacy Codex</title>`
  - JS markers: `Review project`, `See other options`, `Resume this step`, `Compare moves with AI`, `Photos, camera or files`, `Talk live with Codex`, `Route this move`
  - Tip-only markers present in chunks: `engineering-pr`, `fresh-authoritative`, `insufficient_evidence` (also `cacheAgeMs` / `observedAt`)
  - Nested CSS bug (`sd-step-tag .codex-header`) absent
  - `GET /api/analyze` + `GET /api/brief` → `{"configured":true}`
  - Unauthenticated `POST /api/analyze` → `401`
  - Unauthenticated `GET`/`POST /api/engineering-pr` → `401` (route is fully owner-gated, including GET scope metadata)
- **Codex review** — Re-reviewed tip `502b015` after the six temporal-integrity corrections. Prior `bb98e18` findings (1 P1 + 3 P2) were addressed in that tip and replied/resolved on the threads. New finding on `502b015`: **1× P2** — generate the handoff after routing-triggered revalidation (Route task can invalidate its own freshly built handoff when observation source flips `fresh` → `cached`). Merge remains blocked until that is fixed or Eddie overrides in writing.
- **Live** — production already Live separately: https://legacy-codex.vercel.app → `frontend` `dpl_7cJLQyaHeC3qb1EMHzRwwmKzSMBX` (`main` @ `3d32ab3`). Public curl: HTML 200; analyze configured; `/api/engineering-pr` → `404` (tip not on production). Tip was **not** promoted onto the public alias.

## What this tip adds (preview only)

`502b015` keeps the owner-gated `/api/engineering-pr` path and TaskRouter fresh-read override, and hardens temporal integrity: snapshot failure metadata, independent unfinished-action reads, failed-read `state: null`, per-record observations, expiry/revalidation, and repository grouping.

## Checks run

| Check | Result |
| --- | --- |
| Hosted CI `verify` @ `502b015` | SUCCESS |
| Vercel – frontend preview | Ready `dpl_7jwB8N2ggQK3Zhk5V8cAQuEKJB4C` |
| Vercel Preview Comments | SUCCESS |
| Codex review | Re-reviewed `502b015` — prior findings addressed; **1 new P2** open |
| Stable alias assigned | `fresh-engineering-preview-legacy-codex.vercel.app` → tip Ready |
| `vercel curl` HTML on tip + stable alias | HTTP 200 · title Legacy Codex · shell markers |
| Nested CSS bug (`sd-step-tag .codex-header`) | Absent |
| `GET /api/analyze` / `GET /api/brief` | `200 {"configured":true}` |
| Unauthenticated `POST /api/analyze` | `401` |
| Unauthenticated `/api/engineering-pr` GET/POST | `401` |
| Production alias | Unchanged Live @ `3d32ab3` / `dpl_7cJLQyaHeC3qb1EMHzRwwmKzSMBX` · not promoted |

## Important caveats

- Preview is behind Vercel Deployment Protection (SSO). Raw curl gets Login; use `npx vercel curl` or an allowlisted browser session.
- Canonical production remains Vercel project **`frontend`**, not a project named `legacy-codex`.
- Do **not** promote this preview to production until PR #235 is explicitly merged and release-authorized, and the open Codex P2 is resolved (or Eddie writes an override).
- Owner-authenticated fresh GitHub read + TaskRouter assessment with real named refs remains **[NEEDS CONFIRMATION]** — shell verification does not establish the owner path.
- Authenticated `GET /api/engineering-pr` scope/policy payload is **[INFERENCE]** from source; unauthenticated calls correctly 401.

## Next

1. Eddie: open https://fresh-engineering-preview-legacy-codex.vercel.app signed in (Preview allowlist) — tip `502b015`.
2. Address the new Codex P2 (handoff after routing-triggered revalidation) before merge, or override in writing.
3. After merge authorization: mark draft ready / merge #235; let `main` auto-deploy to `frontend`; confirm `/api/engineering-pr` on production.
4. Keep production on **`frontend`** only for https://legacy-codex.vercel.app.

## Verdict

**SHIP WITH FLAGS** — working preview interface Ready and aliased at temporal-integrity tip `502b015`; production Live separately on `main` @ `3d32ab3`; tip not promoted; Codex has **1 new P2** on re-review; owner-authenticated fresh-read path unproven.
