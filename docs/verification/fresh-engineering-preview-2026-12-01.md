# Deploy verification — December 1, 2026 (PR #235 fresh-engineering preview)

Working deployed interface for draft [PR #235](https://github.com/edwardemoryphotography/legacy-codex/pull/235) is **Ready on preview** at tip `c54cdd2` (handoff self-invalidation follow-up over temporal-integrity `502b015` / feature `bb98e18`). Production remains Live on `main` @ `3d32ab3` and was **not** promoted from this tip.

## Ladder

- **Merged** — [MISSING] · draft PR #235 open on `feat/fresh-engineering-coordination` → `main` · tip `c54cdd2`
- **Deployed ✓** — Vercel project **`frontend`** preview Ready `dpl_F6Cqc6rDnLtGXp2zF1iEpdCf1qQY` · tip `c54cdd2`
  - Stable review alias: https://fresh-engineering-preview-legacy-codex.vercel.app
  - Git branch alias: https://frontend-git-feat-fresh-6a3d29-edwardemoryphotographys-projects.vercel.app
  - Deployment URL: https://frontend-80in5k95b-edwardemoryphotographys-projects.vercel.app
- **Runtime Verified ✓ (shell)** — `vercel curl` on tip + stable alias:
  - HTML HTTP 200; `<title>Legacy Codex</title>`
  - JS markers: `Review project`, `See other options`, `Resume this step`, `Compare moves with AI`, `Photos, camera or files`, `Talk live with Codex`, `Route this move`
  - Tip-only markers present in chunks: `engineering-pr`, `fresh-authoritative`, `insufficient_evidence` (also `cacheAgeMs` / `observedAt`)
  - Nested CSS bug (`sd-step-tag .codex-header`) absent
  - `GET /api/analyze` + `GET /api/brief` → `{"configured":true}`
  - Unauthenticated `POST /api/analyze` → `401`
  - Unauthenticated `GET`/`POST /api/engineering-pr` → `401` (route is fully owner-gated, including GET scope metadata)
- **Codex review** — Final follow-up review of tip `c54cdd2` completed with **no major issues** and **no unresolved findings**. Prior tip `502b015` had introduced 1× P2 (handoff after routing-triggered revalidation); `c54cdd2` stops bumping the revalidation tick before building the handoff while retaining interval/focus revalidation and the staleness guard.
- **Live** — production already Live separately: https://legacy-codex.vercel.app → `frontend` `dpl_7cJLQyaHeC3qb1EMHzRwwmKzSMBX` (`main` @ `3d32ab3`). Public curl: HTML 200; `/api/engineering-pr` → `404` (tip not on production). Tip was **not** promoted onto the public alias.

## What this tip adds (preview only)

`c54cdd2` keeps owner-gated `/api/engineering-pr` + TaskRouter fresh-read override and the temporal-integrity hardenings from `502b015`, and fixes the handoff self-invalidation: route preparation no longer starts a fresh observation tick immediately before generating the handoff.

## Checks run

| Check | Result |
| --- | --- |
| Hosted CI `verify` @ `c54cdd2` | SUCCESS |
| Vercel – frontend preview | Ready `dpl_F6Cqc6rDnLtGXp2zF1iEpdCf1qQY` |
| Vercel Preview Comments | SUCCESS |
| Codex review | Completed on `c54cdd2` — no major issues; unresolved findings false |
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
- Do **not** promote this preview to production until PR #235 is explicitly merged and release-authorized.
- Owner-authenticated fresh GitHub read + TaskRouter assessment with real named refs remains **[NEEDS CONFIRMATION]** — shell verification does not establish the owner path.
- Authenticated `GET /api/engineering-pr` scope/policy payload is **[INFERENCE]** from source; unauthenticated calls correctly 401.

## Next

1. Eddie: open https://fresh-engineering-preview-legacy-codex.vercel.app signed in (Preview allowlist) — tip `c54cdd2`.
2. After merge authorization: mark draft ready / merge #235; let `main` auto-deploy to `frontend`; confirm `/api/engineering-pr` on production.
3. Keep production on **`frontend`** only for https://legacy-codex.vercel.app.

## Verdict

**SHIP WITH FLAGS** — working preview interface Ready and aliased at tip `c54cdd2`; Codex final follow-up clean; production Live separately on `main` @ `3d32ab3`; tip not promoted; owner-authenticated fresh-read path unproven.
