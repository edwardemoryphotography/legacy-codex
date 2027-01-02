# Deploy verification — December 22, 2026 (working interface + #259 tip)

Working deployed interface confirmed Live on production. Open PR [#259](https://github.com/edwardemoryphotography/legacy-codex/pull/259) is docs-only (Codex review-gate limits record). Its tip preview is Ready; the `codex-review` status on exact head `1359965` is **failed** because Codex usage limits blocked the review twice — not because of a code finding.

## Tip / production

- Production Ready: `dpl_AWhJGPsLpTTJcy1HMi3X2j4LQS92` · commit `820fb27` (#257) · [legacy-codex.vercel.app](https://legacy-codex.vercel.app)
- Vercel project: **`frontend`** (not `legacy-codex`)
- #259 tip Ready: `dpl_5e5xBHAuq6QPGJk2JJZL8hA1TUzU` · commit `1359965` · branch `docs/codex-review-gate-limits`
- Stable review alias: [codex-gate-limits-preview-legacy-codex.vercel.app](https://codex-gate-limits-preview-legacy-codex.vercel.app) → tip Ready
- Git branch alias: [frontend-git-docs-codex-be3d84-edwardemoryphotographys-projects.vercel.app](https://frontend-git-docs-codex-be3d84-edwardemoryphotographys-projects.vercel.app)
- Codex on exact head `1359965`: **failed** (usage limits; connector asked for upgrade/credits). No findings published. Re-request `@codex review` after credits, or merge with Eddie’s written OK past Codex per AGENTS.md Rule 5.
- CI on tip: `verify` success, `status` success, Vercel frontend Ready
- Status docs tip branch: `cursor/interface-deployment-and-notion-24ad`

## Ladder

- **Merged ✓ (shell)** — production carries #257 (`820fb27`); #255/#258 CI gate work is already on `main`; #259 remains open (docs tip)
- **Deployed ✓ (production)** — `frontend` Ready `dpl_AWhJGPsLpTTJcy1HMi3X2j4LQS92` → [legacy-codex.vercel.app](https://legacy-codex.vercel.app)
- **Deployed ✓ (review alias)** — Ready `dpl_5e5xBHAuq6QPGJk2JJZL8hA1TUzU` → [codex-gate-limits-preview-legacy-codex.vercel.app](https://codex-gate-limits-preview-legacy-codex.vercel.app)
- **Runtime Verified ✓** — production HTML 200; Living Aurora; Talk live; curly What’s on your mind?; quick-row SVG `width/height:24px`; fresh-stage `overflow:hidden auto`; `/api/analyze` and `/api/brief` GET `{configured:true}`
- **DEVICE-VERIFIED / OWNER-ACCEPTED** — [MISSING]
- **Live ✓** — production working interface Live on #257; #259 tip is docs-only and does not change the Live shell

## Checks run

| Check | Result |
| --- | --- |
| Production HTML / CSS / JS markers | Living Aurora, Talk live, curly What’s on your mind?, 24×24 quick-row icons, `overflow:hidden auto` |
| Production `/api/analyze` + `/api/brief` GET | `{configured:true}` |
| #259 tip Ready + review alias | `dpl_5e5xBHAuq6QPGJk2JJZL8hA1TUzU` aliased |
| Codex review on `1359965` | failed — usage limits (not code findings) |
| Physical iPhone acceptance | [MISSING] |

## Context for #259

#259 documents what the `codex-review` status cannot stop (workflow editable on the PR branch; forks/conflicted PRs/missing trigger not re-checked on draft↔ready). The automation tip here does not merge #259: Rule 5 still requires a finished Codex review on the exact head, or Eddie’s written OK when Codex is down.

## Verdict

**SHIP WITH FLAGS** — working production interface is Live on #257; #259 tip Ready but Codex-blocked by usage limits; owner iPhone acceptance still open; do not treat this status tip or the #259 Preview as a merge authorization for #259.
