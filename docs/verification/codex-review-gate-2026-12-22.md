# Codex review gate — 2026-12-22

## What happened

Rule 5 in `AGENTS.md` (added by #216 on 2026-11-29) says to wait for the Codex
review to finish on the latest commit before merging. On 2026-12-22 an agent
that had the rule in context marked #253 ready at 18:45:45 UTC and merged it at
18:46:14. Codex published `running` at 18:45:56 and `completed`, with a valid P2,
at 18:47:37. #254 fixed the P2.

## It was not one lapse

The gate was replayed on the 50 most recently updated merged pull requests
(#167 to #254), using GitHub's edit history to recover the state Codex had
published at the moment of each merge.

- Since rule 5 was written: 16 merges. 4 pass (#226, #244, #249, #254). 12 are held.
- 5 of the 16 received a P2 only after merging: #225, #231, #232, #234, #253.
- The 34 earlier merges predate the rule. 11 pass and 23 are held; those are not
  violations.

Of the 12 held, 5 had no finished clean review of the exact commit at all: #231,
#240, #243, #245, #253. The other 7 (#219, #221, #224, #225, #229, #232, #234)
had a clean review from the draft stage, then merged before the review that
"ready" started. Rule 5 did not spell that second case out, so it is a gap in the
rule as much as a miss. The text and comments of those 5 were searched for a
recorded owner approval; none was found. An approval given elsewhere would not
show up here.

## What the history corrected in the gate

- `has_any_findings` covers the whole pull request and stays true after fixes
  (#234). Blocking on it would have blocked every repaired pull request forever.
  The gate uses `has_unresolved_findings`.
- Marking a pull request ready starts a new review about ten seconds later.
  #225, #232 and #234 merged inside that gap on an earlier clean review, and the
  new review then found problems. A draft, or a review older than the last
  "ready" event, does not count.

## What enforces what

| Layer | Stops | Does not stop |
| --- | --- | --- |
| Rule 5 as text | nothing by itself | an agent that has it in context |
| `codex-review-gate.mjs <pr> --merge` | merging any commit other than the one that passed | someone who runs `gh pr merge` instead |
| `codex-review` status | nothing until a branch rule requires it | |
| Required status (repository setting, owner decision) | an ordinary merge without the status, by any route | someone with admin access who changes the rule or edits the Codex comment, or a branch in this repository that edits the workflow to post its own pass |

Direct pushes are also a path to `main`: `evidence-bridge.yml` commits a snapshot
every four hours. A required status would block it, so that rule needs a bypass
for GitHub Actions. Classic branch protection offers bypass lists only to
organization repositories, so this repository would need a ruleset.

## Live runs

- #255 was judged by the script on its own branch: held as a draft, held with no
  review, held while Codex was running, held on a valid P1, then passed on the
  repaired commit and merged by the gate.
- On #257 the workflow posted `pending` from `github-actions[bot]` while Codex
  was still reviewing.
- The first repair of that P1 used `pull_request_target`. It passed review and
  every check, then failed to start on #257, because GitHub blocks that trigger
  on public repositories by default. The trigger is now `pull_request`.
- #258 repeated the P1 case on one unchanged commit (`2a23aef`): `success` at
  20:37:28 UTC, `pending` at 20:38:22 after converting to draft, `pending` at
  20:39:04 after marking ready, and `success` at 20:40:00 only after a new review.

## Known limits of the workflow

- On a draft or ready change, GitHub runs the workflow file from the pull
  request, not from `main`. The script comes from `main`, but a branch in this
  repository could edit the workflow and post its own `success`. The status stops
  mistakes, not a deliberate bypass. Look twice at any pull request that changes
  `.github/workflows/`.
- A draft or ready change is not re-checked for forks, for pull requests with
  merge conflicts, or where the pull request's version of the workflow lacks the
  trigger. An earlier pass can then stay on the commit until Codex updates its
  comment. `codex-review-gate.mjs <pr> --merge` checks draft and ready state
  itself, so it does not have this gap.

## Not verified

- That a ruleset on this personal repository accepts GitHub Actions as a bypass
  actor. The documentation allows GitHub Apps; it was not tried.
- Codex's state comment is not a documented interface. If its format changes, the
  gate holds everything until it is updated.
- Passing this gate shows enforcement. It does not show that any agent learned
  the lesson.
