# Deploy verification — December 2, 2026 (PR #240 mobile layout tip)

Working deployed interface for the Living Aurora production mobile-layout regression is on tip `cursor/deployed-interface-status-1708` (bounded quick-row icons + fresh-only non-collapsing orb stage with short-viewport scroll; cascade harden for overflow / keyboard / composing exclusions). Production remains Live on `main` @ `ce1c9b0` and was **not** promoted from this tip.

Source defect (owner iPhone screenshot on production after #226/#231): quick-row SVGs declared only `viewBox`; CSS set color without rendered width/height, so Safari sized icons to the row. Orb overlapped the greeting; later rows fell below the visible viewport.

Owner acceptance boundary (PR #240 comment, 2026-12-02): exact-head CI + independent review; verify *actual rendered* mobile Home at 320–430px / short viewport; confirm 24×24 icon boxes, no heading/orb overlap, three quick actions reachable, conversation/Strategic Delta/open/close/resume/voice intact; coordinate HomeTab overlap with #228; do not infer an iPhone pass from the source-contract test; keep MERGED / DEPLOYED / DEVICE-VERIFIED / OWNER-ACCEPTED separate; no production promotion from that comment.

## Ladder

- **Merged** — [MISSING] · tip on `cursor/deployed-interface-status-1708` (cascade harden over draft [PR #240](https://github.com/edwardemoryphotography/legacy-codex/pull/240) / `fix/living-aurora-mobile-layout` @ `1fcd057`) → `main`
- **Deployed ✓** — Vercel project **`frontend`** preview Ready `dpl_7R1FfTyBJE6m9uDbBL2YPbvSocvt` · tip `d6dfdb2`
  - Stable review alias: https://mobile-layout-preview-legacy-codex.vercel.app
  - Git branch alias: https://frontend-git-cursor-dep-ae2f60-edwardemoryphotographys-projects.vercel.app
  - Deployment URL: https://frontend-pg7mi2wuy-edwardemoryphotographys-projects.vercel.app
  - Status PR: [#243](https://github.com/edwardemoryphotography/legacy-codex/pull/243)
- **Runtime Verified ✓ (shell)** — `npm run check:immersive` 8/8; `vercel curl` on tip: HTML 200; Home markers; `.ASBAuq_quickRow>svg{width:24px;max-width:24px;height:24px;max-height:24px}`; `grid-template-columns:24px minmax(0,1fr) auto`; fresh-stage `overflow:hidden auto` + orb `min-height` + `overflow:visible`; Living Aurora CSS; nested bug absent; analyze/brief GET configured; unauth POST analyze 401
- **Runtime Verified ✓ (rendered mobile emulation)** — Chrome mobile emulation at 320×700, 390×844, 430×932 and short heights 320×568, 390×600, 430×640. Exact `getComputedStyle` / `getBoundingClientRect`: all three quick-row SVGs **24×24**. Heading/orb never overlap (orb bottom always above “What’s on your mind?” top). All three quick rows fully in viewport. Composer intact; Strategic Delta open/close works. Artifacts under `/opt/cursor/artifacts/home-owner-mockauth-*`. **Not** physical iPhone Safari; owner Home required a client-side auth stub for local render (missions read degraded → “Could not read your missions” expected without real data).
- **Codex review ✓ (base tip)** — `@codex review` on PR #240 tip `1fcd057` completed with **no major issues** (2026-12-02). Cascade harden is additive. Exact-head CI `verify` on `1fcd057`: success.
- **DEVICE-VERIFIED / OWNER-ACCEPTED** — [MISSING]
- **Live** — production already Live separately: https://legacy-codex.vercel.app → `frontend` `dpl_2YQ1SJgvg2DfcAd3nmovNucAUxCq` (`main` @ `ce1c9b0` / PR #231). Tip **not** promoted; production still lacks the fix until merge.

## What this tip changes (preview only)

- Explicit 24×24 rendered geometry on New conversation / Resume previous work / Strategic Delta icons (markup + CSS).
- Shrinkable text track (`minmax(0, 1fr)` + `min-width: 0`).
- Fresh-collapsed-only orb stage that cannot shrink away; Home scrolls on short viewports.
- Cascade harden: full overflow override, hero `overflow:visible`, exclusions so immersive.css iOS keyboard/composing contracts are not contested.

## #228 HomeTab coordination

[PR #228](https://github.com/edwardemoryphotography/legacy-codex/pull/228) (`fix/new-conversation-live-voice`) disables New conversation / Continue while live voice is active (`disabled={busy || liveActive}`) in Mission and history chip paths. This layout tip does **not** absorb that behavior change. Fresh-stage CSS already excludes `data-live-voice-active`, so the short-viewport scroll override does not fight live-voice immersive contracts. Merge order: either tip can land first; rebase the later PR on `HomeTab.tsx` before combining.

## Checks run

| Check | Result |
| --- | --- |
| `npm run check:immersive` (incl. fresh-stage overflow contract) | pass (8/8) |
| Exact-head CI on PR #240 `1fcd057` (`verify`) | success |
| Codex review on PR #240 `1fcd057` | Completed — no major issues |
| Rendered mobile emulation (320 / 390 / 430 + short height) | PASS — 24×24 icons; no overlap; three rows reachable; SD toggle OK |
| Vercel – frontend preview | Ready `dpl_7R1FfTyBJE6m9uDbBL2YPbvSocvt` |
| Stable alias assigned | `mobile-layout-preview-legacy-codex.vercel.app` → tip Ready |
| `vercel curl` HTML / 24px / fresh-stage / Living Aurora / APIs | Pass |
| Production alias | Unchanged Live @ `ce1c9b0` / `dpl_2YQ1SJgvg2DfcAd3nmovNucAUxCq` · not promoted |
| Physical iPhone acceptance of this tip | [MISSING] — no runtime claim |

## Next

1. Eddie: open https://mobile-layout-preview-legacy-codex.vercel.app signed in (Preview allowlist) — tip `d6dfdb2` / PR #243 — confirm icon bounds, greeting/orb separation, all three quick rows, short viewport scroll, and keyboard/composing transitions on iPhone Safari.
2. After device acceptance + merge authorization: merge the mobile-layout tip; let `main` auto-deploy to `frontend`; confirm the regression is gone on https://legacy-codex.vercel.app.
3. Keep production on **`frontend`** only for https://legacy-codex.vercel.app. Coordinate merge with #228 HomeTab live-voice disable.

## Verdict

**SHIP WITH FLAGS** — working preview Ready and aliased at tip `d6dfdb2`; shell CSS/JS contracts verified; desktop-browser mobile emulation RENDER PASS; Codex/CI clean on base `1fcd057`; production Live separately on `main` @ `ce1c9b0` (still missing the fix); tip not promoted; DEVICE-VERIFIED / OWNER-ACCEPTED still open.
