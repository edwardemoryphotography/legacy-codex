# Lesson delivery in Economy reviews — audit and fix (2026-11-29)

Author: Claude Code, cognitive implementation pass. Base: `origin/main` 9e2f862 (branch `fix/economy-lesson-delivery`). The parallel conceptual investigation's findings were not present in this workspace; this pass ran independently and has not been reconciled with them.

## A. Verdict

Legacy Codex persists experience and human-confirmed lessons, and it already contains a careful transfer-measurement apparatus (`measureTransfer`: lesson-withheld baseline vs. with-lesson decision, intervention accounting, Inheritance always `Unknown`). On production, though, the loop has never closed even once. The one confirmed lesson in the account has been loaded from the ledger and then dropped before every model call on the default (Economy) review tier. Its size makes it ineligible, so this is deterministic, not chance.

## B. Cognitive execution map (production code = origin/main)

| Transition | Where | Status | Evidence class |
|---|---|---|---|
| Experience → ledger (`mission_events`) | MissionTab, routes | Works | PRODUCTION VERIFIED (rows exist) |
| Casebook/review → confirmed lesson | `/api/delta-lessons` `confirm_casebook` | Works: 1 row, 2026-11-16, BR-008, account scope | PRODUCTION VERIFIED |
| Ledger → loaded lessons | `loadConfirmedLessons` | Works (server counted it, then dropped it) | PRODUCTION VERIFIED |
| Loaded lesson → Economy model packet | `compactEvidenceSources` (`reviewPacket.ts`) | **Broken.** Per-lesson cap 900 chars; real record 1,554 chars (measured from the stored row); dropped whole | PRODUCTION VERIFIED FAILURE |
| Loaded lesson → Deep model packet | `projectReviewServer` 4,000 headroom | Would deliver; no Deep review has ever run | REPOSITORY EVIDENCE only |
| Lesson → cited decision → `structuralBridge` | `parseProjectReview`, `measureTransfer` | Never exercised | UNTESTED |
| Baseline (lessons withheld) | delta-review Deep path only | Economy never builds one → `comparison_unavailable` | REPOSITORY EVIDENCE |
| Casebook lesson counted as applied | `measureTransfer` requires known `originMissionId` ≠ target | BR-008 has unknown origin → can never count as `applied` | REPOSITORY EVIDENCE (deliberate guard) |
| Intelligence selection | `taskRouting.ts` lane→tool table + lexical token weights; `modelProviderChain` fixed provider order per tier | Not connected to lessons or outcomes; 0 `task_route_corrected` rows in production | PRODUCTION VERIFIED (counts) |

Production records (read-only SQL, project pkydkbuodikttfeawqsw): Primary mission c7539a25-01f3-4984-84d4-b0feda9192db exists, state `primary`, finish line as stated. Two `delta_reviewed` rows (2026-11-24 23:50, 2026-11-25 02:51), both `tier: routine`, both carrying the server-written warning `1 confirmed lesson(s) were omitted rather than truncated so their conditions stayed intact.` and `transferObservation.outcome = no_confirmed_lesson`.

## C. Boomerangs

1. **A fail-closed guard with a 100% trigger rate is a disabled feature.** Shared structure with the 2026-09-01 "supabase-js never throws" lesson and the 2026-09-22 "failed read must not render the confirmed-empty workspace" lesson: a correct local safety rule (never truncate a rule away from its conditions) produced an outcome indistinguishable from "no learning exists". Applies when a bound governs real user content. Does not apply where dropping is the intended product outcome. Consequence: bounds that can suppress content get tested against the largest real input they govern (here, every reviewable casebook/incident record).
2. **Documentation is not capability, in miniature.** The packet docstring and test name said "keeps every source kind" while the test asserted lessons were absent. Green CI certified the break.
3. **Recursive loop (Section 9) — partially confirmed, not consolidated.** Strategic Delta, Project Review and `measureTransfer` share one structure: propose → admit through deterministic gates → persist → compare against a counterfactual. Intelligence selection (lane table, provider order) is the one stage outside that structure: no recorded outcome, no counterfactual, no lesson input. That is the next structural gap, after delivery.

## D. First transference experiment

- Source experience (selection): PR #213 (2026-11-24). Deep's Gemini default changed from an id never exercised through the review contract to the one the #207 probe measured completing it (36.9s). The rationale was recorded at the time, in the commit body. Candidate principle (narrow): *choose an intelligence that has been measured completing this exact contract within the execution budget; a carried-forward identifier is not a capability.* It survives model replacement. Falsified if measured models fail at similar rates to unmeasured ones. Caveat: `BR-036` is cited in `modelProviderChain.ts` but it was not found in this repository's casebook, so the provenance link is dangling here.
- That principle lives only in git, not in the Legacy Codex ledger. Before it can be inherited, it has to pass the existing confirmation flow (an owner-confirmed lesson). Not done; it is Eddie's decision.
- Target candidate: the next real model default chosen for another surface (`/api/brief`, `/api/analyze` each own a `MODEL` constant), evaluated without restating the lesson.
- Existing lesson path (BR-008): after this fix, an Economy review receives it. Gate 4 is still blocked by design: Economy builds no baseline, and BR-008's origin is unknown, so it cannot count as cross-project application.

## E. Implementation

- `src/lib/reviewPacket.ts`: new `ECONOMY_LESSON_CHARS = 3_000` replaces the 900 per-lesson cap. Before: any lesson record over 900 chars was dropped, including the single confirmed lesson in production. After: a whole record up to 3,000 chars is delivered; larger records are still dropped whole and reported. Count (2) and total budget (12,000) are unchanged. 3,000 covers all 34 real reviewable records (largest: BR-028 at 2,469; the production lesson BR-008 is 1,554 as the model sees it) and stays under the server's own 4,000 lesson allowance. Cognitive operation advanced: retrieval → delivery (Gate 2).
- `src/lib/reviewPacket.test.ts`: the self-contradicting test is split. One test checks that an oversized lesson (cap + 1) is still dropped whole. A new test takes every real reviewable casebook and incident candidate, in the shape `/api/delta-lessons` stores it, and checks it survives compaction whole behind a full target packet (mission, open action, 3 corrections). Run against the old 900 cap, this test goes red (first failing real record: BR-001, 1,465 chars); restored to 3,000 it passes.
- Not changed: `measureTransfer` guards, provider ordering, task routing, the Prism Orb, the Converse work-in-progress in the main checkout.
- Limitation: two maximum-size lessons behind a full packet can still crowd out one of them or later evidence. That case is reported, not silent.

## F. Verification (executed)

- `npx vitest run src/lib/reviewPacket.test.ts src/lib/projectReviewServer.test.ts src/lib/projectReviewChoice.test.ts`: 17 passed.
- `npx vitest run` (full): 82 files passed, 2 skipped; 797 tests passed, 3 skipped.
- `npx tsc --noEmit`: exit 0. `npx eslint` on changed files: exit 0.
- The first run at a 2,400 cap failed on real record BR-028 (2,469). The cap was set from that measurement.

## G. Evidence matrix

| Claim | Class |
|---|---|
| Lesson persisted; reviews persisted; lesson dropped in both | PRODUCTION VERIFIED |
| Cap causes the drop for all real records | REPOSITORY EVIDENCE + AUTOMATED VERIFICATION |
| Fix delivers real records whole | AUTOMATED VERIFICATION (local) |
| A production review actually receives the lesson | UNTESTED (needs deploy + review) |
| Structural recognition / transference / improvement / compounding | UNTESTED / BLOCKED |

Proof gates: 1 Persistence **passed** · 2 Retrieval **failed in production**, fixed locally, untested live · 3 Structural recognition **untested** · 4 Transference **blocked** · 5 Improvement **untested** · 6 Compounding **untested**.

## H. Strategic Delta implications

Grounding and correction handling are unchanged. Explainability improves only once a delivered lesson is cited (`lesson:<id>` in `sourceIds`), which the existing validators already admit and persist. No new recommendation engine. Model selection does not touch mission choice.

## I. Proof tracker handoff

Read-only Notion search (2026-11-29): no page titled "Adaptive Intelligence Proof Tracker" and no findings page from the parallel conceptual investigation were found. Found and not modified: "DRAFT — Adaptive Intelligence Selection Ops" (edited 2026-11-29) and "Legacy Codex — Evolution Consistency Gate". No competing tracker was created. Handoff row for whichever page owns proof status: "2026-11-29 — Gate 2 production failure: default Economy reviews dropped the only confirmed lesson (BR-008) on 2026-11-24 and 2026-11-25 (server warning recorded). Fix ready locally (`ECONOMY_LESSON_CHARS` 900→3,000). Gate 4 remains blocked: no Economy baseline; casebook origin unknown."

## J. Disposition

**READY FOR REVIEW.** The local fix is verified. Push, PR, deploy and a live review need Eddie's approval.

## K. Single next action

After approval to open a PR, merge and deploy: Eddie runs one Economy "Review project" on c7539a25 in his own session (one billable model call). Acceptance: the new `delta_reviewed` row's `detail->'sources'` contains `lesson:9302c3a2-8b89-4d69-8cb1-6da053d9fe48`, the omission warning is absent, and the response is not a cache restore (`cached` false; the cache already rejects rows older than one hour). Whether the decision cites the lesson is recorded either way and is not presumed. Performer: Eddie (owner session required, because model access is owner-gated); Claude Code then reads the row.

## L. For Edward

Nothing new has been demonstrated live. The system remembered the lesson you confirmed on Nov 16. Then, on every default review, a size limit set before any real lesson existed quietly threw it away before the model saw it. So the two reviews you ran afterwards could not have used it, and the app recorded that fact itself. The change makes the default review carry the whole lesson (rule, when it applies, its exceptions, and where it came from), so a review can now cite it. That is the necessary first step, not proof of learning.

The bridge that matters most is a fair comparison. Economy reviews never run the "same review without the lesson" comparison, so even a review that cites the lesson cannot show the lesson changed the decision. Separately, intelligence selection (which tool or model does the work) keeps no record of how a choice turned out, so it has nothing to learn from yet. The lesson behind PR #213 ("trust a model that was measured doing this exact job") currently lives only in git, not in Legacy Codex.

## M. Re-verification before the draft PR (2026-11-29, read-only)

- Production deployment: Vercel project `frontend`, READY production deployment built from `1acfaf2`, which is the tip of `origin/main`. This branch is rebased onto it. The Nov 24/25 reviews ran on earlier `main` deployments that already had the 900 cap (introduced in #206, 2026-11-24).
- BR-008 stored row: 1,601 chars. The model-visible lesson text (built the way `loadProjectContext` builds it, ledger mission removed, `originMissionId: null`) is **1,554 chars**. This was measured from the real row. At 3,000 it is delivered whole, with `exceptions` and both `sourceRefs`. At 900 it is dropped, which reproduces production.
- Exclusion cause: `compactEvidenceSources` drops a lesson whose text exceeds `min(per-lesson cap, remaining)`. Both production packets used only **3,300 of 12,000** chars (mission 552, two commitments 2,400, two notes 348). So the drop was the per-item cap, not budget pressure.
- Largest real candidate: BR-028, 2,469 chars (34 records measured).
- 3,000 versus the server's 4,000: the server (`loadProjectContext`) already bounds lessons atomically within a 4,000 lesson headroom. Economy's cap sits below that, so any lesson that survives the server can also survive Economy if it is ≤ 3,000.
- Ordering and aggregate budget: the target mission sorts first, then the open action, then corrections (priority 1), then lessons (priority 2), ahead of notes, evidence and other projects. In compaction, the material that can precede the first lesson is at most 2,600 + 1,200 + 3 × 1,400 = 8,000, leaving at least 4,000. **The first lesson ≤ 3,000 therefore always fits, whatever the evidence ordering.** A second large lesson can be dropped (it gets at least 1,000 of remaining room). That drop is counted and reported as `N confirmed lesson(s) were omitted…`.
- Context pressure elsewhere: the total budget is unchanged. Lessons can now take up to about 4,000 of the 12,000 (previously at most 1,800). In the worst case that leaves less room for notes, evidence, repository files and other-project summaries, which sort after lessons. On the real Primary packet the result is about 4,854 of 12,000, with nothing displaced.
- Oversized future lesson: still dropped whole, never truncated, and counted in the Economy warning. At the server stage, an oversized lesson is dropped under the generic `N sources were omitted by the total context limit` warning, which does not say that the omitted source was a lesson (see O2).
- Privacy check on committed files: they contain mission and lesson UUIDs, public casebook text, character counts and dates. They contain no prompts, note text, tokens, keys or user identifiers.

## N. Transference safeguards: why they exist, and the evidence ladder

- Origin requirement (#194, 2026-11-16). Casebook, incident and Relay confirmations are recorded under whichever mission the owner picks as a ledger anchor. Before #194, that anchor was read as the place the rule was learned, so applying the lesson anywhere else looked cross-project. The guard prevents **ledger anchor read as origin**, a false positive. A consequence: casebook lessons have `originMissionId: null`, so under the current `measureTransfer` **no casebook lesson can ever count as applied, on any mission**. This is not merely a same-mission limit.
- Comparison requirement (#116). A citation or a changed answer without a lesson-withheld baseline cannot separate the lesson's effect from new evidence or a different procedure. The open BR-039 draft (#220) records a further contamination: in Deep, the baseline is the draft pass and the with-lesson answer comes from the critique pass, so the procedure differs as well as the lesson.
- Ladder for BR-008 today:
  - unavailable: no;
  - retrieved: yes (production);
  - delivered to the model: no in production, yes after this fix (locally verified);
  - cited, applied, application attributable, improved outcome verified: untested.
  A `lesson:` id in `sourceIds` is citation, not application.

## O. Reconciliation with the parallel investigation's reported findings

- "Home reviews only the Primary Mission; no second eligible active mission": consistent with the data. The account has 6 missions, and only c7539a25 is `primary`; the rest are parked, paused, completed or abandoned. Not re-verified in Home's code here.
- PR #219 as a different target task: it is a distinct task (persistence and normalization bugs), but no `actions` row or mission record ties it to c7539a25. Today its only link to the Primary is the Primary's broad finish line.
- Does independence require a different project? The cognitive objective is **independent recognition of a structure in a task the lesson was not derived from, without restating the lesson**. A mission id is a proxy for that, and with one broad active mission, a mission-separation test makes Gate 4 unreachable by construction. Nothing is changed here. The smallest future intervention that keeps evidence integrity: a separately labelled outcome (for example `within_mission_application_observed`, never counted as cross-project). It would require all of the following:
  - a lesson-withheld baseline produced by the **same procedure** on the **same packet**;
  - a target task whose evidence postdates the lesson's confirmation;
  - zero intervention events since confirmation;
  - a structural bridge that names the casebook source as the prior.
  This needs Eddie's decision and costs at least two model calls per measurement.
- No Proof Tracker in Notion is expected, because it lives in the ChatGPT Space. No duplicate was created.

### O2. Boomerang sweep: the same class of silent exclusion elsewhere (read-only)

| Path | Finding | Evidence |
|---|---|---|
| Economy compaction, non-lesson kinds | Count caps (2 commitments, 2 notes, 3 corrections, 3 evidence) drop items with **no per-kind count**, even with budget to spare. Production dropped 1 of 3 note/event rows and 1 of 3 actions while 8,700 chars were unused. | PRODUCTION VERIFIED (row source counts vs. table counts) |
| Server lesson bounding | An oversized lesson is filtered under a generic "N sources were omitted" warning that does not name lessons. | REPOSITORY EVIDENCE |
| Cache restore | `cachedProjectReview` recomputes `measureTransfer` against the full `context.sources`, not the stored packet. A restored Economy review that never received a lesson would report it as supplied (`comparison_unavailable` instead of `no_confirmed_lesson`). Display-only; persisted rows are unaffected. | REPOSITORY EVIDENCE |
| Brief / Analyze learned context | Correct form of the invariant: atomic lessons, a 12,000 aggregate budget, and an explicit "N applicable rules omitted" line. BR-008 fits. | REPOSITORY EVIDENCE |
| Home voice history (#219, independent) | One answer over 8,000 chars wiped the whole saved conversation: a bound that silently destroys more than its target. | PR #219 description |
| Intelligence selection / cross-agent | No outcome record exists to exclude; route learning reads 100-row pages. The gap is absence of the record, not exclusion. | REPOSITORY EVIDENCE |

Candidate invariant (three independent instances, not yet enforced): **context optimization must not silently eliminate information required for the intended cognitive operation. Every bound reports what it removed, by kind.** Brief/Analyze already does this. A shared helper is premature until the cache-restore and count-cap findings are fixed on their own.

## P. Production verification gate (needs approval: merge, deploy, one paid call)

1. Confirm that the READY production deployment's commit contains `ECONOMY_LESSON_CHARS = 3_000` (Vercel deployment meta, then `git merge-base --is-ancestor`).
2. Read-only SQL: confirm BR-008 has no `delta_lesson_retired` row, and record the latest `delta_reviewed` `created_at` for c7539a25.
3. Eddie, signed in as owner, runs **Economy** "Review project" on c7539a25 with no new note. This is one routine-tier call (provider chain order; at most 2,600 output tokens on a packet of roughly 5k chars). The expected cost is cents; it is not exactly priced here.
4. Confirm that a **new** `delta_reviewed` row exists, newer than step 2, with `tier: routine` and `cached: false`. A restore writes no row.
5. In that row, `detail->'sources'` (this is `packetSources`, the exact array serialized into the model packet) contains `lesson:9302c3a2-8b89-4d69-8cb1-6da053d9fe48` with text length 1,554 and `sourceRefs` intact.
6. `detail->'warnings'` does not contain "confirmed lesson(s) were omitted".
7. Vercel runtime log `/api/delta-review packet` (counts only, no content) shows `sources` = the row's source count.
8. Record `transferObservation.outcome` (expected `comparison_unavailable`) and whether `sourceIds` cites the lesson. Neither establishes Gate 4.

A pass establishes Gate 2 in production (delivery). It does not establish recognition, application or transfer.

## Q. Rollback

Revert the single commit. This reverts the change to the constant and test, so lessons over 900 are dropped again and reported. There are no schema, data or migration changes. Persisted reviews remain valid, and `contextKey` is unaffected because compaction runs after it is computed.
