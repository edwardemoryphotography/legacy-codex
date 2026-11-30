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
| Loaded lesson → Economy model packet | `compactEvidenceSources` (`reviewPacket.ts`) | **Broken.** Per-lesson cap 900 chars; real record ≈1,549 chars; dropped whole | PRODUCTION VERIFIED FAILURE |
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

- `src/lib/reviewPacket.ts`: new `ECONOMY_LESSON_CHARS = 3_000` replaces the 900 per-lesson cap. Before: any lesson record over 900 chars was dropped, including the single confirmed lesson in production. After: a whole record up to 3,000 chars is delivered; larger records are still dropped whole and reported. Count (2) and total budget (12,000) are unchanged. 3,000 covers all 34 real reviewable records (largest: BR-028 at 2,469; the production lesson BR-008 is about 1,549) and stays under the server's own 4,000 lesson allowance. Cognitive operation advanced: retrieval → delivery (Gate 2).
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
