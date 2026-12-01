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
