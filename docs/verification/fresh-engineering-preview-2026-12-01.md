# Deploy verification — December 1, 2026 (PR #235 fresh-engineering preview)

Working deployed interface for draft [PR #235](https://github.com/edwardemoryphotography/legacy-codex/pull/235) is **Ready on preview** at tip `bb98e18`. Production remains Live on `main` @ `3d32ab3` and was **not** promoted from this tip.

## Ladder

- **Merged** — [MISSING] · draft PR #235 open on `feat/fresh-engineering-coordination` → `main` · tip `bb98e18`
- **Deployed ✓** — Vercel project **`frontend`** preview Ready `dpl_91LPCKMBjyYSHLHkGLSRS9RS2T1R` · tip `bb98e18`
  - Stable review alias: https://fresh-engineering-preview-legacy-codex.vercel.app
  - Git branch alias: https://frontend-git-feat-fresh-6a3d29-edwardemoryphotographys-projects.vercel.app
  - Deployment URL: https://frontend-5xao0546d-edwardemoryphotographys-projects.vercel.app
- **Runtime Verified ✓ (shell)** — `vercel curl` on tip + stable alias:
  - HTML HTTP 200; `<title>Legacy Codex</title>`
  - JS markers: `Review project`, `See other options`, `Resume this step`, `Compare moves with AI`, `Photos, camera or files`, `Talk live with Codex`, `Route this move`
  - Tip-only markers present in chunks: `engineering-pr`, `fresh-authoritative`, `insufficient_evidence`
  - Nested CSS bug (`sd-step-tag .codex-header`) absent
  - `GET /api/analyze` + `GET /api/brief` → `{"configured":true}`
  - Unauthenticated `POST /api/analyze` → `401`
  - Unauthenticated `GET`/`POST /api/engineering-pr` → `401` (route is fully owner-gated, including GET scope metadata)
- **Codex review** — Completed on `bb98e18` with unresolved findings: **1× P1** (failed/missing/rate-limited/unauthorized records must not override snapshot as open/active) + **3× P2** (per-record freshness; expire/revalidate without text edits; group multi-repo refs). Merge remains blocked until those are fixed or Eddie overrides in writing.
- **Live** — production already Live separately: https://legacy-codex.vercel.app → `frontend` `dpl_7cJLQyaHeC3qb1EMHzRwwmKzSMBX` (`main` @ `3d32ab3`). Public curl: HTML 200; Review/Compare/Resume + Photos/Talk/Route markers present; nested CSS bug absent; analyze/brief configured; `/api/engineering-pr` → `404` (tip not on production). Tip was **not** promoted onto the public alias.

## What this PR changes (preview only)

Owner-gated `POST /api/engineering-pr` plus TaskRouter prefetch for repository-qualified PR references the human named. Fresh/cached records can override the periodic snapshot for those identities; failures never imply “no overlapping work.”

## Checks run

| Check | Result |
| --- | --- |
| Hosted CI `verify` @ `bb98e18` | SUCCESS |
| Vercel – frontend preview | Ready `dpl_91LPCKMBjyYSHLHkGLSRS9RS2T1R` |
| Vercel Preview Comments | SUCCESS |
| Codex review | Completed on `bb98e18` — 1 P1 + 3 P2 unresolved |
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
- Do **not** promote this preview to production until PR #235 is explicitly merged and release-authorized, and Codex P1/P2 findings are resolved (or Eddie writes an override).
- Owner-authenticated fresh GitHub read + TaskRouter assessment with real named refs remains **[NEEDS CONFIRMATION]** — shell verification does not establish the owner path.
- Authenticated `GET /api/engineering-pr` scope/policy payload is **[INFERENCE]** from source; unauthenticated calls correctly 401.

## Next

1. Eddie: open https://fresh-engineering-preview-legacy-codex.vercel.app signed in (Preview allowlist) — tip `bb98e18`.
2. Address Codex P1 (exclude failed reads from PR-state override) before merge; treat P2s as required under repo gate unless overridden.
3. After merge authorization: mark draft ready / merge #235; let `main` auto-deploy to `frontend`; confirm `/api/engineering-pr` on production.
4. Keep production on **`frontend`** only for https://legacy-codex.vercel.app.

## Verdict

**SHIP WITH FLAGS** — working preview interface Ready and aliased; production Live separately on `main` @ `3d32ab3`; tip not promoted; Codex P1/P2 open; owner-authenticated fresh-read path unproven.
