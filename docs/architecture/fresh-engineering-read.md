# Fresh engineering read pathway

## Why
The periodic evidence snapshot (20 most-recently-updated PRs, committed by the bridge, deployed by Vercel) can lag merges and opens; browser refresh only re-reads the deployed file. PR #234 therefore labels its coordination as snapshot-backed advisory, not live collision prevention.

## What this adds (narrow)
- `GET/POST /api/engineering-pr` — owner-gated (`deltaOwner`) server route; POST `{repository, numbers[1..10]}`.
- `src/lib/engineeringRead.ts` — reads current public GitHub PR state read-only, bounded per-instance cache (fresh ≤60 s, max cached 300 s), repo allowlist from the **same** `EVIDENCE_REPOS` mechanism as the evidence bridge (default `edwardemoryphotography/legacy-codex`).
- TaskRouter prefetches only for repository-qualified PR references the human named; merges fresh records over the snapshot for those identities, keeps snapshot for everything else, and labels the assessment evidence source as `fresh-authoritative`, `cached`, `mixed`, `snapshot` or `unavailable`.
- Failure/absence states are explicit: `missing`, `unauthorized`, `rate_limited`, `failed`. None means “no overlapping work”; unresolved named refs stay incomplete.

## Credentials and privacy
Server-only. No GitHub credential ever reaches the client. Uses `EVIDENCE_BRIDGE_TOKEN`/`GITHUB_TOKEN` only if already configured server-side; otherwise an anonymous public read (low rate limit, disclosed). No new secret was configured. Read-only; repository scope is the configured allowlist. Response contains only public PR metadata; mission identifiers are never included. PR text is treated as untrusted evidence. Response bodies are not logged; only counts/status metadata.

## Record contract
repository, PR number, state (`open|closed|merged`), draft, head SHA, merge SHA, URL, GitHub `updated_at`, actual server `retrievedAt`, `cacheAgeMs`, status, and limitations (“supporting evidence, not evidence_items, not completion/runtime verification”).

## Integration points
Now: operational coordination only. Deliberately not wired: Project Review packets, Strategic Delta, mission handoff generation, intelligence selection. Those should consume the same route/contract rather than add per-consumer GitHub calls. `evidence_items` remains canonical evidence authority.

## Coordination with Neon
No open PR or branch already implements a fresh PR read (checked 2026-12-01). #231 changes engineering evidence/claim handling, not freshness; the evidence-bridge branch/PR work remains Neon’s. This route reuses the bridge’s repository allowlist and does not change the snapshot or bridge.

## Remaining gaps
- No independent overlap discovery. Exact identity resolution remains the only implemented operation.
- Cached reads are labelled cached; only within the 60 s policy may they be treated as current.
- Saved notes can still outlive evidence; the Resume path does not yet re-check references automatically.
- Lexical mechanisms (`relatedProjectSignal`, `selectInvestigationProjects`) rank **related projects**, not implementation overlap; they are not structural recognition. Proposed next architecture: candidate retrieval over PR titles/claims + mission text, always non-blocking and uncertainty-labelled, never embeddings or paid calls.
- Authentication/owner runtime verification and rate limits in production are unobserved here.

## Prospective status
No fabricated assignment. Protocol in `operational-coordination.md` remains ready for the next genuine task.
