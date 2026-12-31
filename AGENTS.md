# AGENTS.md

This file provides guidance to Codex (Codex.ai/code), Claude Code, Cursor, Grok Build, OpenAI coding agents, and any other AI coding agent working with this repository.

## What Legacy Codex is

**Legacy Codex is a way to borrow a mind, not a productivity app.** Missions, steps and screens are how a person reaches it, not what it is. Judge a design choice by whether it helps someone get unstuck in a way they could not have managed alone, and do not describe the product as a planner or task manager.

## Authority model

**CURRENT USER INTENT HAS AUTHORITY.** Within repository guidance, Eddie's current explicit instructions outrank historical freezes, conservative defaults, coordination records, shared standards, and tool run cards. Platform/system safety requirements and actual access controls remain binding.

1. An explicit implementation, redesign, repair, refactor, completion, debugging, deployment, or other coding request authorizes the reversible application changes reasonably necessary to accomplish it, including `src/app/`, `src/components/`, `src/lib/`, and `src/hooks/`. No magic phrase or second go-ahead is required.
2. This file canonically owns repo-local agent behavior, commands, and architecture. `CLAUDE.md` imports it and adds only tool-specific notes. Applicable shared standards supply the baseline; the Goose Cookbook supplies doctrine. `STATE.md`, task queues, inventories, handoffs, and historical records supply knowledge and coordination, not additional authorization gates. Read them to preserve product direction, ownership, deployment facts, and lessons.
3. Infer routine implementation details from the repository and current product direction, state consequential assumptions briefly, and proceed autonomously with reversible changes, investigation, debugging, refactoring, documentation, testing, and verification. Use the smallest sufficient solution; a broader change is appropriate when the requested outcome requires it. Do not reopen unrelated completed work.
4. Ask only when a missing decision materially changes the intended product, credentials or access genuinely prevent progress, or the next action needs human authorization under point 5. Complete the safe authorized work first; identify the specific blocked action and needed decision. Ordinary uncertainty is a reason to investigate, not automatically to stop.
5. **Human authorization boundaries.** Destructive or irreversible actions, destructive production-data changes, credential creation/rotation or disclosure, purchases, billing/plan changes and spend commitments, project/deployment deletion, DNS/alias changes, and shared-history rewrites require specific authorization covering the target and consequences. A broad coding request does not supply that authorization. Check the current session first: specific authorization already given need not be requested again, unless scope or consequences change or a platform approval is mandatory. Never expose secrets in code, logs, commits, or chat, and never bypass access controls. Routine commits, branch pushes, PRs, and deployments within an explicitly requested release are not gated merely because they occur outside a checkout. Verify deployment targets and respect repository protections.
6. Run proportional verification that establishes the result and required repository gates. Repeat checks only after relevant changes, to resolve a concrete remaining risk, or to satisfy a required gate.
7. Own the task through its requested finish line. Continue through merge, deployment, and runtime verification when those are part of the requested outcome and authorized; a plan, commit, PR, or green build alone does not establish that outcome. Report **Merged → Deployed → Runtime Verified → Live** separately, supported by evidence; mark stages that do not apply (such as runtime checks for instruction-only changes) explicitly.

### History: what this replaces

This file and `STATE.md` previously required Eddie to say the literal phrase "REWRITE THE APP CODE" before any agent could touch `src/app/`, `src/components/`, `src/lib/`, or `src/hooks/`. That blanket gate is retired: it didn't distinguish a routine bug fix from an actual ground-up redesign, and it silently overrode explicit task authorization in exactly the way point 2 above forbids. The underlying intent — don't casually rewrite working application code — is preserved as ordinary engineering judgment (smallest sufficient solution, per RULES below), not as a permission gate. See `STATE.md` Repo-local notes for the retirement note and its history.

### Definition of done

For coding tasks, "done" means the requested end state is actually reached — not merely planned, committed, or partially evidenced:

- A bug-fix request is done when the bug is fixed and verified, not when a diff exists.
- A redesign/implementation request is done when the implementation is complete and verified, not when a plan is written.
- A "deploy and verify" request is done only after runtime verification; a successful build alone is not done.
- A PR, commit, build, or deployment is evidence of progress toward the outcome the user asked for, not a substitute for it, unless a PR/commit/build was literally all that was asked for.

## Cross-repo engineering standards

The Legacy Codex Standards Kit (product definition, task lifecycle, design tokens, intelligence governance, SHIPPED ladder) is governed from `codex-control-panel/standards/` (Standards Kit 2.2.0). Eddie's selected Control Panel design is adapted in `control-panel.css` and the Mission task router; production defaults to dark; the user-requested Appearance menu now permits light and four decorative palettes. Routing is explicitly local-rules handoff preparation, not external-tool execution. Model calls remain server-only and owner-gated. See `docs/CONTROL-PANEL-INTEGRATION.md` for boundaries. §9 discovery-before-modification and `standards/AGENT-BEHAVIOR.md` apply underneath the repo-specific doctrine and sanity gate here.

## Mandatory cognitive doctrine

Read [the October 2026 builder continuity correction](docs/verification/builder-continuity-2026-10-31.md) before interpreting system-level intent. It records a real regression: an AI treated the August 9 Goose discovery as new, made Eddie re-explain it, and substituted rhetoric and irrelevant consciousness qualifications for working software. Recover connected sources yourself; preserve the established intent; turn the correction into a tested change in this application. Do not introduce consciousness/sentience qualifications into an engineering request. Do not promise that no future model will repeat the failure.

For model-authored claims of verified outcomes, read [the November 2 claim-integrity record](docs/verification/claim-integrity-2026-11-02.md). The human purpose is to protect people who cannot be expected to recognize confident unsupported statements. Source presence, a model's self-check, or an apology cannot establish independent verification; reject unsupported completed-result assertions before publication. Do not mistake the initial narrow gate for comprehensive fact checking, and never punish a well-founded correction merely for changing a claim.

Use the existing **Orient → Verify → Define → Plan → Execute → Validate → Record** protocol from the source linked in that correction; retain the older Spark → Study version as historical provenance, not a replacement. Before closing a system-level builder session, run `npm run check:builder -- --response /absolute/path/to/outcome.txt` on the concise proposed outcome, then apply the correction's substantive source/evidence rubric. CI runs the authentic negative regressions with `npm run check:builder`. A mechanical pass is not evidence of source comprehension, learned behavior, or a successful human workflow.

Before interpreting system-level intent, read the canonical Goose Cookbook:

`EdwardEmoryPhotography/codex-system-architecture/notion-wiki/docs/GOOSE-COOKBOOK.md`

Core rules even if the canonical file is temporarily unavailable:

- **Don't preserve every experience. Preserve what the experience taught the system.**
- **CATCH THE FUCKING BOOMERANG.** When different analogies, artifacts, corrections, implementations, or verified evidence keep returning to the same latent structure, infer the shared architecture instead of treating them as unrelated local topics.
- **The build can become the explanation.** New implementation evidence may make a pre-existing end-state newly legible; do not automatically narrate that as a newly expanded vision.
- **Make the idea representable across different kinds of minds.** Preserve meaning across human narrative, machine-readable structure, and executable software.
- Before closing a task ask: **What did this interaction teach the system that the next instance should not have to rediscover?** If it matters, encode it durably.

Runtime models do not automatically inherit this file. `src/lib/cognitiveDoctrine.ts` is the reviewed Cookbook projection consumed by `/api/analyze`, `/api/delta-operation`, and `/api/delta-review`; Codex → Root → North Star is its readable source-linked counterpart. Preserve this connection when changing model calls. Review projections against the canonical source rather than promoting a local prompt into a new doctrine owner. Verify reasoning quality with real supplied artifacts; prompt wiring alone does not establish it.

## Recovered boomerangs: historical evidence is not learned behavior

The public-safe **Boomerang Casebook** is `src/lib/boomerangCasebook.ts` and is surfaced at **Codex → Root → Boomerang Casebook**. Read `docs/boomerangs/README.md` for its source-coverage and privacy boundary; the full next-build requirements are in `docs/boomerangs/BUILD_PROMPT.md`. This historical source index does not supersede the canonical Goose Cookbook.

**Do not** treat recovered cases as confirmed user-specific lesson events, auto-inject all cases into prompts, infer independent transfer from retrieval, or publish private owner transcripts. For a meaningful candidate connection, inspect actual sources and produce source → target → shared structure → reasoning bridge → practical consequence → contrary evidence / verification. Then use the existing owner-approved Project Review learning workflow to confirm scope and conditions. A future independent behavior difference must be observed before calling the lesson inherited.

**Incident candidates.** `src/lib/incidentCandidates.ts` holds lesson candidates reconstructed from real incidents with public sources (first: `IC-001`, PRs #185–#187). They appear in Mission → “Lessons from real incidents” for the owner only. `/api/delta-lessons` `confirm_incident` / `reject_incident` write the owner's decision to the existing ledger (`delta_lesson_confirmed` with `origin: 'incident'`, or `delta_lesson_candidate_rejected`); `GET` derives each candidate's state. A candidate is never model context until confirmed. Confirmed incident rules carry `exceptions` and a `mechanism`; project review attaches a note from the target's saved-row counts that is only ever `possible` or `unknown` — counts never establish repeated failure and missing history is Unknown. Candidates are hand-authored today (`authorship`); the owner chooses the mission; one decision slot per generation, shared by confirm and reject (`lesson:incident:<id>:g<n>`). `route.test.ts` is a labelled simulation, not evidence; `npm run verify:incidents` checks candidates against live public sources. Add a candidate only from a real incident you have read, with its contradictions. See `docs/boomerangs/COVERAGE.md`.

## Deployment / environment sanity gate

Repeated Supabase/Vercel configuration rediscovery is a system failure. Before changing deployment code or secrets:

1. Identify the exact target: local, preview, or production.
2. Identify the exact repository, Vercel project, Supabase project, and expected environment-variable names.
3. Compare expected names with what the code actually reads. **Never invent, casually rename, rotate, or paste secrets into code/chat.**
4. Treat public client variables and server-only secrets as different trust boundaries.
5. Verify that the deployment is pointing at the intended Supabase project before diagnosing schema/RLS failures.
6. Distinguish **missing secret**, **wrong environment scope**, **wrong project target**, **stale deployment**, and **application bug** before changing anything.
7. After any environment change, run a fresh deployment and verify the live/preview behavior directly. "Configured" is not "Verified" and "Verified" is not automatically "Live".
8. Record any recurrent failure pattern as durable documentation or a test so the next agent does not rediscover it.

## Workspace coordination

Read this file first, then `STATE.md` for the latest project status, then `TODOS.md` for queued work. An empty queue does not block the current explicit request. Coordination docs are docs/coordination only — they describe state, they do not themselves authorize application, external-system, or production-data changes; the user's explicit request does that (see Authority model above).

### RULES

1. **Verify before claiming done, proportionally.** Run or otherwise check your work — the checks that actually establish the result (tests, lint, `tsc --noEmit`, a build, a manual check for UI work). Don't report success on an unverified change, and don't loop through redundant re-checks once the appropriate one has already passed.
2. **Keep `STATE.md` current.** Update its shipped / blocked / next lines after any session that changes them, per its own Update Protocol.
3. **Record only durable lessons.** Append to `STATE.md` Repo-local notes only when a repository-specific improvement is worth preserving.
4. **Smallest sufficient solution.** Make the changes needed to fully satisfy the outcome; do not let a preference for a tiny patch cause under-delivery or add unrelated scope.
5. **Do not wait for Codex; do not skip review (owner decision, 2026-12-24).** A merge no longer needs a Codex reply. Before asking to merge a code change, have a separate agent that did not write it review the final diff, fix every confirmed P0, P1 or P2, and say in the PR what was reviewed and whether Codex reviewed it. If Codex did leave a finding, fix it and resolve the thread first. If it leaves a P0, P1 or P2 after the merge, fix that in a follow-up PR. Merge with `node scripts/codex-review-gate.mjs <pr> --merge`, not `gh pr merge`: it requires a passing `verify` on the exact head commit and no open Codex finding, and merges only that commit. This does not authorize a merge; Eddie's go-ahead still does. The `codex-review` status reports only what Codex did, so a red or pending one is information, not a block, and must never be described as a passed review.
6. **Check the checkout before trusting it.** Run `git fetch` and `git rev-list --left-right --count origin/main...HEAD` before reading code or this file as current truth. A checkout that is behind also serves an old AGENTS.md: read `git show origin/main:AGENTS.md` instead. Never reset over uncommitted work; back it up to a branch first.
7. **Name every path a rule governs (BR-037).** Before calling a behavior rule done, list each surface that makes the same decision, then cover it or state why it is exempt. #232 stopped Mission and Home re-offering finished steps; Project Review kept doing it until it was listed.
8. **Count failures with successes.** A table that only receives successful runs cannot support a rate. State the denominator. Project Review outcomes are `delta_reviewed` plus `delta_review_failed`; failures before that event type existed are unknown, not zero.
9. **Separate the four claims about a lesson:** stored, delivered to the decision, changed the decision, improved the outcome. Writing a rule here proves only the first. A lesson applied because someone asked for it is instruction-following, not transfer.

## Commands

```bash
npm run dev      # Next.js dev server (http://localhost:3000)
npm run build    # Production build
npm run start    # Serve the production build locally
npm run lint     # ESLint
npm test         # Vitest suite
```

Run `npx tsc --noEmit` to check types in isolation.

The root app uses Next.js 16.3.0 and `next.config.mjs`. Do not create a competing root Next config.

## Architecture

### Entry point and tab system

`src/app/page.tsx` is a server component that simply renders `<CodexApp />`. All real logic lives in `src/components/CodexApp.tsx`, a `'use client'` component.

`CodexApp` owns a single piece of state: `activeTab: TabId`, defaulting to `home`, the Codex Glass screen (`src/components/tabs/HomeTab.tsx`, styles in `src/app/codex-glass.css`; Eddie's board, 2026-10-30). There is no tab bar: the top-left menu button opens one sheet listing every screen, and the shell conditionally mounts the matching tab component. Home's chips and pill call the existing owner-gated `/api/brief` modes and the existing voice input; nothing on it is timed or simulated. Tabs are independent except for explicit shared hooks/components such as the capture pipeline and Mission's next-move panel. Adding a screen requires: (1) adding a `TabId` in `src/types/index.ts`, (2) adding an entry to the `TABS` array in `CodexApp.tsx` (that is the menu), and (3) creating the component and wiring it in the conditional render block.

**Home decision on a complete read.** `HomeStrategicDecision` compares the standing commitment with the current Strategic Delta. A signed-in owner or explicitly granted tester can request Project Review; mount only checks a recent cache against its current server context. Corrections record the displayed move and human reason in the existing event ledger. A partial evidence or history read keeps the saved continuation available. A coordinated subject in a finish condition must not become a series of independent proof targets.

**Underlying Home continuity projection** (`src/components/HomeContinue.tsx`, `src/lib/homeContinue.ts`; 2026-11-16, [handoff](docs/ux/first-light-handoff-2026-11-16.md)). Before anything is typed, Home shows the Primary mission, its next step with a status in words, the saved blocker, one button into Mission and a `What Codex has from you` disclosure (saved context, not a causal account of a recommendation; Mission's `Why this?` holds the rationale). It is a projection over rows Home already reads; it adds no store, query, write or model call, and it shows for accounts without AI too. Its wording rules are load-bearing and tested: an accepted suggestion is never worded as saved; nothing is reported as done; a failed mission or action read is unknown, never “no next step”; a failed history read never hides a mission and saved step that did load, and without a saved step it says the accepted-suggestion check failed; confirmed lessons are counted across the account and described as context supplied, and a lesson row's mission is never shown as its source. When a reply exists the card steps aside and the existing saved-first line keeps precedence. The card's button opens Mission and, when a step is saved, scrolls to and focuses that step's card (`#saved-action-<id>`); landing at the top of Mission left the step a screen or more away on a phone. `useHomeAccess` reports `signedIn` so a confirmed email account that is refused AI (for example on a Preview deployment without the owner allowlist) is never told to sign in.

### State persistence via `useLocalStorage`

`src/hooks/useLocalStorage.ts` exports `useLocalStorage<T>(key, defaultValue)` → `[value, set, mounted]`.

The hook is SSR-safe: it initialises from `defaultValue` synchronously, then reads `localStorage` in a `useEffect` and resolves to the stored value. The third return value `mounted: boolean` flips to `true` after that effect runs — use it to suppress hydration-sensitive UI (e.g. hide a metric that differs server/client until `mounted`). The `set` function accepts either a value or an updater `(prev: T) => T`, matching the React `setState` signature.

Currently used by: `OverviewTab` (`codex_v27_metrics`), and `ConstraintValidatorTab`.

### Codex data shape (`src/data/codex.ts`)

`CODEX_SECTIONS: CodexSection[]` is the root export — 9 sections (`root`, `council`, `territory`, `artistic`, `neuro`, `automation`, `business`, `personalos`, `convergence`). Each section contains an `entries: CodexEntry[]` array where entries may nest arbitrarily deep via `children?: CodexEntry[]`.

`CodexEntry.content` is a Markdown string. `CodexTab` renders it with `ReactMarkdown` + `remark-gfm`. All helper functions (`flattenEntries`, `getAllEntries`, `findEntryById`, `findSectionByEntryId`, `getSectionEntries`) work recursively on this tree — always use them rather than `.flatMap` directly, since `.flatMap` does not recurse into `children`.

To add a new section: add a `SectionKey` union member in `src/types/index.ts`, build a `CodexSection` object in `codex.ts`, and append it to `CODEX_SECTIONS`. The sidebar and search in `CodexTab` are data-driven and will pick it up automatically.

### Biometrics data contract

`BiometricsTab` fetches `GET /notes/biometric-trends.json` (file must live in `public/notes/`) on mount via an auto-load `useEffect`. It accepts two JSON shapes:

```jsonc
// Shape A — bare array
[{ "date": "2025-01-01", "sleepHours": 7.5, "recoveryScore": 74, "focusScore": 68 }, ...]

// Shape B — object wrapper
{ "source": "whoop-bridge", "days": [ ...same objects... ] }
```

The component takes the last 30 valid records, validates each row with `isValidDay` (requires `date: string`, finite `sleepHours`, `recoveryScore`, `focusScore`), and refuses to render numeric values if the file is absent or yields zero valid rows. **There are no mock values, fixtures, or fallbacks anywhere in this component** — an unavailable file produces an explicit "data required" UI state.

Readiness is computed as: `recovery × 0.48 + focus × 0.32 + min(100, sleep × 12) × 0.20`, clamped 0–100. Execution mode thresholds: `recovery` (readiness < 42 or sleep < 6 h), `admin_light` (readiness 42–58), `creative_edit` (focus > recovery + 12), `deep_build` (otherwise). All thresholds and weights are named constants at the top of `BiometricsTab.tsx`.

A live bridge is expected to write this file externally (WHOOP API, Apple Health export, Muse, etc.). The dashboard has no opinion about how the file is produced — it only reads it.

### Strategic Delta (`src/lib/strategicDelta.ts`)

The predictive front door. `MissionTab` renders `<StrategicDelta />` above
everything else, so opening the app answers "what matters right now?" from real
state before the user types anything.

The engine is pure — no I/O, no clock, no randomness (`now` is a parameter) — and
runs five stages: `assembleDeltaContext` → `routeSituation` → `generateCandidates`
→ `inhibit` → `selectStrategicDelta`. These map to the historical CSF / LAR / REK
functions recovered from `EdwardEmoryPhotography/rork-legacy-codex-companion`;
their acronym expansions are *not* treated as canonical, only their behaviour.

**This is the same function `foundry-console/src/lib/derived-state.ts` performs
for the builder layer** (`whatMattersNow` / `nextAction` / `nextActionProvenance`,
honest nulls). It is deliberately re-implemented rather than imported — Legacy
Codex is the human front door and must not depend on Foundry. If you change one,
consider whether the other learned the same thing.

Three rules that are load-bearing, not stylistic:

- **A Delta is a prediction, never automatically an Action.** Accepting one
  records `delta_accepted` in `mission_events`; it must not write to the
  canonical `actions` table. Recommendation ≠ commitment.
- **Provenance is a discriminated union** (`DeltaProvenance`), and the status
 word encodes it: spectrum = unresolved cognition, teal = rule-based prediction,
 cyan = a step the user supplied, violet = model-generated, amber = insufficient
 context. The field itself keeps one violet/blue/cyan/magenta material — translucent
 depth, a cyan edge, magenta light, and flowing contours inside that one field.
 There is one field. The shell hosts it: on Mission it sits in the Strategic
 Delta stage, and on every other screen the same node docks at the top.
 Idle is a slow ambient drift (transform and opacity only). Typing, navigation,
 and mission changes lift that drift. Pending reads, prediction, model requests,
 saves, and corrections deform it further, then it settles back. The core does
 not pulse while context is insufficient, and nothing in the field invents
 progress. Amber is the status word rather than a shrunken field. Model-assisted
 work is the faster violet-weighted drift (`data-cognition="deriving"` and
 provenance `model`); a settled rule stays slower and cyan-weighted, never teal
 fill. The bounded
 `/api/delta-operation` path may produce `'model'` only after its output passes
 the same deterministic quality and inhibition gates; it must never render as teal.
 A step the user writes is `delta_step_supplied` (`{ step, targetId }`), not a
 `delta_corrected` reason. Provenance `'supplied'` means that step passed the same
 gates; its label is "You supplied this step — not verified", and it must not
 render as teal or as model violet.
- **Insufficient context is a first-class path, not a fallback.** With no mission
  state the Delta names the one missing input. It never guesses.

When a saved action differs from the current suggestion, the saved action leads and the alternative, project review and corrections fold behind `See other options` (2026-11-16). The fold is one boolean (`altCollapsed`) and one CSS rule on the siblings after the `data-also-consider` marker; it never hides anything the person has already engaged with or any persist error, its toggle stays mounted so keyboard focus is kept, and it changes no prediction, acceptance, save or replace behaviour.

Corrections ("Not right") persist as `delta_corrected` rows in `mission_events`
— that table's `type` column has no CHECK constraint, so new event types need no
migration — and feed back in as an inhibition input. The corrected move stops
being recommended; the prior prediction stays in history rather than being erased.
Because `mission_events.mission_id` is `not null`, an insufficient-context Delta
cannot be corrected (there is no mission to attach it to), and the UI disables
that control rather than failing at runtime.

**Project reconstruction:** `Review project` explicitly calls `/api/delta-review`
for an actionable saved project, including single-clause finish lines. The
server reads that authenticated account's mission, related missions, evidence
read model, canonical commitments and notes/corrections through RLS; no admin
key is used. Confirmed account-lesson and prior-correction origins take precedence over
shared terms when selecting up to four projects for deeper reads. Missing
origins can be fetched beyond the latest fifty-project window (up to twenty);
all queries stay account-scoped. Selection is an investigation candidate, not
a structural match. Up to eight additional summaries allow discovery without lexical
overlap, but their underlying records are explicitly unread. Relationship
signals remain hypotheses. When the server-only `CODEX_ENGINEERING_EVIDENCE_MISSION_ID`
names the loaded mission, one bounded digest of the GitHub evidence bridge
snapshot (`src/lib/engineeringEvidence.ts`) is added as evidence: PR state,
checks and SHAs only, never deployment or mission completion; its freshness is
a request-time warning kept out of the context key. It reads at most two public GitHub text files explicitly linked
in project notes. A bounded proposal → critique loop returns a source-attributed
candidate, proposed bigger picture, overlooked connection, self-check and
unknowns. The candidate still passes the engine's quality, priority, blocker,
capacity and correction gates. It is bound to the complete finish line.

An optional structural bridge validates exact supplied excerpts and server project
provenance; it remains a model hypothesis. With supplied confirmed lessons, the
first of the existing two calls provides a structured baseline withholding lesson
records. The final review stores before/after decisions and explicit
`human_intervention_required`; intervention counts are independent of prompt
clipping. Sequential critique/sampling confound causation, so all automatic
inheritance observations remain Unknown. No text difference counts as successful
transfer. See `docs/verification/structural-transfer-2026-10-16.md`.

`delta_reviewed` stores the proposal in the existing transitional mission UI
ledger; it is not canonical evidence, an action, or permanent learning. GET
restores a matching cached proposal without a model call. Notes, corrections,
commitments, source revisions, mission changes and one-hour expiry invalidate
the cache. POST checks context again after reasoning before saving. The current
owner allowlist is preserved; sharing the app does not enable a new visitor's
model access or transfer Eddie's anonymous identity.

**Confirmed learning:** `/api/delta-lessons` records an explicit, editable
human confirmation with a rule, application conditions, scope and frozen
review source references. `delta_lesson_confirmed` / `delta_lesson_retired`
are append-only records in the same transitional UI ledger, not canonical
doctrine, generic audit ownership or verified evidence. Retirements are read
by exact confirmation ID so old retired rules cannot reappear. Confirmation
history is paged in stable timestamp/ID order until at most 16 active scoped
rules are found; retired or unrelated rows do not consume that selection window.
Reads have an eight-second cancellation budget and fail explicitly on exhaustion
rather than returning a deceptively complete partial selection. Confirmation requires a current valid review and is
idempotent on retries. Confirmation or retirement changes the source hash,
invalidating reasoning that used the prior rule set. No model may confirm
its own lesson, rewrite the Goose Cookbook, or start an unbounded loop.

`/api/delta-review?capabilities=1` reports owner-gated configuration without
a provider call. Keep clause-generation POSTs on `/api/delta-operation`.
Review failures identify their context/provider/persistence stage without
logging private source text or credentials. Configuration and passing tests
do not establish a successful owner review or useful reasoning.

### Territory tab (`src/components/tabs/TerritoryTab.tsx`, `src/lib/territory.ts`)

A read-only map of the person's own saved missions. It is in the bottom bar next to Codex, replacing Controls (Eddie's request on 2026-10-27; Controls is now in More). It opens on the Graph, with Daily Brief and Triage over all missions at the top. Missions are grouped Active (primary, secondary, blocked, candidate) / Paused (paused, parked) / Completed / Abandoned by `GROUP_OF_STATE`, and every card still shows its real saved state. A card shows the saved finish line, blocker, unfinished action and last activity: the latest of the mission row, its action and its events in the newest-500 `mission_events` read window. Active State uses existing data only. The primary mission is shown with its reported capacity, parsed from Mission's own `capacity_mismatch_reported` detail, and its unfinished action as next safe action. On a reported mismatch it points to Mission's existing Secondary rule instead of adding a separate recovery protocol. Empty fields read `Unknown: nothing saved yet`, and failed reads say they failed. Tapping a card opens the same `MissionBriefPanel` used by Brief, with Triage and Ask scoped to that one mission.

The **Graph** view (List | Graph toggle; `src/lib/territoryGraph.ts`, `src/components/TerritoryGraph.tsx`) draws only stored relationships, and each edge carries the table it came from:
- unfinished action (`actions.mission_id`)
- blocker (`missions.blocker`)
- confirmed lesson (`mission_events · delta_lesson_confirmed`, minus retired ones). Lessons, retirements and corrections are read by type, separately from the newest-500 activity window, and paged up to 5,000; the view says so if that cap is hit
- correction (`mission_events · delta_corrected`)
- evidence with its saved status (`evidence_snapshots.mission_id`)

It shows up to three of each kind per mission.

**Territory-aware Brief context** (`src/lib/territoryContext.ts`, `src/lib/territoryContextServer.ts`; 2026-11-27). Territory's Brief calls send `territoryContext: 'all'` (Daily Brief, Triage, Ask about this territory) or `'mission'` (every mode in the mission panel; Brief tab sends neither). The flag only chooses scope; `/api/brief` reads `territory_nodes`, `territory_links`, `territory_state` and `territory_events` itself through the caller's JWT/RLS client, after `loadLearnedContext` has verified mission ownership, and never trusts Territory data from the body. Every text field is clamped to `MAX_FIELD_LENGTH`; caps are 40 entities, 80 connections, 24 one-hop connections and 20 log entries, and a hit cap is said. A failed section is worded "could not be read — unknown, not empty", an empty one "nothing saved", and a link whose endpoint row is gone is named missing, never guessed. `'mission'` scope is the only scope Architect Scan and Break Wall accept: that mission's one-hop links (a linked mission by id, title and state only) plus saved energy; no log, other links, active project or next-action text. Saved energy shapes the answer in tested directive text (`territoryEnergyRule`): crashed → one physical move under 15 minutes plus permission to stop (overriding Break Wall's 30 minutes and Architect Scan's leverage line), low → small moves only, steady/flow → normal, unset → no mention of energy, unreadable → unknown. Answers must cite the saved item each point comes from and say "via connection" when a conclusion rests on a link. Tests use hand-built rows; answer quality on real saved Territory is unverified until the owner runs it. Missions are never linked to each other, because no stored, human-confirmed mission link exists. Adding a "link these two missions" control would mean a new `mission_events` type. That needs no migration, but it would be a new write to saved data, so it waits for Eddie's decision. Layout is deterministic: missions are ordered by group, title, then id, with children on a flattened ring. Each row is sized from what it draws, so missions with no links stay compact. It uses one column on a phone and up to three on wide screens, and the SVG scales to the screen width instead of using a scrolling canvas. Mission cards show their saved state and finish line. Each record kind has its own colour, and colour never signals progress. Node dragging is view-only and never saved. Touch pans natively, the mouse pans by dragging, and a "Read the graph as a list" fallback lists every edge with its provenance. No dependency was added.

**Find boomerangs** (`/api/territory-boomerangs`, `src/lib/boomerangSuggestions.ts`; Eddie's request, 2026-12-24) asks the model for at most five candidate structural connections between saved missions and entities. It runs only on a tap, at the Economy tier.
- The owner-gated route never reads the request body. It reads missions, entities and links through the caller's RLS client, up to 40 missions and 40 entities, and makes no model call if any of those reads fails or fewer than two items are saved.
- `parseSuggestions` drops a candidate unless both ends are different saved items, each side quotes text really in that item's saved fields, and the pair is not already connected. It also drops prose with a number, or a name capitalised inside a sentence, that is missing from those two items; spelled-out numbers and names that open a sentence are not caught. A quote proves the words are saved, not that the connection is true.
- Five fixed casebook cases (`BOOMERANG_EXAMPLE_IDS`) are sent as examples of form only. This is the one approved exception to keeping unconfirmed cases out of model context; do not widen it.
- Suggestions are labelled "Suggested, not saved", are never drawn on the graph, turn "Out of date" and lose Save when either item is edited or removed in that tab, and never use ember, which is reserved for a proven boomerang. Save connection reuses `createLink`. The row is stored with provenance `person`, like a typed one, because marking it as suggested would need a schema change.

### Styling system

The design uses CSS custom properties. `src/app/globals.css` declares the colour, surface, and radius tokens; `src/app/screen-material.css`, loaded last, remaps them on `<body>` from the current `--g-*` palette and is what every screen, menu, drawer, and dialog renders. Change a shared colour there, never per tab. These are mirrored into the Tailwind theme in `tailwind.config.ts` under shortened aliases (`bg`, `surface`, `tx`, `teal`, `amber`, `error`, `success`, `line`, `codex`/`codex-sm`/`codex-lg` border-radius). Inline `style` props use `var(--*)` directly for values that would be verbose as utility classes. The app defaults to dark Aurora. Production users can choose Aurora/Ocean/Forest/Sunset, dark/light, ambient glow and full/gentle/reduced motion in the existing menu's Appearance section (`ThemeReview.tsx`). Validated preferences (`src/lib/appearance.ts`) persist under `codex_appearance_v1` and boot before paint. WebGL palette uniforms and ambient CSS use the same palette definition; system reduced motion always wins. Ember remains dormant and is not an appearance event. The November 1 explicit production-customization request supersedes the older preview-only preference. Living Aurora (`data-palette="living"`) is the default palette when no preference is saved; saved choices are never overwritten. Its amber/ember belong to the decorative background field only: the orb stays cool because a warm tint is the runtime "thinking" signal and Ember is reserved. Fresh owner Home (owner decision 2026-11-30) leads with the conversation, and the Strategic Delta card stays mounted behind its row (summarised from real state, including degraded reads) until opened.

### Types (`src/types/index.ts`)

This is the single type source for the whole project. Key exports: `TabId` (union of every tab ID, including `territory`), `BiometricDay / BiometricSummary / BiometricMode`, `CodexEntry / CodexSection / SectionKey`, `ValidationMetric / MetricValue`. When adding a feature that spans multiple files, define its shape here first.

### Supabase integration

`src/lib/supabase/client.ts` creates a browser Supabase client (`@supabase/ssr`'s `createBrowserClient`) against its own project — `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY`, falling back to project `pkydkbuodikttfeawqsw` if unset (see `.env.local.example`). This is a **separate Supabase project from `codex-system-architecture`'s canonical `supabase-indigo-paddle`** — do not assume shared tables or credentials between the two repos.

`CodexTab` and `ControlsTab` use it for account-scoped reads/writes to `nd_codex_bookmarks`, `nd_prefs`, and `nd_captures`. Controls connects through `connectMissionSession`; failed session reads must never create replacement anonymous identities. If the client fails to construct (e.g. due to initialization or environment issues), it falls back to a no-op stub. Note that placeholder keys do not prevent construction — `createBrowserClient` succeeds even with the placeholder fallback values — so runtime calls against a misconfigured project fail gracefully via component-level error handling instead.

Controls (More → Controls) starts with `AccountCard`. Anonymous accounts attach email in place via `updateUser({ email })` → `verifyOtp({ email, token, type: 'email_change' })`; success requires the same user ID, `is_anonymous === false`, and confirmed email. Elsewhere, sign-in uses `signInWithOtp({ email, options: { shouldCreateUser: false } })` → `verifyOtp({ email, token, type: 'email' })`. Use typed six-digit codes, never magic links. `emailAccount.ts` checks the current session and saved missions before sending and verifying sign-in: saved anonymous missions require explicit acknowledgement, failed reads block replacement, and no rows are moved between accounts. Sign out is visible only for confirmed email accounts and signs out this browser only. Do not change `DELTA_OPERATION_ALLOWED_USER_ID` to solve browser identity. See `docs/EMAIL-SIGN-IN.md` for dashboard prerequisites (email provider, manual linking, code templates including Magic Link / OTP, sender restrictions) and Eddie's real-account test. Quick-capture caches are scoped by user ID (`nd_inbox_v2:<id>`); the old browser cache is preserved under its source identity before auth transitions, or quarantined when no source is known. Never restore or force-sync another account's cached captures into an empty destination. Dashboard changes and real-account conversion were not performed by this implementation.

### Deployment

The layout sets `robots: noindex, nofollow` — this is a private operational dashboard. Most routes are prerendered as static content (`○` in build output), but the app is **not** a pure static export: `next.config.mjs` no longer sets `output: 'export'`, because `/api/analyze` (see below) is a real server-side Route Handler that must run as a Vercel Function. Deploying to a static host (Netlify, GitHub Pages, etc.) would silently drop that route — Vercel (or another Next.js-aware host that provisions serverless functions) is required. This is in addition to the client-side Supabase dependency noted above.

### Claude integration (`/api/analyze`, `/api/brief`)

Model selection defaults, scoped overrides, token ceilings, and provider migration are documented in `docs/MODEL-ROUTING-2026-10-31.md`. Old `GEMINI_MODEL` / `OPENAI_MODEL` settings no longer determine the provider chain; no API keys or owner checks are moved client-side.

Both routes are Next.js Route Handlers. File analysis uses Claude directly; Brief/Territory uses the existing server-side provider chain (Claude → Gemini when configured → OpenAI). Provider keys stay server-side. Both share one rule: `ANTHROPIC_API_KEY` is read server-side only (`process.env.ANTHROPIC_API_KEY`, no `NEXT_PUBLIC_` prefix) and is never sent to the browser — this is deliberate: unlike some other providers, Anthropic's API refuses direct browser calls by default because a client-exposed key lets anyone burn arbitrary spend on the account, and browser-side keys would bypass the owner gate. Each `POST` is owner-only through `deltaOwner()` (`src/lib/supabase/deltaAuth.ts`, the same gate as the Strategic Delta routes): 500 for genuine server auth misconfiguration, 401 for a missing/invalid credential, and 403 for any account other than `DELTA_OPERATION_ALLOWED_USER_ID` — including the anonymous guest session every visitor gets — all before any model call. The Brief and Constraint Validator tabs treat that 403 as a quiet visitor boundary, not an error. Typed text fields are clamped server-side to 400 characters. Both also share the same `GET` → `{ configured: boolean }` probe so the client never attempts a call the server can't serve.

- `src/app/api/analyze/route.ts` — file-based artifact analysis. `POST` accepts `multipart/form-data` (`instruction` + one or more `files`), converts each file to an Anthropic content block (PDF → `document`, images → `image`, text/md/csv/json → inline `text`), and calls `client.messages.create` with the `MODEL` constant (currently `claude-opus-5-5`) and `ARTIFACT_ANALYSIS_SYSTEM_PROMPT`. Unsupported file types (e.g. `.docx`, video) are rejected with a 400 — Claude's Messages API doesn't accept them the way Gemini's `inlineData` did, so `ConstraintValidatorTab`'s accepted-file list was narrowed accordingly. `ConstraintValidatorTab.tsx` and Mission's **Attach project files** card (`src/components/MissionFiles.tsx`) are its consumers. The Mission card sends the person's own files plus `missionId` and an instruction from `missionFileInstruction()` (`src/lib/missionFiles.ts`), which is kept under the 400-character clamp so its reading rules are never cut off. Files are read once and not stored. The answer is display-only, labelled unverified, and does not change the deterministic recommendation.
- `src/app/api/brief/route.ts` — the Brief tab's Daily Brief / Triage / Ask-a-question / Architect Scan / Break Wall features. `POST` accepts JSON (`{ mode: 'daily_brief' | 'triage' | 'question' | 'architect' | 'unblock', question?, missions, missionIds?, target? }`), re-narrows `missions` server-side to `BriefMissionContext` (`src/lib/dailyBrief.ts`) regardless of what the client sent, builds the directive with the pure, tested `buildBriefDirective()`, and calls `runProviderChainText` with the mode-specific doctrine prompt. The bounded 95-second tier-aware provider chain (Sonnet 5.5 / Gemini 4 Hydrogen / GPT-6.2 Sol for briefs and triage; Opus 5.5 / Gemini 4 Neon / GPT-6.2 Astra for questions and single-mission analysis; defaults live in `MODELS` in `src/lib/modelProviderChain.ts`) returns provider/model and sanitized fallback reasons, displayed by `BriefOutput`; it also rejects empty or incomplete text before trying the next configured provider. This route also reads active human-confirmed lessons using the caller’s JWT/RLS and explicit roster IDs, and, only when Territory sends `territoryContext`, the saved Territory workspace (see the Territory tab section); it writes no database rows itself — `BriefTab.tsx` and `TerritoryTab.tsx` share `useBriefRunner` and `useMissionTerritory`, which read the signed-in user's real `missions` rows (same Supabase read Mission uses) and send them as context. Grounding and the "say so plainly instead of inventing a problem" rule live in `dailyBrief.ts` and its system prompt, not in the UI. Nothing this route returns is written anywhere — no `mission_events` row, no Strategic Delta provenance; it is display-only, deliberately separate from the Delta engine's accept/correct/inhibit lifecycle.
  - `architect` and `unblock` look at exactly one mission: the request must carry one mission, its id, and a `target` validated by `parseBriefTarget()` (400 before any model call otherwise), so the model never sees the rest of the roster and learned context is scoped to that one id. Architect Scan (`ARCHITECT_SCAN_SYSTEM_PROMPT`) returns six labeled lines — intended end-state, current reality, what's blocking, next safe action, real leverage, unknown — and the directive itself writes `Unknown: nothing saved yet` for every empty saved field, so that decision is tested code, not model judgement. Break Wall (`BREAK_WALL_SYSTEM_PROMPT`) targets the mission's saved `blocker` text or its one unfinished `actions` row (never a `DONE` one) and returns one 30-minute physical step, or `NONE`, which `presentBriefText()` shows as plain Unknown copy. `BriefTab` and `TerritoryTab` share the single-mission controls in `src/components/MissionBriefPanel.tsx`, the request hook `src/hooks/useBriefRunner.ts` (drops replies that arrive after the mission or wall changes) and the read hook `src/hooks/useMissionTerritory.ts`. They read unfinished actions under RLS like `SavedActions`; if that read fails it says so instead of implying none exist, and Architect Scan stays off until that read succeeds (an unread action list is not an empty one).

### Test Coverage

The `vitest` test runner is configured (`npm test`, config in `vitest.config.ts`, `environment: 'jsdom'`). Current and candidate coverage:

| Module | Testable surface | Status |
|--------|-----------------|--------|
| `src/lib/biometrics.ts` | `isValidDay()`, `parseTrendPayload()`, `summarize()`, `clamp()`, `avg()` | Covered — see `src/lib/biometrics.test.ts` |
| `src/lib/codexSearch.ts` | `rankEntries()` | Exported, pure, no test file yet — good next candidate (search-ranking spike for feature #2) |
| `src/lib/strategicDelta.ts` | `assembleDeltaContext()`, `routeSituation()`, `generateCandidates()`, `inhibit()`, `selectStrategicDelta()`, `predictStrategicDelta()`, `summarizeEvidence()` | Covered — see `src/lib/strategicDelta.test.ts` (engine) and `src/components/StrategicDelta.test.tsx` (UI states) |

Only list functions here that are actually `export`ed from their module — an AI assistant generating tests against an unexported symbol will fail on the import before it ever reaches the assertion.

Server-side, `/api/analyze` verifies the caller's JWT with `@supabase/server/core`'s `verifyAuth(req, { auth: 'user' })` — cryptographic verification against the project's JWKS instead of a round-trip to the Auth API. None of the three server-only Supabase env vars are actually mandatory for this route (`src/app/api/analyze/route.ts`): it resolves the project URL from `SUPABASE_URL`, falling back to the already-public `NEXT_PUBLIC_SUPABASE_URL` when that's unset; its learned-context client uses `NEXT_PUBLIC_SUPABASE_ANON_KEY` or `SUPABASE_PUBLISHABLE_KEY` as the public project key with the caller’s JWT; verification itself uses `auth: 'user'`; and when neither `SUPABASE_JWKS` nor `SUPABASE_JWKS_URL` is set, the route derives the HTTPS JWKS endpoint itself from whichever URL it resolved (`<url>/auth/v1/.well-known/jwks.json`, rejecting anything that isn't a bare `https:` URL). In practice `/api/analyze` can authenticate against the same `pkydkbuodikttfeawqsw` project as the browser client above with zero server-only Supabase env vars configured. `SUPABASE_URL`, `SUPABASE_JWKS`, and `SUPABASE_JWKS_URL` (all non-secret; see `.env.local.example`) remain available as explicit overrides for pointing the route somewhere the public URL doesn't cover. No route currently needs `createAdminClient`/`auth: 'secret'`, so `SUPABASE_SECRET_KEY` is intentionally unset — add it only when a route needs to bypass RLS.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->


## Mandatory Reality Filter: pre-ship completion gate

This gate is mandatory whenever an agent is about to report that a Legacy Codex change is **done, fixed, merged, deployed, shipped, runtime verified, or live**. It applies to Codex, Claude Code, Cursor, Grok Build, and every other coding agent governed by this file.

**Goal: nothing is "done" until Eddie can tap the evidence on his iPhone and see it.**

1. List every completion claim the agent is making: fixed, merged, deployed, added, runtime verified, live.
2. Give one tappable proof per applicable claim:
   - **Merged:** GitHub PR URL showing **Merged**. An open PR is `[PARTIAL]`.
   - **Deployed:** Vercel deployment URL showing **Ready** for the intended target.
   - **Live:** the production URL plus the exact visible behavior Eddie should look for.
   - **Fixed:** state what happened before, what should happen now, and the runtime evidence that establishes the change.
3. Tag every unsupported stage honestly:
   - `[UNVERIFIED]` — claimed but no proof exists yet.
   - `[INFERENCE]` — expected from code/configuration but not directly verified.
   - `[PARTIAL]` — part of the claim is proven; name which part.
   - `[MISSING]` — required behavior/data/evidence does not exist.
   - `[NEEDS CONFIRMATION]` — only Eddie can perform the remaining check.
4. **No mock data.** Placeholder, simulated, fixture, or synthetic content does not prove a real-data path. If real data is required and absent, use `[MISSING]`.
5. **Smallest safe patch.** Disclose files/features touched beyond the requested scope.
6. End with exactly one release verdict: **SHIP**, **HOLD**, or **SHIP WITH FLAGS**.

### Reality Filter output contract

Keep the final verification phone-sized:
- Verdict on the first line.
- One line per completion claim with its proof URL or evidence tag.
- A short **Look at this** instruction telling Eddie exactly what to open and what to observe.
- Aim for about 15 lines maximum; no table unless Eddie explicitly asks for one.

### Non-negotiable proof rules

- "Should work" is `[INFERENCE]`, never proof.
- A passing test/build proves only what that test/build establishes.
- **Merged does not mean Deployed. Deployed does not mean Runtime Verified. Runtime Verified does not automatically mean Live on the canonical production surface.**
- Never upgrade an evidence tag without new proof.
- If a requested finish line includes deployment/runtime verification, do not stop at a commit, PR, merge, or green CI run.
- If everything has direct proof, say so concisely and stop.

