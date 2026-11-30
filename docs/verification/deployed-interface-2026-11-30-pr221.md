# Deployed interface — 2026-11-30 (PR #221 economy-lesson preview)

## Verdict

**SHIP WITH FLAGS** — working review surface is the Ready preview alias; production stays on current `main` and was not promoted from this tip.

## Ladder

| Stage | Status | Evidence |
| --- | --- | --- |
| Merged | [MISSING] | Draft [PR #221](https://github.com/edwardemoryphotography/legacy-codex/pull/221) open on `fix/economy-lesson-delivery` → `main`, tip `0440eb7` |
| Deployed | ✓ (preview) | Vercel `frontend` Ready `dpl_8K1FBmVf88qnm5Wc15Fp9tLoTGH7` |
| Runtime Verified | ✓ (shell/API) | `npx vercel curl` on tip + stable alias |
| Live | ✓ (production, separate) / [MISSING] for #221 | Production Live is `dpl_Fe8238Fx2st8EtasyY3LRv7Em84c` (`main` @ `1acfaf2`); #221 tip not on the public alias |

## Working review URL

- Stable: https://economy-lesson-preview-legacy-codex.vercel.app → `dpl_8K1FBmVf88qnm5Wc15Fp9tLoTGH7`
- Git alias: https://frontend-git-fix-econom-18c65b-edwardemoryphotographys-projects.vercel.app
- Deployment: https://frontend-chajqlxna-edwardemoryphotographys-projects.vercel.app

## Production (unchanged by this resolution)

- https://legacy-codex.vercel.app → `frontend` `dpl_Fe8238Fx2st8EtasyY3LRv7Em84c` (`main` @ `1acfaf2`)
- Public curl: HTML 200, title Legacy Codex, nested CSS bug absent, analyze/brief configured, Review/Compare/Resume/Photos/Talk markers present in JS

## Preview checks (`vercel curl`)

- HTML HTTP 200; title Legacy Codex
- JS markers: `Compare moves with AI`, `Resume this step`, `See other options`, `Review project`, `Photos, camera or files`, `Talk live with Codex`
- Nested CSS bug `sd-step-tag .codex-header` absent
- `GET /api/analyze` and `GET /api/brief` → `{"configured":true}`
- Unauthenticated `POST /api/analyze` → `401`

## Codex review

Manual `@codex review` on tip `0440eb7` completed with no major findings.

## Flags / next

1. Owner-authenticated Economy “Review project” on mission c7539a25 still required to prove BR-008 (`9302c3a2…`) appears in `detail.sources` with no omission warning.
2. Do not promote the preview until merge + release authorization.
3. Notion record: https://app.notion.com/p/428330f7bc3b8183bca7f35d9eaf0d5f
