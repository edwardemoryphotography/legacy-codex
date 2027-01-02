# Deploy verification — December 24, 2026 (working interface + #267 Live)

**Checked:** 2026-12-24 · UTC  
**Request:** Resolve and give back working deployed interface, then update Notion.  
**Trigger context:** PR comment `@codex review` on open [#259](https://github.com/edwardemoryphotography/legacy-codex/pull/259) (docs-only; not merged here).

## Production (working interface)

| Field | Value |
| --- | --- |
| Canonical URL | https://legacy-codex.vercel.app |
| Vercel project | **frontend** (not `legacy-codex`) |
| Deployment | `dpl_BNaJek4nH7AzrhGX8LkMXDRMhUFV` |
| Hostname | `frontend-fw2vvu52w-edwardemoryphotographys-projects.vercel.app` |
| Status | **Ready** · Production (Current) |
| Git | `b1bb37b` — [#267](https://github.com/edwardemoryphotography/legacy-codex/pull/267) *Lead Home with the current Strategic Delta and bring back one-turn v23 controls* |
| Created | 2026-12-23 23:59:57 UTC (aligned with #267 merge) |

GitHub deployment: Production – frontend · sha `b1bb37b`. Status context `Vercel – frontend` → success targeting this deployment id.

## Ladder

| Stage | Result |
| --- | --- |
| Merged | ✓ — #267 merged to `main` @ `b1bb37b` |
| Deployed | ✓ — frontend production Ready `dpl_BNaJek4n…` → legacy-codex.vercel.app |
| Runtime Verified | ✓ — see markers below (`vercel curl` against production alias) |
| DEVICE-VERIFIED / OWNER-ACCEPTED | **MISSING** — physical iPhone / signed-in owner path not exercised in this run |
| Live | ✓ — production shell Live on #267 |

## Runtime markers (production alias)

Fetched via `npx vercel curl / --deployment https://legacy-codex.vercel.app`, then immutable CSS/JS chunks under `/_next/static/immutable/chunks/`.

| Marker | Evidence |
| --- | --- |
| Title / shell | `<title>Legacy Codex</title>`; `codex-shell` Home |
| Living Aurora | Present in HTML bootstrap + JS |
| Talk live with Codex | Present in SSR HTML + JS |
| Try an example (#267) | Present in SSR tools menu + JS |
| Memory / Router / Inhibition (#267) | Present in JS (`data-operation`, labels) |
| Strategic Delta lead | `deltaLead` CSS + Strategic Delta strings in JS |
| Quick-row 24×24 icons | CSS `grid-template-columns:24px…`; svg `width:24px;height:24px` |
| Fresh-home overflow | LightningCSS two-value `overflow:hidden auto` on `[data-fresh-home=true]` |
| `/api/analyze` | HTTP 401 JSON `Sign in to use model-assisted candidates.` (configured) |
| `/api/brief` | HTTP 401 JSON `Sign in to use model-assisted candidates.` (configured) |

**Note:** The older owner heading “What’s on your mind?” is no longer the Live composer signal after #267; the working shell now leads with Strategic Delta / one-turn Memory·Router·Inhibition and **Try an example**. SSR visitor HTML still shows the access gate (“Checking account access…”).

## Open docs tip (#259)

[#259](https://github.com/edwardemoryphotography/legacy-codex/pull/259) remains open (docs: what the Codex review status cannot stop). It does not change the Live shell. Prior Dec 22 tip Ready / Codex usage-limit failure notes remain historical relative to this #267 production SHA. Do not merge #259 from this automation without Eddie’s written OK or a completed re-review (AGENTS.md Rule 5).

## Verdict

**SHIP WITH FLAGS** — working production interface is **Live** at https://legacy-codex.vercel.app on #267 / `b1bb37b` / `dpl_BNaJek4nH7AzrhGX8LkMXDRMhUFV`. DEVICE-VERIFIED / OWNER-ACCEPTED remain open. #259 is unrelated docs and stays open.
