# Operational coordination check

## Problem it addresses

PRs [#227](https://github.com/edwardemoryphotography/legacy-codex/pull/227) and
[#229](https://github.com/edwardemoryphotography/legacy-codex/pull/229) were two
independent implementations of the same canonical-action-identity repair, both
based on `b6af6a80ec`. #227 was drafted at 19:41Z on 2026-11-30 and closed
unmerged; #229 was merged at 20:44Z as `0b3ea7e4e5` and is what production ran.
Neither the repository docs nor the casebook recorded the duplication at the
time. The engineering-evidence snapshot available to reasoning had been
generated at 14:56Z, before #227 existed, so it could not have named the
overlap.

The failure is not "duplicate code". It is that implementation began without a
named check of current operational reality: existing commitments, open/merged
PRs for the same stable identity, blockers, and missing context.

## What this slice does

`src/lib/coordination.ts` assesses a task **before** a handoff is prepared:

- extracts only **stable identities** the person explicitly named (PR numbers,
  `action:<uuid>`);
- reads saved commitments for the selected mission (`actions` table through the
  existing browser client) and the existing public engineering PR snapshot
  (`/notes/evidence-snapshot.json`, the same read model used by Project Review);
- returns one advisory disposition: `proceed`, `continue_existing`,
  `coordinate_overlap`, `reconcile_overlap`, or `insufficient_evidence`;
- records references (PR/action/mission), ownership state (`explicit`,
  `inferred`, `unknown`), parallel-work permission, completion criteria,
  verification requirement and every missing or stale input;
- writes that assessment into the prepared handoff, which SavedActions persists
  verbatim in the existing `actions.resume_note`. No migration, no new table.

The TaskRouter shows the check next to the routed handoff and states that it is
advisory: it does not execute, assign, approve, save or verify work.

## Grounding rules (load-bearing)

- **Stable reference, not semantic similarity.** Mentioning the same file or
  repository does not block parallel work. Only a named PR number or action
  identity changes the disposition.
- **A referenced completed artifact is history, not completion.** A merged PR or
  a DONE saved action named as background never turns the requested task into
  `already_completed`; it is a reference, and parallel work stays allowed.
- **A failed read is not an empty set.** Unavailable actions or PR evidence
  yields `insufficient_evidence` and an explicit missing-context note.
- **The PR snapshot is a snapshot.** Its age and origin are disclosed; it is
  not live repository state. At assessment time the snapshot may lag a merge or
  closure (it recorded #227 as draft after the PR had been closed).
- **Ownership is never guessed.** PR state does not identify which intelligence
  acted. Only a saved action's identity/note makes ownership explicit.
- **Account and privacy boundaries are unchanged.** The check runs against the
  signed-in account's own actions; the public snapshot contains PR metadata, not
  private mission identifiers.

## What was reused, not invented

- `src/lib/taskRouting.ts` — the existing pre-execution handoff builder.
- `src/components/TaskRouter.tsx` — the existing composer that prepares it.
- `SavedActions` / `actions.resume_note` — the existing durable handoff store.
- `public/notes/evidence-snapshot.json` and its bridge — the existing public
  engineering read model.
- `mission_events` corrections and confirmed lessons already flow into the
  handoff text through the existing context path.

## Verification status

- Deterministic tests: `src/lib/coordination.test.ts` (reference extraction,
  each disposition, stale/unreadable evidence, ownership, handoff contents) and
  a retrospective contract test over the **real** snapshot records: PR #229 is
  merged → `proceed` with a reference note (not completion); #227 is recorded as
  draft → `coordinate_overlap`, with snapshot provenance disclosed. This retrospective check demonstrates the
  mechanism handles actual repository state; it is **not** independent discovery
  or evidence of learning transfer.
- TaskRouter test: a merged named PR renders the advisory disposition,
  reference, and parallel-work restriction.
- Not yet verified: prospective behaviour before a genuinely new overlapping
  implementation, whether any intelligence actually changes its decision
  because of the check, and iPhone rendering of the panel.

## Next

Use the check on the next real assignment before implementation and compare the
disposition with what actually happened. Record the outcome as a candidate
lesson only after it is independently reviewed; do not promote the proof gates.

## Boomerang record (candidate, not confirmed)

**Source:** PR #227 and PR #229, duplicate canonical-action-identity repairs,
same base `b6af6a80ec`, 2026-11-30.
**Target:** pre-execution task routing and handoff generation.
**Shared structure:** both were launched against the same stored-work identity
defect; neither start point consulted the other's active work.
**Reasoning bridge:** if two independent intelligences can be assigned without
reading a shared, current operational state, duplicate implementation is a
structural property of the assignment step, not an unfortunate coincidence.
**Transferable principle (candidate):** decisions must begin from a named check
of current operational reality — existing commitments, open/merged work for the
same stable identity, blockers, and missing reads.
**Architectural consequence:** the coordination check is evaluated before a
handoff is prepared, and its references travel in the durable handoff note.
**Evidence required before confirmation:** a genuinely prospective assignment
where the check changes the chosen action, plus independent review and an
observed outcome. The retrospective #227/#229 test does not satisfy this.

**Status:** candidate. `inheritance: not-demonstrated`. No proof gate is
promoted. BR-040 (draft PR #230) already carries a related candidate about
canonical identity; this record is not merged into the casebook to avoid
competing with the open casebook stack.

## Hardening after independent review (post-`89fffac`)

### Incomplete action search
The earlier version inspected only the first unfinished action. It now evaluates
**every** unfinished commitment: explicitly named actions, actions whose saved
note canonically references a named PR, and unrelated open commitments separately.
Finding a relevant second commitment no longer depends on row order.

### Missing information vs disposition
Three outcomes are now distinct:

- **Positive overlap**: a named active/closed PR or a relevant unfinished
  commitment → `coordinate_overlap`, `reconcile_overlap` or
  `continue_existing`.
- **No overlap in complete records** → `proceed`, with `completeness: complete`.
- **Cannot establish** → `insufficient_evidence` when a required read is
  pending, failed, stale (>12 h) or a named reference is unresolved/ambiguous.
  Pending and failed reads are no longer overridden by blocker or mission-state
  reasons, and a missing read is never presented as complete understanding.
Recorded blockers and inactive mission state are advisory reasons only; the
current explicit request remains the authority.

### Exact reference integrity
PR references are parsed with numeric boundaries and optional repository
qualification (`owner/repo#229`). Plain `#229` matches only when the available
read maps that number to one repository; ambiguous numbers stay unresolved.
Saved-note matching uses the same canonical extraction — no display-string
substring match. Reference IDs are repository-qualified
(`github-pr:owner/repo#229`).

### Ownership semantics
`ownership` now separates owner, assignee, execution state and historical
status:

| Situation | Owner | Execution | Historical |
|---|---|---|---|
| Saved action | `human` (owner recorded it) | from TODO/IN_PROGRESS/DONE | DONE only |
| Active/closed/merged PR | `unknown` (who acted is not recorded) | in-progress/done/unknown | closed/merged |
| Anything else | `unknown` | `unknown` | false |

No path claims an active intelligence assignment without a recorded assignee.

### Durable handoff integrity
`actions.resume_note` is a plain `text` column with no length constraint in the
migrations, and SavedActions renders it whole; no slicing was found in the save
or display path. The coordination section is bounded (≤4,000 characters) and
included verbatim in the handoff note; a routing test asserts the saved note
contains the exact block. The block records stable references, snapshot
timestamp/age, completeness, discovery scope, missing inputs and the advisory
boundary. After saving, the note is a historical record; it is not silently
refreshed, and its own freshness line tells the reader to revalidate.

## Freshness: verified limitations

- Snapshot generation and observation times are both shown (`generatedAt`, age).
- The bridge polls `state=all&per_page=20&sort=updated` for the configured
  repository; older open PRs can fall outside the 20-item window.
- Refreshing the browser re-reads the **deployed** snapshot. It obtains newer
  GitHub state only after the bridge commits a new snapshot and Vercel deploys
  it; it is not a live GitHub read.
- A named PR absent from the snapshot is reported as unresolved and yields
  `insufficient_evidence` — not "does not exist".
- A prepared handoff whose client-side coordination inputs change is marked
  stale and cannot be copied/saved until routed again; a saved note cannot be
  invalidated automatically.
- No authenticated fresh-PR read exists in this PR. The evidence bridge holds
  the GitHub token in CI; Project Review fetches public file contents, not live
  PR state. A fresh server-side read for explicitly named PRs would be a
  separate, owner-gated change and belongs with Neon's evidence-bridge
  deployment-integrity work.

## Central limitation and the smallest future intervention

This PR performs **exact identity resolution** only (`discovery:
exact-identity`). It does not discover candidate overlap, compare intended
outcomes structurally, confirm operational overlap, or authorise continuation.
The missing operation is candidate discovery over existing evidence.

Smallest justified reuse: run the existing `relatedProjectSignal` /
`selectInvestigationProjects` logic (already used by Project Review) server-side
over open PR titles/claims and mission text, returning ranked **candidates with
their supporting fields and uncertainty**, never blocking parallel work. That
requires an owner-gated server read of current PR state (above); it does not need
embeddings, a vector store, paid model comparison or a new subsystem. It is
deliberately **not implemented in this PR**.

## Prospective experiment protocol (not yet executed)

No genuine assignment will be fabricated. When the next owner-requested
development task naturally references existing work, record **before**
implementation:

1. exact requested outcome and acceptance criteria;
2. repository/branch HEAD and available PR evidence with snapshot timestamp;
3. saved commitments relevant to the slice;
4. any explicitly established agent assignment (else "none recorded");
5. the coordination assessment: disposition, references, completeness,
   freshness, missing inputs;
6. the prepared continuation handoff.

Afterwards compare the disposition and references with what actually happened
(duplication avoided, continuation used, or no effect). Only then consider a
candidate lesson; independent transference needs its own evidence and no proof
gate is promoted by this record.
