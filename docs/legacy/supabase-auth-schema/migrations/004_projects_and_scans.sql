-- 004_projects_and_scans.sql
-- Codle hosted schema — projects, repository scans and SQL schema scans.
--
-- Mirrors the local SQLite tables `scans`, `schema_scans`, `schema_tables` and
-- `schema_relationships`, and adds `projects` as the grouping layer.
--
-- Status values match backend/app/store.py and backend/app/github.py:
-- scans = running | complete | failed (queued and cancelled are reserved for jobs).
-- Schema scan sources match backend/app/routers/schema.py: sql | github_sql.
--
-- Safe to re-run.

-- 1. Projects group scans by product or client workspace.
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  slug text,
  description text,
  repo_full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_name_len check (char_length(name) between 1 and 120),
  constraint projects_owner_name_unique unique (owner_id, name)
);

comment on table public.projects is
  'User-owned workspace that groups repository scans.';

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- 2. Repository scans. One row per scan run.
create table if not exists public.scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  owner text not null,
  repo text not null,
  ref text,
  source text not null default 'github_api'
    check (source in ('github_api', 'github_archive', 'local', 'manual')),
  status text not null default 'running'
    check (status in ('queued', 'running', 'complete', 'failed', 'cancelled')),
  file_count integer not null default 0 check (file_count >= 0),
  finding_count integer not null default 0 check (finding_count >= 0),
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint scans_owner_len check (char_length(owner) between 1 and 100),
  constraint scans_repo_len check (char_length(repo) between 1 and 100),
  constraint scans_finish_after_start check (finished_at is null or finished_at >= started_at)
);

comment on table public.scans is
  'A repository scan. findings rows cascade on delete.';

-- 3. Schema scans (parsed DDL or live catalog later).
create table if not exists public.schema_scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  owner text not null default '',
  repo text not null default '',
  ref text,
  source text not null default 'sql'
    check (source in ('sql', 'github_sql', 'postgres_catalog')),
  status text not null default 'complete'
    check (status in ('running', 'complete', 'failed', 'cancelled')),
  table_count integer not null default 0 check (table_count >= 0),
  relationship_count integer not null default 0 check (relationship_count >= 0),
  warnings jsonb not null default '[]'::jsonb,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint schema_scans_warnings_array check (jsonb_typeof(warnings) = 'array'),
  constraint schema_scans_finish_after_start check (finished_at is null or finished_at >= started_at)
);

comment on table public.schema_scans is
  'A discovered database schema, from DDL or a read-only catalog read.';

-- 4. Tables found inside a schema scan.
create table if not exists public.schema_tables (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.schema_scans (id) on delete cascade,
  schema_name text not null default 'public',
  table_name text not null,
  primary_key jsonb not null default '[]'::jsonb,
  columns jsonb not null default '[]'::jsonb,
  foreign_keys jsonb not null default '[]'::jsonb,
  indexes jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint schema_tables_unique unique (scan_id, schema_name, table_name),
  constraint schema_tables_pk_array check (jsonb_typeof(primary_key) = 'array'),
  constraint schema_tables_columns_array check (jsonb_typeof(columns) = 'array'),
  constraint schema_tables_fk_array check (jsonb_typeof(foreign_keys) = 'array'),
  constraint schema_tables_indexes_array check (jsonb_typeof(indexes) = 'array')
);

comment on table public.schema_tables is
  'One table per schema scan, with columns, keys and indexes as JSON.';

-- 5. Foreign-key relationships found inside a schema scan.
create table if not exists public.schema_relationships (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.schema_scans (id) on delete cascade,
  from_schema text not null default 'public',
  from_table text not null,
  from_column text not null,
  to_schema text not null default 'public',
  to_table text not null,
  to_column text not null,
  constraint_name text not null default '',
  created_at timestamptz not null default now(),
  constraint schema_relationships_unique unique (
    scan_id, from_schema, from_table, from_column, to_schema, to_table, to_column
  )
);

comment on table public.schema_relationships is
  'Foreign-key edges used to answer table questions with real references.';
