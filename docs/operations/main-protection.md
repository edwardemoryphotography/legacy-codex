# Protecting main

**Status: prepared, not active.** Activation is an owner decision.

## Design

`main` requires `verify` and `codex-review`, both from GitHub Actions, and refuses
force-pushes and deletion. **Nobody is on the bypass list.** No human approval is
required. The exact rules are in [main-ruleset.json](main-ruleset.json).

GitHub accepts a direct push of a commit that already has its required checks. So
`evidence-bridge.yml` puts each snapshot on a temporary branch, runs the real
`verify` there, and posts `codex-review` as "Not reviewed by Codex: only the
evidence snapshot changed". It posts that only when the commit is one step on top
of `main` and changes `public/notes/evidence-snapshot.json` alone. Then `main`
moves to that commit. If `main` moved meanwhile, it rebuilds, up to three times.

There is no "require a pull request" rule, because it would block that push.

## Alternatives

- **GitHub App with a bypass:** its bypass would skip every rule for any file, and
  it adds a private key to store and rotate.
- **Snapshot pull requests:** runs on pull requests opened with the built-in token
  wait for a person to approve them. Avoiding that needs an App or personal token.

## What this does not stop

- **An admin login.** It can change or remove the ruleset.
- **A login that can push workflow files.** A workflow edited on a branch can post
  `codex-review` as GitHub Actions. This was reproduced in a test repository.
- **A weakened `verify`.** A pull request can change the tests that `verify` runs.
  Codex reviews that change; the ruleset does not.

The first two close only when agents use a credential for this repository without
the Administration, Workflows, Secrets, Environments and Commit statuses
permissions, and cannot reach the owner's login. Agents could still change app
code, open pull requests and merge. Workflow files would need the owner.

## Activate

1. Merge the workflow through the normal Codex gate and see one scheduled snapshot land.
2. `gh api -X POST repos/{owner}/{repo}/rulesets --input docs/operations/main-ruleset.json`
   and keep the returned `id`.
3. See the next scheduled snapshot land, and a push without checks refused.

## Roll back

Turn the rule off first. In the other order it can block the revert.

1. `gh api -X PUT repos/{owner}/{repo}/rulesets/<id> -f enforcement=disabled`
2. If snapshots are the problem, revert the workflow change by pull request.
3. Run `gh workflow run evidence-bridge.yml` and see a snapshot land.

The older branch protection stays in place and still refuses force-pushes and
deletion. If Codex is down, every merge waits; step 1 is the only way past, and it
is the owner's decision.
