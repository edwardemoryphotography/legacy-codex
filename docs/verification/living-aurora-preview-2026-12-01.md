# Deploy verification — December 1, 2026 (PR #226 Living Aurora preview)

Working deployed interface for draft [PR #226](https://github.com/edwardemoryphotography/legacy-codex/pull/226) is **Ready on preview** at tip `3939ada` (Living Aurora default palette + conversation-first fresh Home). Production remains Live on `main` @ `3d32ab3` and was **not** promoted from this tip.

Owner acceptance of [PR #225](https://github.com/edwardemoryphotography/legacy-codex/pull/225) is recorded: Eddie confirmed all seven #225 checks passed on physical iPhone Safari on December 1, 2026 — lifting the prior device-hold named in #226.

## Ladder

- **Merged** — [MISSING] · draft PR #226 open on `feat/living-aurora` → `main` · tip `3939ada`
- **Deployed ✓** — Vercel project **`frontend`** preview Ready `dpl_9DdwLM1aZ5cxva4UMaKCu4L2caGj` · tip `3939ada`
  - Stable review alias: https://living-aurora-preview-legacy-codex.vercel.app
  - Git branch alias: https://frontend-git-feat-livin-fa9388-edwardemoryphotographys-projects.vercel.app
  - Deployment URL: https://frontend-22o0l8kwn-edwardemoryphotographys-projects.vercel.app
- **Runtime Verified ✓ (shell)** — `vercel curl` on tip + stable alias:
  - HTML HTTP 200; `<title>Legacy Codex</title>`
  - Home / conversation markers in HTML or chunks: `New conversation`, `Resume previous work`, `Strategic Delta`, `Back to my next move`, `What’s on your mind?`, `home-dock-controls`, `Economy`, `Deep`
  - Living Aurora CSS present: `:root[data-palette=living]`, `la-amber` / `la-ocean` / `la-ember`
  - Shared shell markers: `Review project`, `See other options`, `Resume this step`, `Compare moves with AI`, `Photos, camera or files`, `Talk live with Codex`, `Route this move`
  - Nested CSS bug (`sd-step-tag .codex-header`) absent
  - `GET /api/analyze` + `GET /api/brief` → `{"configured":true}`
  - Unauthenticated `POST /api/analyze` → `401`
- **#225 acceptance ✓** — owner confirmed physical iPhone Safari acceptance of the seven #225 checks (2026-12-01)
- **Codex review** — Prior tip reviews of `3939ada` reported no major issues (including 2026-12-01 08:22 UTC). A fresh `@codex review` was re-requested with the acceptance comment and was still running at record time — wait for that finish before any merge.
- **Live** — production already Live separately: https://legacy-codex.vercel.app → `frontend` `dpl_7cJLQyaHeC3qb1EMHzRwwmKzSMBX` (`main` @ `3d32ab3` / PR #234). Tip was **not** promoted onto the public alias.

## What this tip changes (preview only)

- Living Aurora palette as the default only when no appearance is saved (amber/ember decorative field; cool orb).
- Conversation-first fresh owner Home: orb → “What’s on your mind?” → composer → Economy/Deep + voice → New conversation / Resume previous work / Strategic Delta row.
- Strategic Delta card stays mounted but collapsed behind its row; row summary from real saved/degraded state.

## Checks run

| Check | Result |
| --- | --- |
| Hosted CI `verify` @ `3939ada` | SUCCESS |
| Vercel – frontend preview | Ready `dpl_9DdwLM1aZ5cxva4UMaKCu4L2caGj` |
| Vercel Preview Comments | SUCCESS |
| #225 physical iPhone acceptance | Owner confirmed 2026-12-01 |
| Stable alias assigned | `living-aurora-preview-legacy-codex.vercel.app` → tip Ready |
| `vercel curl` HTML on tip + stable alias | HTTP 200 · title Legacy Codex · Home markers |
| Living Aurora CSS (`data-palette=living`, `la-*`) | Present |
| Nested CSS bug (`sd-step-tag .codex-header`) | Absent |
| `GET /api/analyze` / `GET /api/brief` | `200 {"configured":true}` |
| Unauthenticated `POST /api/analyze` | `401` |
| Production alias | Unchanged Live @ `3d32ab3` / `dpl_7cJLQyaHeC3qb1EMHzRwwmKzSMBX` · not promoted |
| Codex review after acceptance comment | Running at record time — do not merge until finished |

## Important caveats

- Preview is behind Vercel Deployment Protection (SSO). Raw curl gets Login; use `npx vercel curl` or an allowlisted browser session.
- Canonical production remains Vercel project **`frontend`**, not a project named `legacy-codex`.
- Do **not** promote this preview to production until PR #226 is explicitly marked ready, Codex finishes on the latest tip, and merge/release is authorized.
- Owner dock / collapsed Delta row / Living Aurora on production still need a post-merge Live check — preview has no owner allowlist identity.
- Shell/`vercel curl` does not re-prove the seven #225 device checks; those are owner-attested for #225 only.

## Next

1. Eddie: open https://living-aurora-preview-legacy-codex.vercel.app signed in (Preview allowlist) — tip `3939ada`.
2. Wait for the post-acceptance Codex review on `3939ada` to finish with no P0–P2 findings (or get written OK to merge past).
3. After merge authorization: mark draft ready / merge #226; let `main` auto-deploy to `frontend`; confirm Living Aurora + conversation-first Home on https://legacy-codex.vercel.app.
4. Keep production on **`frontend`** only for https://legacy-codex.vercel.app.

## Verdict

**SHIP WITH FLAGS** — working preview interface Ready and aliased at tip `3939ada`; #225 device acceptance recorded; production Live separately on `main` @ `3d32ab3`; tip not promoted; Codex re-review after acceptance still in flight; post-merge Live owner check open.
