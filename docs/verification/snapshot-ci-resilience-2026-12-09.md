# Deploy verification — December 9, 2026 (snapshot rolling-window CI)

Working deployed interface resolution after PR #244’s verify-failure note returned: the durable #245 harden survived PR-state churn, but the evidence bridge’s rolling window later dropped historical PRs #227/#229 entirely.

## What happened

1. Automated evidence-bridge commits on `main` keep rewriting `public/notes/evidence-snapshot.json` without running `ci` and retain about twenty recent PRs.
2. After #245, disposition for recorded open/closed #227 was adaptive — but by Dec 9 the live file no longer contained #227 or #229 at all (`generatedAt` 2026-12-09T09:58:37Z). Naming `#229` therefore became `insufficient_evidence` / `unresolved_reference`, failing `coordination.test.ts` on unchanged `main` and on PR #244 tip `0e5dae1`.
3. This tip freezes the historical #227/#229 resume contract on recorded states from tip `6721bec`, and makes the live-file check follow whatever the rolling window still holds (plus an explicit unresolved path when #229 has rolled off).

## Ladder

- **Merged** — [PARTIAL] · tip open on this PR; production already carries #240/#243/#245 layout + earlier snapshot harden
- **Deployed** — tip preview after push (fill Ready deployment id / alias once Vercel reports Ready)
- **Runtime Verified ✓ (local)** — coordination + engineeringEvidence suites green; full vitest pending tip record
- **DEVICE-VERIFIED / OWNER-ACCEPTED** — [MISSING]
- **Live** — production interface already Live from prior merges; this tip is CI resilience only until merge

## Root cause

Evidence-bridge snapshot commits skip GitHub Actions. Tests that read the live bridge file must not freeze specific historical PR numbers or clocks — only contracts over recorded presence/state, plus a separate frozen historical fixture when a specific past incident must stay covered.

## Verdict

**SHIP WITH FLAGS** — restores green `verify` against the live bridge file; owner iPhone acceptance unchanged; production shell already working from prior merges.
