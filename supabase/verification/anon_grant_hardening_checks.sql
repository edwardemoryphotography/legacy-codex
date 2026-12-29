-- Run after 20261229130000_revoke_leftover_anon_grants.sql (foundry-console).
-- Expected: anon has no write/truncate on listed tables; document_links is
-- SELECT-only for anon/authenticated; evidence policies exclude null mission_id.

-- 1. anon must not hold write-style privileges on Mission/Territory tables.
select table_name, privilege_type
from information_schema.role_table_grants
where grantee = 'anon'
  and table_schema = 'public'
  and table_name in (
    'missions', 'mission_events', 'nd_biometric_trends', 'nd_codex_bookmarks',
    'territory_events', 'territory_links', 'territory_nodes', 'territory_state'
  )
  and privilege_type in (
    'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'
  );
-- expect: zero rows

-- 2. document_links: clients keep SELECT only.
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'document_links'
  and grantee in ('anon', 'authenticated')
order by grantee, privilege_type;
-- expect: SELECT only (two grantees)

-- 3. evidence_snapshots policies must not mention mission_id is null reads.
select policyname, cmd, qual::text as using_expr, with_check::text
from pg_policies
where schemaname = 'public'
  and tablename = 'evidence_snapshots'
order by policyname;
-- expect: no "mission_id IS NULL" in using_expr or with_check