# Handoff: Living Focus Shell + WebGL2 Orb (Legacy Codex)

Branch: `feat/living-focus-shell-webgl-orb` (base `main` @ `4186ceb`). Do not commit to `main`.
M1 (foundation) is DONE and verified. M2+ is NOT started. Do not use a multi-agent swarm; implement directly, small commits.

## Files in this folder
- `orb-prototype.html` — approved visual/interaction target (single file, open in browser). Live copy: https://legacy-codex-orb-4srytn4iua-ue.a.run.app
- `particle-engine.js` — zero-dependency WebGL2/GLSL ES 3.00 engine (`PlumeSphereEngine`, `ParticleLandscapeEngine`, Canvas2D fallback), exposed as `window.LegacyCodexParticles`. PORT THIS; do not redesign.
- `ux-critique.md` — 5-persona UX/a11y critique + roadmap.
- `hermes-audit.md` — independent audit of the prototype (5 findings, all verified real).

## Done in M1 (commits ac4d1c7..5c76090)
Single Living Aurora token layer (6 modes), `ui.tsx` a11y primitives (>=44px 3-tier buttons), `uxPrefs.ts`, `urlNavigation.ts`, `missionMutations.ts`, desktop split-container CSS, WCAG AA contrast (222/222), reduced-motion fixes. Vitest 1019 pass, tsc/eslint/check:immersive green.

## TODO (in order)
1. **Engine**: port `particle-engine.js` -> `src/lib/particleEngine.ts`. 40k particles hero / 14k docked; landscape 108x68 grid; layout-based resize (`clientWidth/Height`, ignore CSS transforms); radial edge fade; StrictMode-safe `destroy()`; freeze on reduced motion; Canvas2D fallback.
2. **`CodexOrb.tsx`** (lines ~55-240): swap in the engine. Keep `codexOrbState()`, `src/lib/orbPresentation.ts`, `--codex-voice-level`, existing tests, `.codex-orb-stage[aria-hidden]`. Palette: obsidian + ice-blue/cerulean/platinum. NEVER Ember `#FFB05C`, no magenta.
3. **`OrbHost.tsx`** lines ~278, 302, 322: replace non-uniform FLIP scale with isotropic `s = min(fromW,fromH)/min(toW,toH)` + center translate. Add `mode: 'hero'|'docked'`, `engaged`, 56px dock, safe `onActivate`.
4. **`ParticleLandscape.tsx`** (new): mount once in `CodexApp.tsx` outside `.codex-shell`. Max 2 WebGL contexts total. Unmount/destroy when `data-theme="light"`, `data-high-contrast="true"`, or `data-glass-opaque="true"`.
5. Retire `thinking-orbs`: remove from package.json, delete `ActivityOrb.tsx`, replace `ConstraintValidatorTab.tsx:~333` with a CSS/SVG 20px spinner.
6. `aurora-presence.css` (~lines 29, 69): icy stops. `HomeTab.tsx` (~973-983): telemetry line.
   - idle `IDLE · READY`; listening `LISTENING · VOICE ACTIVE`; thinking `THINKING · READING CONTEXT → COMPARING MOVES`; routing (acting/reconstructing) `ROUTING · EVALUATING 2 PATHS`; committed (1100ms) `COMMITTED · STEP SAVED`; error `INTERRUPTED · WORK PRESERVED`.
7. **Lifted `AppDataContext`** (`src/contexts/AppDataContext.tsx`): parallelize `useMissionTerritory` with `Promise.all`; expose `territory, refreshTerritory, upsertMissionInTerritory, access, user, capture, noteDrafts, setNoteDraft, clearNoteDraft`.
8. **Option B `Now` layout** (`HomeTab`, `CodexApp`):
   - Desktop >=1024px (test 1440x900): left ~58% Active Commitment (Day 30) or inline 2-field "Name what matters" form (Day 1); right ~42% 260-300px sphere + telemetry. Next step + Mark done (Day 30) and first prompt + input (Day 1) must be above y=900. Dock to 56px on Missions/Territory.
   - Mobile <1024px (test 390x844): 56px docked orb in header when idle; expand to hero on listening/thinking/routing/tap. Same above-fold items above y=844.
9. **5 Hermes invariants** (each needs a test):
   1. Option B above-fold assertions (above).
   2. Per-mission `noteDrafts` buffer: unsaved "Where I left off" is NEVER overwritten by Capture "Attach to Primary", step toggles, or background refetch. (Prototype bug: `renderActiveCommitment()` clobbered it.)
   3. Day 1 orb tap stays in setup; focus active field / show field help.
   4. No hardcoded "Saved 4m ago · Rev 4"; derive "Just created"/"Not saved yet". Day 1 create -> `upsertMissionInTerritory` so Territory updates immediately.
   5. Playwright E2E for 1-4.
10. Phase 0 bugs: Light+HC black-on-black menu; `#0f0f18` input (`ConstraintValidatorTab.tsx:310`); `ProtocolsTab.tsx:27-31` data loss (sync draft after `useLocalStorage` mounted); `BiometricsTab.tsx:117` mobile grid; `ControlsTab` `.single()` -> `.maybeSingle()`, no green "SIGNED IN" for guests, dedupe sign-in; persist tab hash/density/fontScale/tier (`CodexApp.tsx:148-160`, `homeSession.ts:132`).
11. Later (lower priority): 4-item rail (Now | Missions | Territory | + Capture), Cmd/Ctrl+K and Cmd+Shift+C native `<dialog>`s, 2-column MissionTab (keep optimistic locking in `SavedActions` and the `apply_priority_challenge_atomic` RPC), compact Territory.

## Gates before opening a PR
`npm test`, `npm run check:immersive`, `npx tsc --noEmit`, `npm run build`; browser check at 1440x900 and 390x844 in Dark/Light/High-Contrast with `data-motion` soft/reduced: <=2 WebGL contexts, no oval squash, drafts survive Capture attach.
