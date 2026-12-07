# Deploy verification — December 2, 2026 (PR #240 mobile layout tip)

Working deployed interface for the Living Aurora production mobile-layout regression is **Ready on preview** at tip `33257a5` (bounded quick-row icons + fresh-only non-collapsing orb stage with short-viewport scroll; cascade harden for overflow / keyboard / composing exclusions). Production remains Live on `main` @ `ce1c9b0` and was **not** promoted from this tip.

Source defect (owner iPhone screenshot on production after #226/#231): quick-row SVGs declared only `viewBox`; CSS set color without rendered width/height, so Safari sized icons to the row. Orb overlapped the greeting; later rows fell below the visible viewport.

## Ladder

- **Merged** — [MISSING] · tip on `cursor/deployed-interface-status-477a` (cascade harden over draft [PR #240](https://github.com/edwardemoryphotography/legacy-codex/pull/240) / `fix/living-aurora-mobile-layout` @ `1fcd057`) → `main`
- **Deployed ✓** — Vercel project **`frontend`** preview Ready `dpl_3UM2DKhfFhz7vRocPLzq1aU5XzZP` · tip `33257a5`
  - Stable review alias: https://mobile-layout-preview-legacy-codex.vercel.app
  - Git branch alias: https://frontend-git-cursor-dep-0138c8-edwardemoryphotographys-projects.vercel.app
  - Deployment URL: https://frontend-nzttq7hf9-edwardemoryphotographys-projects.vercel.app
- **Runtime Verified ✓ (shell)** — `vercel curl` on tip + stable alias:
  - HTML HTTP 200; `<title>Legacy Codex</title>`
  - Home / conversation markers in HTML or chunks: `New conversation`, `Resume previous work`, `Strategic Delta`, `Back to my next move`, `What’s on your mind?`, `home-dock-controls`, `Economy`, `Deep`
  - Icon geometry in JS/CSS: `width:"24"` / `height:"24"` on all three quick-row SVGs; `.ASBAuq_quickRow>svg{width:24px;max-width:24px;height:24px;max-height:24px}`; `grid-template-columns:24px minmax(0,1fr) auto`
  - Fresh-stage CSS present: `[data-fresh-home=true]` with keyboard/composing/reply/immersive/busy/live-voice exclusions; `overflow:hidden auto` (minified from `overflow-x:hidden` + `overflow-y:auto`); hero `--home-orb-size:min(180px,…)` + `min-height:calc(var(--home-orb-size) + 28px)` + `flex:1 0 auto` + `overflow:visible`
  - Living Aurora CSS present: `data-palette=living`, `la-amber` / `la-ocean` / `la-ember`
  - Shared shell markers: `Review project`, `See other options`, `Resume this step`, `Compare moves with AI`, `Photos, camera or files`, `Talk live with Codex`, `Route this move`
  - Nested CSS bug (`sd-step-tag .codex-header`) absent
  - `GET /api/analyze` + `GET /api/brief` → `{"configured":true}`
  - Unauthenticated `POST /api/analyze` → `401`
- **Codex review ✓ (base tip)** — `@codex review` on PR #240 tip `1fcd057` completed with **no major issues** (2026-12-02 00:16 UTC). Cascade harden `33257a5` is additive; no physical-iPhone runtime claim.
- **Live** — production already Live separately: https://legacy-codex.vercel.app → `frontend` `dpl_2YQ1SJgvg2DfcAd3nmovNucAUxCq` (`main` @ `ce1c9b0` / PR #231). Tip was **not** promoted onto the public alias. Production still lacks the icon/stage fix until merge.

## What this tip changes (preview only)

- Explicit 24×24 rendered geometry on New conversation / Resume previous work / Strategic Delta icons (markup + CSS).
- Shrinkable text track (`minmax(0, 1fr)` + `min-width: 0`).
- Fresh-collapsed-only orb stage that cannot shrink away; Home scrolls on short viewports.
- Cascade harden: full overflow override, hero `overflow:visible`, exclusions so immersive.css iOS keyboard/composing contracts are not contested.

## Checks run

| Check | Result |
| --- | --- |
| `npm run check:immersive` (incl. fresh-stage overflow contract) | pass (8/8) |
| Vercel – frontend preview | Ready `dpl_3UM2DKhfFhz7vRocPLzq1aU5XzZP` |
| Stable alias assigned | `mobile-layout-preview-legacy-codex.vercel.app` → tip Ready |
| `vercel curl` HTML on tip + stable alias | HTTP 200 · title Legacy Codex · Home markers |
| Quick-row 24px geometry in deployed CSS/JS | Present |
| Fresh-stage CSS (`data-fresh-home`, overflow, orb min-height) | Present |
| Living Aurora CSS (`data-palette=living`, `la-*`) | Present |
| Nested CSS bug (`sd-step-tag .codex-header`) | Absent |
| `GET /api/analyze` / `GET /api/brief` | `200 {"configured":true}` |
| Unauthenticated `POST /api/analyze` | `401` |
| Production alias | Unchanged Live @ `ce1c9b0` / `dpl_2YQ1SJgvg2DfcAd3nmovNucAUxCq` · not promoted |
| Codex review on PR #240 `1fcd057` | Completed — no major issues |
| Physical iPhone acceptance of this tip | [MISSING] — no runtime claim |

## Important caveats

- Preview is behind Vercel Deployment Protection (SSO). Raw curl gets Login; use `npx vercel curl` or an allowlisted browser session.
- Canonical production remains Vercel project **`frontend`**, not a project named `legacy-codex`.
- Do **not** promote this preview to production until the mobile-layout PR is merge-authorized and Codex finishes on the tip that will merge.
- Shell/`vercel curl` proves source/CSS contracts on the Ready tip; it does **not** prove physical iPhone Safari geometry. Owner device check remains required before calling Live fixed.
- Draft PR #240 tip `1fcd057` is Ready separately (`dpl_3AZ1gdMj8EbdMW7uooEAp79DRcoR`); this resolution tip `33257a5` adds the overflow cascade harden on top.

## Next

1. Eddie: open https://mobile-layout-preview-legacy-codex.vercel.app signed in (Preview allowlist) — tip `33257a5` — confirm icon bounds, greeting/orb separation, all three quick rows, short viewport scroll, and keyboard/composing transitions on iPhone Safari.
2. After device acceptance + merge authorization: merge the mobile-layout tip; let `main` auto-deploy to `frontend`; confirm the regression is gone on https://legacy-codex.vercel.app.
3. Keep production on **`frontend`** only for https://legacy-codex.vercel.app.

## Verdict

**SHIP WITH FLAGS** — working preview interface Ready and aliased at tip `33257a5`; shell CSS/JS contracts verified; Codex clean on base `1fcd057`; production Live separately on `main` @ `ce1c9b0` (still missing the fix); tip not promoted; physical-iPhone acceptance of this tip open.
