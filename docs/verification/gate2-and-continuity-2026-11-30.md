# Gate 2 milestone and cognitive-continuity repair — 2026-11-30

Privacy: database row identifiers (mission, actions, events, review and
lesson confirmation rows) are withheld from this public file. They are held in
the owner's private report and in the RLS-protected ledger. Commit and
deployment identifiers below are public.

## 1. Gate 2 — production verified at packet level

| Field | Observed |
|---|---|
| Review | Primary Mission, `delta_reviewed` row written 2026-11-30 10:03:29 UTC |
| Production | commit `e0f771f` (PR #221), deployment `dpl_CnmF4EbWM6MjS4uSF3YCfVKaYaAG`, alias legacy-codex.vercel.app |
| Run | fresh Economy run (not cache), Gemini `gemini-4-hydrogen`, no fallback, 14.5 s |
| Lesson | confirmed lesson BR-008 delivered intact: 1,557 chars, equal to its confirmation record, exceptions and source references present |
| Packet | reconstructed from the stored sources: 9,632 chars, matching the runtime log `packetChars` |
| Sources | 6 supplied of 19 loaded; 4 cited; BR-008 supplied, not cited |
| Transfer | `comparison_unavailable` (no measurable baseline) |

**What this establishes:** the whole confirmed lesson reached the Economy
packet in production. Before #221 the 900-char cap dropped every real lesson.

**What it does not establish:**
- that the exact provider input was captured (the packet was reconstructed from stored sources and log length);
- that the lesson was applied, transferred or improved reasoning;
- the cost, which is not recorded (estimated $0.02–0.03, unverified).

Gate 4 remains blocked.

## 2. Why the review still recommended upload (root cause)

- The only concrete human note (2026-10-27) asked for upload. Upload already exists in Home.
- The mission ledger had no new records after 2026-11-16, and actions were last updated 2026-11-05. The contextKey was identical on 11-24, 11-25 and 11-30.
- Economy count caps silently excluded 13 of the 19 sources.
- The engineering record existed but never reached the review. The bridge wrote `missionId: null`, nothing in `src` read the snapshot, and the `evidence_snapshots` table the loader reads had 0 rows for the mission.

The intelligence reasoned correctly from what persisted; what persisted was stale.

## 3. Workstream A — engineering evidence reaches the configured mission

- **Association.** It is held only in the server setting `CODEX_ENGINEERING_EVIDENCE_MISSION_ID`. It is applied after the mission loads for its owner (`user_id` filter); with the setting unset, behaviour is unchanged.
- **Privacy scope.** The PR data itself is public repository metadata (it was already served at `/notes/evidence-snapshot.json`). What stays private is the linkage.
- **Format.** One bounded digest source (`evidence:engineering-github`, ≤1,200 chars). It fits the Economy evidence allowance whole, so the disclosure header can't be cut.
  - It names: merged / not merged / closed-unmerged state, check outcome, update date, merge and head SHA.
  - It states what the bridge does not observe: review outcome, deployment, runtime.
  - It states that merged ≠ mission completion and open ≠ done.
- **contextKey stability.** The digest is state-based. Snapshot freshness (age, STALE after 24 h, unavailable sources) is a request-time warning outside the contextKey. A 4-hourly re-poll of unchanged state therefore does not invalidate a saved review.
- **Bridge records** now keep `prNumber`, `state`, `headSha`, `mergeCommitSha`, `mergedAt` and `url`. A closed, unmerged PR is no longer claimed as "open". Older records are disclosed as unable to tell the two apart.
- **Scope limit.** This serves Project Review (Economy and Deep). The client-side Strategic Delta engine still reads only the `evidence_snapshots` table; serving it needs a server read path (follow-up). `evidence_items` stays canonical; no migration.

## 4. Workstream C — the 302-char action title (read-only; proposal)

**Root cause:** asymmetric bounds between the writer and the reader.
- **Writers.** Mission's Strategic Delta save (`action_title: delta.move`) and SavedActions are bounded only by the database check (1–2,000 chars).
- **Reader.** Resume requires the model to copy the title exactly into `operation`, which is capped at 240 (`projectReview.ts`, prompt schema). `loadProjectContext` withholds titles over 240 as resume authority, which is tested and intended.
- **Effect.** A real unfinished 302-char action can never be resumed. The review must pick `act` with a ≤240 paraphrase, which offers "Save it as one action" and risks a duplicate of the work already in progress. Two DONE actions carry near-identical long titles.

`resumeActionId` is already wired end to end:
- the schema;
- `parseProjectReview` validates the ID is authentic, TODO/IN_PROGRESS, owned by the mission and cited;
- the UI anchors `#saved-action-<id>`.

Only the title copy blocks it.

**Proposal (not implemented; needs approval):**
1. For `decision: 'resume'`, make the stable ID the identity. The model returns `operation: null` (or the exact title). The server sets `operation` from the canonical action row (`commitment.actionTitle`, loaded under RLS), never from model text. This keeps the existing guarantee: an authentic ID cannot relabel different work, because the displayed work is the canonical title.
2. Pass the full canonical title (≤2,000, DB-bounded) as resume authority. Clip for display only, in the label.
3. Bump the contextKey version so cached reviews built under the old rule are not reused.
4. Audit every reader that assumes `operation ≤ 240`: `HomeStrategicDecision` (`operation === saved.title`), MissionTab acceptance, historical review parsing, lesson confirmation, `homeSession` actionTitle (≤240).
5. Tests to add:
   - a real-shaped 302-char unfinished action resumes;
   - a DONE action is never resumable;
   - a model operation differing from the canonical title is replaced, not trusted;
   - no "Save as new action" offer appears while a resume is selected.
6. Out of scope: raising the 240 limit, editing the real action, and duplicate cleanup. Duplicates and retirement of the DONE twins remain owner decisions.

## 5. Candidate principles (Boomerangs, not yet confirmed lessons)

Format: Source → Target → Shared structure → Transferable principle → Architectural consequence → Evidence required. "Existing success" names a place the principle already holds.

1. **Persistent knowledge must become operationally available.**
   - BR-008 confirmed but capped (#221) → engineering snapshot written but never read.
   - Shared structure: stored ≠ supplied.
   - Consequence: every store needs a named reader on the decision path.
   - Existing success: #221's whole-lesson delivery.
   - Evidence required: a production review cites engineering evidence.
2. **Evidence must be associated with the correct reasoning context.**
   - Bridge `missionId: null` → the review sees no engineering progress.
   - Consequence: association is an explicit, owner-scoped act (here, a server setting).
   - Existing success: the `evidence_snapshots.mission_id` owner read.
   - Evidence required: the setting configured, then one owner review showing the digest.
3. **Stable entities should be identified by stable identifiers, not constrained display text.**
   - 302-char title vs 240 operation → conversation restore keyed by text.
   - Consequence: resume by `resumeActionId`; conversations by `conversationId`.
   - Existing success: `resumeActionId` validation; #219's revision guard.
   - Evidence required: the resume test in §4 and the Workstream B tests.
4. **Cognitive continuity does not require conversational continuity.**
   - The Home transcript auto-restores → the user wants a clean start with mission, lessons and evidence intact.
   - Consequence: separate the conversation thread from persistent context.
   - Existing success: Mission context is loaded independently of the Home session.
   - Evidence required: iPhone acceptance of Workstream B.
5. **Recognizing a defective state must lead toward an authorized corrective pathway.**
   - The review saw stale context and recommended existing work → no path to say "this exists / is stale".
   - Consequence: corrections and freshness disclosure must be reachable from where the defect is seen.
   - Existing success: `delta_corrected` inhibition.
   - Evidence required: a correction recorded from a review and honoured next time.
6. **Intelligence must reason from current, attributable evidence rather than merely persistent history.**
   - A contextKey unchanged for six days → the recommendation repeated a month-old note.
   - Consequence: freshness is disclosed at request time; sources carry dates and SHAs.
   - Existing success: evidence `isStale` and the snapshot `fetchedAt`.
   - Evidence required: a stale-snapshot warning observed in a real review.
7. **Resource limits must account for the essential information they exclude.**
   - The 900 lesson cap, the 240 operation cap, 13/19 sources silently excluded, the 6-entry history cap.
   - Consequence: every cap reports what it removed.
   - Existing success: Economy `droppedLessons`, and the loader's "N sources omitted" warning.
   - Evidence required: Economy packets report excluded counts per kind (not yet done).

## 6. Gate 4 tab-session experiment — preserved, not run

- **Pre-fix reference.** `origin/main` at `e0f771f`. Home auto-restores the last reply and up to 6 turns, and `recentConversation` feeds them to `/api/brief` even after "Back to my next move".
- **Design.** In one browser tab, ask a question, then open a fresh visit. Record whether prior turns appear and whether they are sent as conversation context (request payload). Repeat on the Workstream B build.
- **No-leakage rule.** The evaluator gets only the two request payloads and visible states, not this document's hypotheses, Boomerang text or expected outcome. No paid call runs without approval; payload inspection needs none.
- **Status.** Not run.

## 7. Gates

| Gate | Status |
|---|---|
| Gate 2 (lesson delivered in production) | PASS at packet level; exact provider input unverified |
| Gate 3 (lesson applied) | not established |
| Gate 4 (transfer / improved reasoning) | blocked |
| Engineering-evidence continuity | implemented in a draft PR; live reach needs the server setting (approval) |
| Explicit conversation resumption | draft PR; iPhone acceptance needs owner confirmation |
