# Codle Database Schema

## Hosted schema (PostgreSQL)

The canonical schema is `backend/app/schema_postgres.py` (`SCHEMA_VERSION = 3`):
fourteen tables including `schema_migrations`, owner foreign keys, indexes, and
Row Level Security enabled with no policy. The API applies it on first use and
re-applies the idempotent statements when the stored version is older. To apply or inspect it by hand:

```bash
backend/.venv/bin/python -m app.schema_postgres | psql "$CODLE_DATABASE_URL"
```

The schema was applied by `backend/test_postgres_backend.py` to a throwaway
local PostgreSQL server, including a version 3 upgrade, workspace storage
round-trip, and a non-owner role that reads zero rows and cannot insert. It has
**not** been applied to a hosted Supabase project.

The older eight-file Supabase-Auth schema is not used and was removed from the
tree (see `docs/legacy/supabase-auth-schema/README.md`). Do not apply it to the
Codle database.

## Current local implementation: SQLite

The local backend uses SQLite at `CODLE_DB_PATH` (default
`backend/data/codle.db`). Foreign keys are enabled on every connection. The
database is initialized from `backend/app/store.py`.

| Table | Purpose | Key relationships |
| --- | --- | --- |
| `users` | Codle identity, name, picture and plan | Parent of connections and scans |
| `github_connections` | Encrypted GitHub grant and login | `user_id -> users.id`, cascade delete |
| `oauth_states` | One-time GitHub OAuth state | No user reference |
| `scans` | Repository scan record and coverage | `user_id -> users.id`, cascade delete |
| `findings` | Evidence-backed issue rows | `scan_id -> scans.id`, cascade delete |
| `schema_scans` | SQL schema scan record | `user_id -> users.id`, cascade delete |
| `schema_tables` | Tables and columns from DDL | `scan_id -> schema_scans.id`, cascade delete |
| `schema_relationships` | Foreign-key relationships | `scan_id -> schema_scans.id`, cascade delete |
| `repo_graphs` | Static repository graph per scan (files, imports, routes, env names, services, tables, issues, findings) | `scan_id -> scans.id`, cascade delete |
| `workspaces` | Visual map document, graph copy, version and source metadata | `user_id -> users.id`, cascade delete; optional `scan_id -> scans.id` |
| `workspace_snapshots` | Initial, rescan and proposal-apply snapshots | `workspace_id -> workspaces.id`, cascade delete |
| `workspace_proposals` | Proposal status, plan, impact analysis, risks and diffs | `workspace_id -> workspaces.id`, cascade delete |

Schema version 3 adds the four workspace tables above and `plan_json` on
`workspace_proposals`. SQLite backfills missing finding-detail columns on open;
PostgreSQL re-runs the idempotent DDL list when `schema_migrations` lacks the
current version.

### Constraints and indexes

- Primary keys are text UUIDs.
- `PRAGMA foreign_keys = ON`.
- `idx_scans_user` on `scans(user_id, started_at)`.
- `idx_findings_scan` on `findings(scan_id, severity, line)`.
- `idx_schema_scans_user` on `schema_scans(user_id, started_at)`.
- `idx_schema_tables_scan` on `schema_tables(scan_id, schema_name, table_name)`.
- `idx_workspaces_user_updated` on `workspaces(user_id, updated_at DESC)`.
- `idx_workspace_snapshots_workspace` and `idx_workspace_proposals_workspace`.
- Workspace updates check `user_id` and `version` in one statement, so stale tabs get a version conflict instead of overwriting.
- GitHub connection tokens are encrypted before insert.
- Scan detail queries always include the owner user ID.

## Hosted PostgreSQL target (not applied)

The intended hosted schema keeps the same ownership rules and adds the
commercial and operational records the local slice does not have.

```sql
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null default '',
  picture text,
  plan text not null default 'free' check (plan in ('free','pro','team','enterprise')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table github_connections (
  user_id uuid primary key references profiles(id) on delete cascade,
  github_id bigint not null,
  login text not null,
  token_ciphertext text not null,
  scopes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  owner text not null,
  repo text not null,
  ref text,
  source text not null,
  status text not null check (status in ('queued','running','complete','failed','cancelled')),
  file_count integer not null default 0,
  finding_count integer not null default 0,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create table findings (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references scans(id) on delete cascade,
  rule_id text not null,
  severity text not null,
  title text not null,
  message text not null,
  file_path text not null,
  line integer not null check (line >= 1),
  evidence text not null,
  explanation text not null,
  suggested_fix text,
  confidence numeric not null default 0.5
);

create table schema_scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  owner text not null,
  repo text not null,
  ref text,
  source text not null,
  status text not null,
  table_count integer not null default 0,
  relationship_count integer not null default 0,
  warnings jsonb not null default '[]',
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create table schema_tables (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references schema_scans(id) on delete cascade,
  schema_name text not null,
  table_name text not null,
  primary_key jsonb not null default '[]',
  columns jsonb not null default '[]',
  foreign_keys jsonb not null default '[]',
  indexes jsonb not null default '[]',
  unique (scan_id, schema_name, table_name)
);

create table schema_relationships (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references schema_scans(id) on delete cascade,
  from_schema text not null default 'public',
  from_table text not null,
  from_column text not null,
  to_schema text not null default 'public',
  to_table text not null,
  to_column text not null,
  constraint_name text not null default ''
);
```

Additional target tables: `suggestions`, `database_connections`, `user_settings`,
`usage_records`, `subscription_records`, `teams`, `team_members` and
`audit_events`.

## RLS target

Every customer table needs RLS enabled. The base policy is:

```sql
alter table scans enable row level security;
create policy "owner reads scans" on scans
  for select using (auth.uid() = user_id);
create policy "owner inserts scans" on scans
  for insert with check (auth.uid() = user_id);
```

Findings must use an `exists` check against the parent scan. Schema tables and
relationships must use `exists` against the parent schema scan. Team access must
use a membership table, not a client-supplied team ID. Service-role operations
must stay in a trusted server environment and must verify the caller first.

## Migration policy

1. Add migrations in order; never edit an applied migration.
2. Create indexes and foreign keys in the same migration as the table.
3. Test two users for every new query path.
4. Run RLS tests against a disposable database.
5. Back up before destructive changes.

## Current limitations

- No live Codle Supabase project is configured; the migrations are written and
  tested locally only.
- The backend still uses SQLite. It does not read or write the Supabase schema
  yet, and the hosted ids (`auth.users` uuid) differ from the local text ids.
- SQLite is single-node and not suitable for multi-tenant hosting.
- Scan jobs are not queued.
- No retention or deletion job exists beyond account cascade deletion.
