# Legacy Codex — Multi-Agent Swarm UX & Design Critique

**Target Evaluated:** [`edwardemoryphotography/legacy-codex`](https://github.com/edwardemoryphotography/legacy-codex) (`main` @ `4186ceb`)  
**Environments Tested:** Live production (`https://legacy-codex.vercel.app`, matching `main` `4186ceb` with live Supabase anonymous sessions) and local Next.js 16.4.6 dev server (`http://localhost:3000`, unmocked + simulated 12-mission / dense-capture returning-owner states) across `1440×900`, `768×1024`, and `375–390×812–844` in Dark, Light, and Light+High-Contrast modes.

---

## How the Swarm Collaborated

Five specialized agents ran in parallel on a shared message board, testing the live rendered UI and cross-checking each other's claims against source code and DOM evidence:

| Agent | Role & Perspective | Key Contribution |
|---|---|---|
| **`app-runner`** | Environment & Live Build Runner | Cloned repo, booted Next.js dev server, verified live Vercel deployment parity, mapped all 13 screens and auth/Supabase caveats. |
| **`first-time-user`** | Cold-Start Newcomer | Walked through the live app cold (desktop + mobile) *before* reading code; exposed the Screen-1 AI rejection wall, post-creation deflation, and personal-lore leakage. |
| **`power-user`** | Returning Daily Operator | Stress-tested resumption speed, click counts, keyboard velocity, 12-mission/dense-capture scaling, serial network waterfalls, and reload persistence bugs. |
| **`design-critic`** | Staff Product & Visual Designer | Diagnosed the 5 stacked CSS strata / 4 conflicting button grammars, inverted focal hierarchy, and synthesized both personas into one unified **Living Aurora Focus Shell**. |
| **`ux-verifier`** | Independent A11y & Fact-Checker | Audited WCAG contrast, focus trapping, ARIA, reduced motion, and network errors; cross-checked every claim from the other three agents, caught 2 subtle overstatements from `first-time-user`, and uncovered bonus Light-mode visibility bugs. |

> [!TIP]
> **Peer Verification in Action:** `ux-verifier` directly pushed back on two claims from `first-time-user` — (1) proving `.glass-menu-overlay` *does* close on manual backdrop clicks while isolating the real bugs (pointer interception over `aria-expanded="true"` + desktop `transform` clipping), and (2) catching that `overflow-x: hidden` masked a real mobile card crush in [`BiometricsTab.tsx`](file:///home/antigravity/legacy-codex/src/components/BiometricsTab.tsx#L117). Both corrections were verified and accepted on the board.

---

## What Already Works Well (Preserve These)

Before changing anything, all four reviewers strongly agreed these core qualities are genuine strengths and should be protected:

1. **Distinctive Living Aurora visual identity:** The deep ocean-slate Dark (`#101820`) and warm linen-sand Light (`#F4EEE5`) glass atmosphere feels calm, intentional, and neurodivergent-friendly — *not* generic SaaS.
2. **Clear, human core value proposition:** Cold-start hero copy in [`HomeContinue.tsx`](file:///home/antigravity/legacy-codex/src/components/HomeContinue.tsx#L37-L46) (*"Name the one thing that matters. Codex keeps your finish line and your next step, so you can come back and continue without rebuilding the context."*) communicates the product in under 5 seconds.
3. **Honest "finish line" & epistemic discipline:** Asking *"How you will know it is done"* instead of vague due dates, and strictly separating AI proposals from human-committed `SavedActions` (with optimistic locking in [`SavedActions.tsx`](file:///home/antigravity/legacy-codex/src/components/SavedActions.tsx#L247) and atomic priority-challenge RPCs in [`MissionTab.tsx`](file:///home/antigravity/legacy-codex/src/components/MissionTab.tsx#L578)).
4. **Solid keyboard focus rings & draft safety:** `:focus-visible` outlines ([`globals.css`](file:///home/antigravity/legacy-codex/src/app/globals.css#L209), [`codex-glass.css`](file:///home/antigravity/legacy-codex/src/app/codex-glass.css#L101)), unsent Home composer draft preservation across reload, and `QuickCapturePanel` ergonomics (`Cmd/Ctrl+Enter`, verbatim Markdown, inline delete confirmation).
5. **Dark-mode active-text contrast:** Zero active-text contrast failures in Dark mode.

---

## Core Diagnosis: Why the Current Interface Feels Fragmented

### 1. Inverted Focal Hierarchy (Fails Both Cold-Start and Daily Users)
- **Returning Owner Home:** The giant idle Orb owns center stage while the active decision is collapsed by default behind a single `STRATEGIC DELTA ›` row ([`HomeTab.tsx`](file:///home/antigravity/legacy-codex/src/components/HomeTab.tsx#L125)). Even when expanded, Home has **zero inline `Start / Pause / Save note / Done` controls**, forcing a trip to `Mission`. Below the orb sit opaque internal-jargon lenses (`Memory`, `Router`, `Inhibition`) and two duplicate triggers (`History` top-right and misleading `Resume previous work` at [`HomeTab.tsx`](file:///home/antigravity/legacy-codex/src/components/HomeTab.tsx#L1390)) that both open ephemeral 6-turn chat history instead of your saved Mission.
- **Cold-Start Guest Home:** Directly under the calm `Name what matters` card sits a bold rejection block: **"This browser account cannot use AI yet."** + **"Sign in to your existing account."** ([`HomeTab.tsx`](file:///home/antigravity/legacy-codex/src/components/HomeTab.tsx#L109-L118)), creating immediate distrust before the user tries anything.
- **Post-Creation Deflation on Mission:** Clicking `Name what matters` jumps to a towering ~3,000px Mission screen whose submit button sits below the fold on both desktop and mobile (due to a ~240px curved-lens orb banner in [`mission-assistance.css`](file:///home/antigravity/legacy-codex/src/app/mission-assistance.css#L54-L87) + 3-step stepper + floating AI pill). Submitting a real mission immediately scolds the user with **"Not enough yet / Needs a concrete step"** ([`StrategicDelta.tsx`](file:///home/antigravity/legacy-codex/src/components/StrategicDelta.tsx#L97-L108), [`strategicDelta.ts`](file:///home/antigravity/legacy-codex/src/lib/strategicDelta.ts#L811)) and stacks **three competing inputs** (`MissionAssistance` vs. neon `Name the concrete step` vs. `SavedActions`).
- **Mission Workspace Bloat:** For returning users, `SavedActions` is pushed down to `y = 892px` at `1440×900` under the orb banner, a duplicate green `StrategicDelta` card (`Return to this saved action ↓`), and a 450px `Pass It Forward` editorial poster sitting above `Attach files`, `Your missions`, and 8 collapsed accordions.

### 2. Five Stacked CSS Strata & Four Conflicting Button Grammars
[`layout.tsx`](file:///home/antigravity/legacy-codex/src/app/layout.tsx#L2-L14) loads **4 font families** (`Instrument Sans`, `Instrument Serif`, `Bricolage Grotesque`, `Figtree`) and **9 global stylesheets** (~4,500 lines, including dead `.codex-tablist` rules in [`globals.css`](file:///home/antigravity/legacy-codex/src/app/globals.css#L116-L176)):
- **Home** runs on *Living Aurora / Codex Glass* (`Bricolage`/`Figtree`, frosted glass).
- **Mission, Codex, Controls, Overview, Territory** still run on legacy charcoal/navy `atmosphere.css` slabs + inline styles in [`ui.tsx`](file:///home/antigravity/legacy-codex/src/components/ui.tsx), patched over with `!important` overrides in [`clear-glass.css`](file:///home/antigravity/legacy-codex/src/app/clear-glass.css).
- **Button hierarchy collision:** Warm-white solid pills ([`HomeContinue.module.css`](file:///home/antigravity/legacy-codex/src/components/HomeContinue.module.css#L203)) clash with neon purple-pink-teal gradient pills (`Save note`, `Save & pause`, `Mark done with note` all screaming at identical primary weight), muted glass pills, and teal outline pills.

### 3. Navigation, Velocity & Identity Leakage
- **13 screens hidden behind 1 hamburger button** ([`CodexApp.tsx`](file:///home/antigravity/legacy-codex/src/components/CodexApp.tsx#L37-L77)), with zero global keyboard shortcuts (`Cmd/Ctrl+K`, `/`, or `Enter` submit on Mission inline inputs).
- **`Appearance` hijacks the Menu** ([`CodexApp.tsx`](file:///home/antigravity/legacy-codex/src/components/CodexApp.tsx#L245), [`ThemeReview.tsx`](file:///home/antigravity/legacy-codex/src/components/ThemeReview.tsx#L20-L36)): sits *above* `Now / Home / Mission`, pushes 10 of 13 tabs off-screen when expanded, renders touching `Dark`/`Light` buttons, and duplicates `Motion` from [`ControlsTab.tsx`](file:///home/antigravity/legacy-codex/src/components/ControlsTab.tsx).
- **Dead-end lists & buried Capture:** `"Your missions"` in [`MissionTab.tsx`](file:///home/antigravity/legacy-codex/src/components/MissionTab.tsx#L2198-L2208) is a static non-clickable `<ul>`; Territory's `MissionDetail` ([`TerritoryTab.tsx`](file:///home/antigravity/legacy-codex/src/components/TerritoryTab.tsx#L263-L281)) has no `"Open in Mission"` handoff; Quick Capture writes from Mission into an inbox buried at the bottom of `Controls` ([`ControlsTab.tsx`](file:///home/antigravity/legacy-codex/src/components/ControlsTab.tsx#L462)) with no search/filter.
- **Personal lore & contradictory status:** [`codex.ts`](file:///home/antigravity/legacy-codex/src/data/codex.ts#L26-L34) labels *"Who Edward Emory is"* / *"Goose Cookbook"* as `"YOUR REFERENCE LIBRARY"`; [`FoundryOperationalReadout.tsx`](file:///home/antigravity/legacy-codex/src/components/FoundryOperationalReadout.tsx#L49-L52) leaks `deriveFoundryState()`; [`ControlsTab.tsx`](file:///home/antigravity/legacy-codex/src/components/ControlsTab.tsx#L320) prints green `SIGNED IN • <uuid>` for anonymous guest sessions; [`ConstraintValidatorTab.tsx`](file:///home/antigravity/legacy-codex/src/components/ConstraintValidatorTab.tsx#L87) hardcodes `"only on Eddie's account"` right after claiming `"Live Claude analysis is enabled."` ([line 291](file:///home/antigravity/legacy-codex/src/components/ConstraintValidatorTab.tsx#L291)).

---

## Verified Bugs & Accessibility Blockers Ledger

Every item below was independently reproduced in the live app and confirmed in source by `ux-verifier`:

| Severity | Category | Confirmed Defect & Exact Source Location |
|---|---|---|
| **P0** | A11y / Contrast | **Invisible Menu button in Light + High Contrast:** [`clear-glass.css`](file:///home/antigravity/legacy-codex/src/app/clear-glass.css#L145-L172) forces `rgba(5, 7, 18, .94) !important` without dark-mode scoping or color inversion (black-on-black). |
| **P0** | A11y / Contrast | **Invisible input text in Light mode:** [`ConstraintValidatorTab.tsx`](file:///home/antigravity/legacy-codex/src/components/ConstraintValidatorTab.tsx#L310) hardcodes `background: '#0f0f18'` with `color: 'var(--text)'` (`~1.16:1` contrast). |
| **P0** | A11y / Contrast | **Severe Light-mode WCAG AA failures:** Hardcoded pastel text (`1.10–1.12:1`) in [`SprintLinkerTab.tsx`](file:///home/antigravity/legacy-codex/src/components/SprintLinkerTab.tsx#L195) & [`ConstraintValidatorTab.tsx`](file:///home/antigravity/legacy-codex/src/components/ConstraintValidatorTab.tsx#L218), and hardcoded dark translucent boxes (`1.75–2.61:1`) in [`FoundryOperationalReadout.tsx`](file:///home/antigravity/legacy-codex/src/components/FoundryOperationalReadout.tsx#L38), [`ProtocolsTab.tsx`](file:///home/antigravity/legacy-codex/src/components/ProtocolsTab.tsx#L81), [`BiometricsTab.tsx`](file:///home/antigravity/legacy-codex/src/components/BiometricsTab.tsx#L167), [`OverviewTab.tsx`](file:///home/antigravity/legacy-codex/src/components/OverviewTab.tsx#L82), [`ResumptionLogTab.tsx`](file:///home/antigravity/legacy-codex/src/components/ResumptionLogTab.tsx#L203). |
| **P0** | A11y / Focus | **Un-trapped `#codex-menu` dialog & lost focus on navigation:** [`CodexApp.tsx`](file:///home/antigravity/legacy-codex/src/components/CodexApp.tsx#L176-L204) declares `role="dialog" aria-modal="true"` without focus trapping or `inert` on `<main>`, drops focus to `BODY` on screen switch, never updates `document.title`, and has no skip-to-main link. |
| **P0** | Data Loss | **Protocols form overwrites saved state on revisit:** [`ProtocolsTab.tsx`](file:///home/antigravity/legacy-codex/src/components/ProtocolsTab.tsx#L27-L31) initializes inputs from `DEFAULT_DEPLOY` instead of persisted `deploy`. |
| **P1** | Persistence | **3 broken reload persistence paths:** No URL/hash tab sync breaking `#codex=` deep links ([`CodexApp.tsx`](file:///home/antigravity/legacy-codex/src/components/CodexApp.tsx#L85)); `density` & `fontScale` dropped on boot ([`CodexApp.tsx`](file:///home/antigravity/legacy-codex/src/components/CodexApp.tsx#L148-L160)); AI `Deep` tier resets to `Economy` ([`homeSession.ts`](file:///home/antigravity/legacy-codex/src/lib/homeSession.ts#L132)). |
| **P1** | Layout / Mobile | **Mobile KPI card crush (`375–390px`):** [`BiometricsTab.tsx`](file:///home/antigravity/legacy-codex/src/components/BiometricsTab.tsx#L117) (`gridTemplateColumns: 'auto 1fr'`) crushes and right-clips 4 KPI cards (masked by `overflow-x: hidden`). |
| **P1** | Layout / Desktop | **Clipped menu overlay backdrop:** [`immersive.css`](file:///home/antigravity/legacy-codex/src/app/immersive.css#L50) (`transform: translateX(-50%)` on Home shell) traps fixed `.glass-menu-overlay` ([`codex-glass.css`](file:///home/antigravity/legacy-codex/src/app/codex-glass.css#L52)), leaving undimmed non-dismissing viewport edges at `1440px`. |
| **P1** | Runtime / Perf | **Prod HTTP 406 / 403 noise & serial Supabase waterfall:** [`ControlsTab.tsx`](file:///home/antigravity/legacy-codex/src/components/ControlsTab.tsx#L130-L134) uses `.single()` instead of `.maybeSingle()` (HTTP 406 for new accounts); [`useHomeAccess.ts`](file:///home/antigravity/legacy-codex/src/hooks/useHomeAccess.ts#L45) triggers 6× HTTP 403 for guests; [`useMissionTerritory.ts`](file:///home/antigravity/legacy-codex/src/hooks/useMissionTerritory.ts#L56-L86) awaits 6 Supabase queries sequentially and refetches 16–19 requests on every tab switch. |
| **P1** | A11y / Motion | **Broken reduced-motion rules & ARIA gaps:** [`globals.css`](file:///home/antigravity/legacy-codex/src/app/globals.css#L280-L284) targets `html` only (not descendants); [`mission-assistance.css`](file:///home/antigravity/legacy-codex/src/app/mission-assistance.css#L480) uses invalid `[data-reduced-motion="true"] html::after`; `Refresh saved actions` ([`SavedActions.tsx`](file:///home/antigravity/legacy-codex/src/components/SavedActions.tsx#L226)) is `20px` tall (< 24px WCAG 2.5.8); missing `<label>`/`aria-label` in [`BriefTab.tsx`](file:///home/antigravity/legacy-codex/src/components/BriefTab.tsx#L92-L98) & [`MissionTab.tsx`](file:///home/antigravity/legacy-codex/src/components/MissionTab.tsx#L2554-L2570); missing `aria-pressed` on Territory/Overview toggles; incomplete `tablist` in [`OriginTab.tsx`](file:///home/antigravity/legacy-codex/src/components/OriginTab.tsx#L30-L42); heading skips in `ResumptionLogTab` & [`OverviewTab.tsx`](file:///home/antigravity/legacy-codex/src/components/OverviewTab.tsx#L111). |
| **P2** | Polish / Copy | **Visual & copy bugs:** Orb oval squash (`81×50`) during transitions ([`OrbHost.tsx`](file:///home/antigravity/legacy-codex/src/components/OrbHost.tsx#L322)); clipped `40` count badge in [`CodexTab.tsx`](file:///home/antigravity/legacy-codex/src/components/CodexTab.tsx); stretched left-aligned `.secondary` button ([`HomeContinue.module.css`](file:///home/antigravity/legacy-codex/src/components/HomeContinue.module.css#L234-L246)); duplicate `"Sign in and sync"` / `"Sign in to sync"` buttons ([`ControlsTab.tsx`](file:///home/antigravity/legacy-codex/src/components/ControlsTab.tsx#L327-L332)); `"No artifact/system language detected in: none."` ([`SprintLinkerTab.tsx`](file:///home/antigravity/legacy-codex/src/components/SprintLinkerTab.tsx#L94)); dead-end empty states in [`BriefTab.tsx`](file:///home/antigravity/legacy-codex/src/components/BriefTab.tsx#L54) & [`TerritoryTab.tsx`](file:///home/antigravity/legacy-codex/src/components/TerritoryTab.tsx#L132); non-interactive docked Orb ([`CodexApp.tsx`](file:///home/antigravity/legacy-codex/src/components/CodexApp.tsx#L232)). |

---

## Converged Redesign Blueprint: The Living Aurora 3-Zone Focus Shell

All four critique/verification agents converged on **one unified architecture** that solves cold-start clarity, daily power-user speed, and WCAG compliance simultaneously — without splitting into "beginner mode" vs. "pro mode":

```mermaid
flowchart TD
    TopRail["Persistent Primary Rail (<nav>): Now | Missions | Territory | + Capture | Cmd+K | Sign in / Settings"]
    TopRail --> Now["NOW (Unified Home + Active Commitment)"]
    TopRail --> Missions["MISSIONS (2-Column Execution Workspace)"]
    TopRail --> Territory["TERRITORY (Compact 1-Row Toolbar + Actionable Graph)"]
    TopRail --> Dialogs["Native <dialog> Sheets: Cmd/Ctrl+K Palette & Global Quick Capture (Cmd+Shift+C)"]

    Now --> Day1["Day 1 (0 Missions): Inline 2-field 'Name what matters' -> Instant inline 'What's your next step?'"]
    Now --> Day30["Day 30 (Active): Un-collapsed Primary Commitment + Expandable 'Where I left off' note + Inline Start/Pause/Done + Ambient 48px Orb + '/' Composer"]
```

### 1. Seamless Day-1 → Day-30 **`Now`** Surface
- **Cold start (0 missions):** Put the 2-field *"What are you finishing?"* + *"How will you know it's done?"* form **inline inside the `Now` hero card**. Immediately on submit, transition inline to **one** auto-focused *"What's your very next step?"* input (`Enter` to commit) — eliminating the Mission redirect, the `"Not enough yet"` wall, and the 3-input collision so a newcomer reaches a resumable state in under 30 seconds.
- **Returning user (active commitment):** Open **un-collapsed** directly onto the active commitment: Primary Mission title, status badge, bold next step, expandable 2–3 line *"Where I left off"* note (`Cmd/Ctrl+Enter` to save Markdown/links, keeping the optimistic lock in [`SavedActions.tsx`](file:///home/antigravity/legacy-codex/src/components/SavedActions.tsx#L247)), and strict 3-tier inline buttons (`Start / Mark done` solid Primary; `Save & pause` / `Save note` subtle glass Secondary; `Compare moves` ghost Tertiary). Visually separate `AI Proposal · not saved` cards from committed actions.
- **Ambient Orb & Clean Composer:** Shrink the idle Orb to an interactive `44–56px` status emblem in the `Now` header (fixing aspect-ratio squash), expanding to hero stage only during active Live Voice or deep processing. Move `Memory / Router / Inhibition / Brief / Triage` into `/` slash commands + a `+` composer menu; rename `Resume previous work` → `Past chats` and remove the duplicate `History` button.
- **Truthful, calm account/AI framing:** Replace the Screen-1 AI rejection block with a quiet top-right `Sign in` link; disclose AI/sync availability contextually when an AI action is invoked, align copy truthfully across `Brief` and `Constraint Validator`, and never show green `SIGNED IN • <hex>` for anonymous guest sessions.

### 2. 4-Item Primary Rail + Native `<dialog>` Command Palette & Capture Drawer
- **Semantic Primary Rail (`<nav aria-label="Primary">`):** `Now | Missions | Territory | + Capture` + skip-to-main link, URL hash/`#codex=` sync, `document.title` updates, and focus management to `<main>`/`<h1>` on view switch.
- **Cross-Object `Cmd/Ctrl+K` (native `<dialog>.showModal()`):** Bucket results into **`Your Work`** (Missions, Quick Captures, Territory entities — ranked first) and **`Playbook & Reference`** (built-in Codex entries clearly labeled as reference guides, never disguised as user notes).
- **Global Quick Capture Drawer (`Cmd+Shift+C`):** Auto-focused composer + searchable/filterable inbox + 1-click *"Attach to Primary"* / *"Park as mission"*, rescuing Capture from the bottom of `Controls`.
- **Demote Secondary & Unbuilt Tools:** Tuck `Brief`, `Origin Atlas`, `Sprint Linker`, `Resumption Log`, `Protocols`, `Constraint Validator`, and unconfigured `Biometrics`/Foundry panels into `Library & Tools` / `Cmd+K`. Merge `Appearance` (`ThemeReview`) and `Controls` into one **Settings & Sensory** surface.

### 3. Single Living Aurora Token System & De-bloated Mission Workspace
- **Collapse the 5 CSS strata into 1 semantic token layer** with explicit Dark, Light, and `[data-theme="light"][data-high-contrast="true"]` pairings; delete dead `.codex-tablist` rules, `clear-glass.css` `!important` hacks, hardcoded `rgba(10,12,19,*)` / `#0f0f18` / pastel inline styles, and `transform` on `.codex-shell`.
- **2 font families max** (`Bricolage Grotesque` display + `Figtree` UI/body) and **1 strict 3-tier button system** (retire the neon magenta-gradient buttons; enforce `≥ 44px` hit targets).
- **2-Column Mission Workspace:** Remove the ~240px curved-lens orb banner and duplicate `StrategicDelta` summary box; move `Pass It Forward` out of the execution fold; split desktop into **Main** (one authoritative Active Commitment + Next-Move Comparison) and **Right Rail** (clickable Mission switcher previewing finish lines/blockers + Evidence + Files + Parked Captures, preserving Priority Challenge confirmation *only* when displacing Primary).
- **Compact Territory + Fast Data Loading:** Merge Territory's 3 stacked pill rows into one horizontal toolbar so the graph sits above the fold, add `"Open in Mission"` to `MissionDetail`, parallelize the 6 serial Supabase queries in [`useMissionTerritory.ts`](file:///home/antigravity/legacy-codex/src/hooks/useMissionTerritory.ts#L56-L86) with `Promise.all`, and lift shared state above tab boundaries so switching tabs is instant.

---

## Prioritized Implementation Roadmap

1. **Phase 0 — Immediate Bug, A11y & Persistence Fixes (Low Risk, High Trust)**
   - Fix Light+High-Contrast black-on-black menu ([`clear-glass.css`](file:///home/antigravity/legacy-codex/src/app/clear-glass.css#L145-L172)), Light-mode invisible input & contrast failures, `ProtocolsTab` data-loss bug, `BiometricsTab` mobile grid crush, `ControlsTab` `.maybeSingle()` HTTP 406 + duplicate Sign-In buttons + anonymous `SIGNED IN` badge, reduced-motion selectors, and reload persistence for `activeTab`/`#codex=`, `density`/`fontScale`, and `tier`.
2. **Phase 1 — The `Now` Surface & 4-Item Primary Rail (Biggest UX Leap)**
   - Ship the semantic `<nav>` primary rail + native `<dialog>` `Cmd/Ctrl+K` palette + global Quick Capture drawer; build the inline Day-1 (`Name what matters` → `Next step`) & Day-30 (un-collapsed inline-actionable commitment) `Now` card; shrink idle Orb to `48px`; demote AI gate to quiet header `Sign in`; parallelize + lift `useMissionTerritory`.
3. **Phase 2 — Single Living Aurora Design System & 2-Column Mission Workspace**
   - Consolidate the 9 stylesheets & 4 fonts into one semantic Living Aurora token layer + 3-tier button system; refactor `MissionTab` into the de-bloated 2-column workspace with clickable Mission switcher; compact `TerritoryTab`'s toolbar and add `"Open in Mission"`.
