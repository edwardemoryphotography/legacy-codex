-- Forward-only hardening for foundry-console (pkydkbuodikttfeawqsw).
-- Live verification (2026-12-26): public tables have RLS, but legacy table and
-- default grants still exposed the anon Postgres role to writes the browser
-- client never uses. Anonymous visitors sign in via Supabase Auth and operate
-- as the authenticated role (see src/lib/supabase/missionSession.ts).

-- ─── document_links: read-only for clients ───────────────────────────────
revoke insert, update, delete, truncate, references, trigger
  on table public.document_links from anon, authenticated;
grant select on table public.document_links to anon, authenticated;

-- ─── eight Mission/Territory tables: drop anon writes only ───────────────
revoke insert, update, delete, truncate, references, trigger
  on table public.missions from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.mission_events from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.nd_biometric_trends from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.nd_codex_bookmarks from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.territory_events from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.territory_links from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.territory_nodes from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.territory_state from anon;

-- ─── default privileges: stop auto-granting anon on new tables ───────────
alter default privileges for role postgres in schema public
  revoke all on tables from anon;

-- ─── evidence_snapshots: require a mission the caller owns ─────────────
drop policy if exists "evidence_snapshots authenticated read" on public.evidence_snapshots;
create policy "evidence_snapshots authenticated read" on public.evidence_snapshots
  for select
  to authenticated
  using (
    exists (
      select 1 from public.missions
      where missions.id = evidence_snapshots.mission_id
        and missions.user_id = auth.uid()
    )
  );

drop policy if exists "evidence_snapshots owner update" on public.evidence_snapshots;
create policy "evidence_snapshots owner update" on public.evidence_snapshots
  for update
  to authenticated
  using (
    exists (
      select 1 from public.missions
      where missions.id = evidence_snapshots.mission_id
        and missions.user_id = auth.uid()
    )
  )
  with check (
    mission_id is not null
    and exists (
      select 1 from public.missions
      where missions.id = evidence_snapshots.mission_id
        and missions.user_id = auth.uid()
    )
  );