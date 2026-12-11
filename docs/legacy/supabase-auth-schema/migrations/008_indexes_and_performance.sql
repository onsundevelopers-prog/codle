-- 008_indexes_and_performance.sql
-- Codle hosted schema — indexes for the queries the product actually runs.
--
-- Every index matches a real lookup: scan history, findings by scan, schema
-- table search, repository selection, AI settings and job claiming.
--
-- Safe to re-run.

-- Profiles
create index if not exists idx_profiles_email
  on public.profiles (lower(email));

-- Repositories
create index if not exists idx_connected_repositories_user_selected
  on public.connected_repositories (user_id, is_selected);

-- Scan history (store.list_scans: where user_id order by started_at desc)
create index if not exists idx_scans_user_started
  on public.scans (user_id, started_at desc);

create index if not exists idx_scans_project
  on public.scans (project_id, started_at desc);

-- Active work: the queue view reads only unfinished scans.
create index if not exists idx_scans_unfinished
  on public.scans (user_id, status)
  where status in ('queued', 'running');

-- Findings by scan (store.get_scan: order by file_path, line, column)
create index if not exists idx_findings_scan_path
  on public.findings (scan_id, file_path, line, column_number);

create index if not exists idx_findings_scan_severity
  on public.findings (scan_id, severity, line);

create index if not exists idx_findings_scan_status
  on public.findings (scan_id, status);

create index if not exists idx_findings_fingerprint
  on public.findings (fingerprint);

-- Schema scans (store.list_schema_scans)
create index if not exists idx_schema_scans_user_started
  on public.schema_scans (user_id, started_at desc);

-- Schema table search (find_tables reads all tables of one scan)
create index if not exists idx_schema_tables_scan_name
  on public.schema_tables (scan_id, schema_name, table_name);

create index if not exists idx_schema_relationships_scan
  on public.schema_relationships (scan_id, from_table, from_column);

-- AI settings: at most one default provider per user.
create index if not exists idx_ai_settings_user
  on public.ai_settings (user_id);

create unique index if not exists idx_ai_settings_one_default
  on public.ai_settings (user_id)
  where is_default;

-- Audit trail
create index if not exists idx_audit_events_user_created
  on public.audit_events (user_id, created_at desc);

create index if not exists idx_audit_events_action
  on public.audit_events (action, created_at desc);

-- Job claiming: oldest due job first.
create index if not exists idx_background_jobs_due
  on public.background_jobs (status, scheduled_at)
  where status = 'queued';

create index if not exists idx_background_jobs_user
  on public.background_jobs (user_id, created_at desc);
