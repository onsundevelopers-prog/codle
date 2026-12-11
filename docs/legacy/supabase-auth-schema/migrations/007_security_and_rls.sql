-- 007_security_and_rls.sql
-- Codle hosted schema — Row Level Security and grants.
--
-- Model:
--   * Every customer table has RLS enabled and denies by default.
--   * Reads and writes are allowed only for rows owned by auth.uid().
--   * Secrets (GitHub token, AI keys) are never granted to client roles.
--   * The service role bypasses RLS and is used only by the trusted backend.
--   * No policy uses `using (true)`.
--
-- Safe to re-run: policies are dropped before they are created.

-- ---------------------------------------------------------------- profiles
alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Clients may change only their display name and picture. plan, email and
-- github_login stay server-managed.
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (name, picture) on table public.profiles to authenticated;

-- ------------------------------------------------------- user_preferences
alter table public.user_preferences enable row level security;

drop policy if exists user_preferences_select_own on public.user_preferences;
create policy user_preferences_select_own on public.user_preferences
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists user_preferences_insert_own on public.user_preferences;
create policy user_preferences_insert_own on public.user_preferences
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists user_preferences_update_own on public.user_preferences;
create policy user_preferences_update_own on public.user_preferences
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists user_preferences_delete_own on public.user_preferences;
create policy user_preferences_delete_own on public.user_preferences
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.user_preferences from anon;
grant select, insert, update, delete on table public.user_preferences to authenticated;

-- -------------------------------------------------------- account_settings
alter table public.account_settings enable row level security;

drop policy if exists account_settings_select_own on public.account_settings;
create policy account_settings_select_own on public.account_settings
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists account_settings_insert_own on public.account_settings;
create policy account_settings_insert_own on public.account_settings
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists account_settings_update_own on public.account_settings;
create policy account_settings_update_own on public.account_settings
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on table public.account_settings from anon;
grant select, insert, update on table public.account_settings to authenticated;

-- ------------------------------------------------------ github_connections
alter table public.github_connections enable row level security;

drop policy if exists github_connections_select_own on public.github_connections;
create policy github_connections_select_own on public.github_connections
  for select to authenticated
  using (user_id = (select auth.uid()));

-- No insert/update/delete policy: the backend writes with the service role.
-- token_ciphertext is outside the column grant, so the browser cannot read it
-- even for its own row.
revoke all on table public.github_connections from anon, authenticated;
grant select (user_id, github_id, login, scopes, token_expires_at, created_at, updated_at)
  on table public.github_connections to authenticated;

-- ---------------------------------------------------- connected_repositories
alter table public.connected_repositories enable row level security;

drop policy if exists connected_repositories_select_own on public.connected_repositories;
create policy connected_repositories_select_own on public.connected_repositories
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists connected_repositories_insert_own on public.connected_repositories;
create policy connected_repositories_insert_own on public.connected_repositories
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists connected_repositories_update_own on public.connected_repositories;
create policy connected_repositories_update_own on public.connected_repositories
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists connected_repositories_delete_own on public.connected_repositories;
create policy connected_repositories_delete_own on public.connected_repositories
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.connected_repositories from anon;
grant select, insert, update, delete on table public.connected_repositories to authenticated;

-- ---------------------------------------------------------------- projects
alter table public.projects enable row level security;

drop policy if exists projects_select_own on public.projects;
create policy projects_select_own on public.projects
  for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists projects_insert_own on public.projects;
create policy projects_insert_own on public.projects
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists projects_update_own on public.projects;
create policy projects_update_own on public.projects
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists projects_delete_own on public.projects;
create policy projects_delete_own on public.projects
  for delete to authenticated
  using (owner_id = (select auth.uid()));

revoke all on table public.projects from anon;
grant select, insert, update, delete on table public.projects to authenticated;

-- ------------------------------------------------------------------ scans
alter table public.scans enable row level security;

drop policy if exists scans_select_own on public.scans;
create policy scans_select_own on public.scans
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists scans_insert_own on public.scans;
create policy scans_insert_own on public.scans
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists scans_update_own on public.scans;
create policy scans_update_own on public.scans
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists scans_delete_own on public.scans;
create policy scans_delete_own on public.scans
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.scans from anon;
grant select, insert, update, delete on table public.scans to authenticated;

-- --------------------------------------------------------------- findings
alter table public.findings enable row level security;

drop policy if exists findings_select_own on public.findings;
create policy findings_select_own on public.findings
  for select to authenticated
  using (exists (
    select 1 from public.scans s
    where s.id = findings.scan_id and s.user_id = (select auth.uid())
  ));

drop policy if exists findings_update_own on public.findings;
create policy findings_update_own on public.findings
  for update to authenticated
  using (exists (
    select 1 from public.scans s
    where s.id = findings.scan_id and s.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.scans s
    where s.id = findings.scan_id and s.user_id = (select auth.uid())
  ));

-- Findings are created by the scanner (service role). Clients may change only
-- the status and resolved_at fields of their own findings.
revoke all on table public.findings from anon, authenticated;
grant select on table public.findings to authenticated;
grant update (status, resolved_at) on table public.findings to authenticated;

-- ----------------------------------------------------------- finding_events
alter table public.finding_events enable row level security;

drop policy if exists finding_events_select_own on public.finding_events;
create policy finding_events_select_own on public.finding_events
  for select to authenticated
  using (exists (
    select 1
    from public.findings f
    join public.scans s on s.id = f.scan_id
    where f.id = finding_events.finding_id and s.user_id = (select auth.uid())
  ));

drop policy if exists finding_events_insert_own on public.finding_events;
create policy finding_events_insert_own on public.finding_events
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.findings f
      join public.scans s on s.id = f.scan_id
      where f.id = finding_events.finding_id and s.user_id = (select auth.uid())
    )
    and (user_id is null or user_id = (select auth.uid()))
  );

revoke all on table public.finding_events from anon;
grant select, insert on table public.finding_events to authenticated;

-- --------------------------------------------------------- schema_scans etc.
alter table public.schema_scans enable row level security;

drop policy if exists schema_scans_select_own on public.schema_scans;
create policy schema_scans_select_own on public.schema_scans
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists schema_scans_delete_own on public.schema_scans;
create policy schema_scans_delete_own on public.schema_scans
  for delete to authenticated
  using (user_id = (select auth.uid()));

alter table public.schema_tables enable row level security;

drop policy if exists schema_tables_select_own on public.schema_tables;
create policy schema_tables_select_own on public.schema_tables
  for select to authenticated
  using (exists (
    select 1 from public.schema_scans ss
    where ss.id = schema_tables.scan_id and ss.user_id = (select auth.uid())
  ));

alter table public.schema_relationships enable row level security;

drop policy if exists schema_relationships_select_own on public.schema_relationships;
create policy schema_relationships_select_own on public.schema_relationships
  for select to authenticated
  using (exists (
    select 1 from public.schema_scans ss
    where ss.id = schema_relationships.scan_id and ss.user_id = (select auth.uid())
  ));

-- Schema rows are written by the scanner (service role) only.
revoke all on table public.schema_scans, public.schema_tables, public.schema_relationships
  from anon, authenticated;
grant select, delete on table public.schema_scans to authenticated;
grant select on table public.schema_tables to authenticated;
grant select on table public.schema_relationships to authenticated;

-- ------------------------------------------------------------- repair_attempts
alter table public.repair_attempts enable row level security;

drop policy if exists repair_attempts_select_own on public.repair_attempts;
create policy repair_attempts_select_own on public.repair_attempts
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists repair_attempts_insert_own on public.repair_attempts;
create policy repair_attempts_insert_own on public.repair_attempts
  for insert to authenticated
  with check (user_id = (select auth.uid()));

revoke all on table public.repair_attempts from anon;
grant select, insert on table public.repair_attempts to authenticated;

-- --------------------------------------------------------------- ai_settings
alter table public.ai_settings enable row level security;

drop policy if exists ai_settings_select_own on public.ai_settings;
create policy ai_settings_select_own on public.ai_settings
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Key material is written only by the backend with the service role.
-- The browser may see which providers exist, not the key.
revoke all on table public.ai_settings from anon, authenticated;
grant select (id, user_id, provider, model, base_url, key_hint, is_default,
              last_tested_at, last_test_ok, last_test_error, created_at, updated_at)
  on table public.ai_settings to authenticated;

-- ------------------------------------------------------------ usage_records
alter table public.usage_records enable row level security;

drop policy if exists usage_records_select_own on public.usage_records;
create policy usage_records_select_own on public.usage_records
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.usage_records from anon, authenticated;
grant select on table public.usage_records to authenticated;

-- ------------------------------------------------------------- audit_events
alter table public.audit_events enable row level security;

drop policy if exists audit_events_select_own on public.audit_events;
create policy audit_events_select_own on public.audit_events
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.audit_events from anon, authenticated;
grant select on table public.audit_events to authenticated;

-- ----------------------------------------------------------- background_jobs
alter table public.background_jobs enable row level security;

drop policy if exists background_jobs_select_own on public.background_jobs;
create policy background_jobs_select_own on public.background_jobs
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.background_jobs from anon, authenticated;
grant select on table public.background_jobs to authenticated;

-- -------------------------------------------------------------- oauth_states
-- No client access at all. The backend creates and consumes states with the
-- service role. RLS with no policy denies every row to anon and authenticated.
alter table public.oauth_states enable row level security;
revoke all on table public.oauth_states from anon, authenticated;

-- ------------------------------------------------------------ verification
-- Every customer table must have RLS enabled. This query must return no rows.
--   select c.relname
--   from pg_class c join pg_namespace n on n.oid = c.relnamespace
--   where n.nspname = 'public' and c.relkind = 'r'
--     and not c.relrowsecurity
--     and c.relname in (
--       'profiles','user_preferences','account_settings','github_connections',
--       'connected_repositories','oauth_states','projects','scans','findings',
--       'finding_events','repair_attempts','schema_scans','schema_tables',
--       'schema_relationships','ai_settings','usage_records','audit_events',
--       'background_jobs'
--     );
