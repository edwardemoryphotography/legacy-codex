# Protecting main

**Status: prepared, not active.** Activation is an owner decision.

## Design

`main` requires `verify` from GitHub Actions and refuses force-pushes and deletion.
Until 2026-12-24 the design also required `codex-review`. The owner removed it
because every merge stopped when Codex ran out of usage (AGENTS.md rule 5).
**Nobody is on the bypass list.** No human approval is
required. The exact rules are in [main-ruleset.json](main-ruleset.json).

GitHub accepts a direct push of a commit that already has its required checks. So
`evidence-bridge.yml` puts each snapshot on a temporary branch and runs the real
`verify` there. GitHub does not count a job started by `workflow_dispatch` toward a
required check, so once it passes, the result is posted as a `verify` status that
links to that run. `codex-review` is posted as "Not reviewed by Codex: only the
evidence snapshot changed", and only when the commit is one step on top of `main`
and changes `public/notes/evidence-snapshot.json` alone. Then `main` moves to that
commit. If `main` moved meanwhile, it rebuilds, up to three tries in all.
An older snapshot never replaces a newer one.

There is no "require a pull request" rule, because it would block that push.

Statuses belong to a commit, not a pull request. So the Codex gate passes only pull
requests that target `main` and were never retargeted. Otherwise a review against a
side branch could cover less than `main` would receive. A stacked pull request that
moves to `main` needs a new pull request.

Snapshots now stop whenever `verify` fails, including when `main` itself is
broken. Before, they landed regardless. The failed run is visible in Actions.

## Enforcement test, 2026-12-24 UTC

Run with [these rules](main-ruleset.json), plus `codex-review` as a second required check, on in a
[temporary public repository](https://github.com/edwardemoryphotography/tmp-ruleset-enforcement-test),
using the real publisher, a stand-in snapshot and a one-line `verify`. Every push
below was made with the owner's admin login unless it says otherwise.

| Attempt on `main` | Result |
| --- | --- |
| Snapshot workflow | landed, no bypass, no approval |
| Snapshot while `main` moved mid-run | rebuilt and landed |
| Snapshot when `verify` fails | not landed, run marked failed |
| Pull request branch merged before its checks finished | refused |
| The same branch merged with `verify` and a stand-in `codex-review` | landed |
| Push, or edit through the API, without checks | refused |
| Push or merge with both statuses posted by a user | refused: not set by the expected app |
| Push from a workflow on another branch, without checks | refused |
| `codex-review` forged by a workflow, no `verify` | refused |
| Snapshot workflow started from another branch with altered scripts | skipped |
| Force-push to an older commit that had passed | refused |
| **Both statuses forged by an edited workflow** | **landed** |
| Rule turned off, then on again | the push landed while off; refused again once on |

The first attempt failed: GitHub refused the snapshot because its `verify` came from
`workflow_dispatch`. The `verify` status above is the repair. Deleting `main` was
also refused, but GitHub always refuses that for a default branch.

## Alternatives

- **GitHub App with a bypass:** its bypass would skip every rule for any file, and
  it adds a private key to store and rotate.
- **Snapshot pull requests:** runs on pull requests opened with the built-in token
  wait for a person to approve them. Avoiding that needs an App or personal token.

## What this does not stop

- **An admin login.** It can change or remove the ruleset.
- **A login that can push workflow files.** A workflow edited on a branch can post
  both checks as GitHub Actions, and that commit then lands. See the table above.
- **A weakened `verify`.** A pull request can change the tests that `verify` runs.
  The review in AGENTS.md rule 5 covers that change; the ruleset does not.

The first two close only when agents use a credential for this repository without
the Administration, Workflows, Secrets, Environments and Commit statuses
permissions, and cannot reach the owner's login. Agents could still change app
code, open pull requests and merge. Workflow files would need the owner.

## Activate

1. Merge the workflow through the normal gate and see one scheduled snapshot
   land, with the same `generatedAt` in production at `/notes/evidence-snapshot.json`.
2. `gh api -X POST repos/{owner}/{repo}/rulesets --input docs/operations/main-ruleset.json`
   and keep the returned `id`.
3. See the next scheduled snapshot land, a push without checks refused, and one
   ordinary pull request merge through the gate. If any of these fails, roll back.

## Roll back

Turn the rule off first. In the other order it can block the revert.

1. `gh api -X PUT repos/{owner}/{repo}/rulesets/<id> -f enforcement=disabled`
2. If snapshots are the problem, revert the workflow change by pull request.
3. Run `gh workflow run evidence-bridge.yml` and see a snapshot land.

The older branch protection stays in place and refuses force-pushes and deletion
for non-admins. Admin enforcement is off there, and a force-push by the admin login
was not tested.
