# Supabase architecture

Status: **live project inspected; it is not a Codle project. No schema was applied.** Date: 2026-12-09.

## Why this is blocked

The project settings contain a Supabase URL and keys, but they open a live stock/classroom application. Its public schema has 21 tables such as `orders`, `holdings`, `classrooms` and `executions`. It has no `scans`, `findings` or `projects` tables. Auth has 12 email users and no GitHub/Google provider. Storage has 0 buckets.

No Codle table, row, policy, bucket or function was changed. The correct Codle Supabase project URL and service key are still missing. The local backend now uses SQLite for durable development data; that is not a production Supabase replacement.

## Proposed Codle schema

The design below is **not applied**. Do not apply it to the stock project.

Do not apply the schema below to an existing project before these steps:

1. Read the existing schema and migration history.
2. Export a backup.
3. Identify table-name and policy conflicts.
4. Test the migration on a separate branch or project.
5. Review the RLS policies with two separate test users.

## Design rules

- Supabase Auth owns identity. Do not create a second password table.
- Every customer-owned row has an owner or a project that has an owner.
- Row Level Security is enabled on every customer table. It is never disabled to make a feature work.
- The service-role key stays on the server. It is never sent to the browser, Electron renderer, preload script or CLI.
- Source code is not stored by default. Findings store location and rule data, not the whole file.
- BYOK keys are never stored in Supabase. Only non-secret provider metadata may be stored.
- Deletes cascade from the owner row where the product meaning is clear. Audit records have a separate retention rule.

## Proposed tables

These are design proposals, not applied migrations.

### `public.profiles`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key, references `auth.users(id)` on delete cascade |
| `display_name` | `text` | Optional |
| `avatar_url` | `text` | Optional |
| `created_at` | `timestamptz` | Default `now()` |
| `updated_at` | `timestamptz` | Default `now()` |

### `public.projects`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `owner_id` | `uuid` | References `auth.users(id)` on delete cascade |
| `name` | `text` | User-visible name |
| `root_label` | `text` | Optional display label, not a local absolute path |
| `created_at` | `timestamptz` | Default `now()` |
| `archived_at` | `timestamptz` | Null when active |

Index: `(owner_id, created_at desc)`.

### `public.repository_connections`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `project_id` | `uuid` | References `projects(id)` on delete cascade |
| `provider` | `text` | Check `github` |
| `repository_id` | `text` | Provider ID, not a token |
| `owner_login` | `text` | Repository owner |
| `repository_name` | `text` | Repository name |
| `installation_id` | `text` | GitHub App installation reference |
| `default_branch` | `text` | Optional |
| `authorized_at` | `timestamptz` | When the user granted access |

No access token is stored in this table. Installation tokens belong on the server with a short lifetime.

Unique: `(project_id, provider, repository_id)`.

### `public.scans`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `project_id` | `uuid` | References `projects(id)` on delete cascade |
| `owner_id` | `uuid` | References `auth.users(id)` on delete cascade |
| `status` | `text` | Check `queued`, `running`, `complete`, `failed`, `cancelled` |
| `engine_version` | `text` | Analysis version |
| `file_count` | `integer` | Scanned files |
| `skipped_count` | `integer` | Skipped files |
| `error_count` | `integer` | Files that failed analysis |
| `started_at` | `timestamptz` | Default `now()` |
| `finished_at` | `timestamptz` | Null until complete |

Indexes: `(project_id, started_at desc)`, `(owner_id, started_at desc)`.

### `public.findings`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `scan_id` | `uuid` | References `scans(id)` on delete cascade |
| `rule_id` | `text` | Stable rule identifier |
| `severity` | `text` | Check `critical`, `warning`, `suggestion`, `opportunity`, `vibe` |
| `title` | `text` | Short title |
| `message` | `text` | Explanation |
| `file_path` | `text` | Relative path |
| `line` | `integer` | Positive |
| `column_number` | `integer` | Nullable |
| `end_line` | `integer` | Nullable |
| `end_column` | `integer` | Nullable |
| `fingerprint` | `text` | Hash of rule, path and location |
| `created_at` | `timestamptz` | Default `now()` |

Unique: `(scan_id, fingerprint)`. This prevents duplicate findings from retries.

Index: `(scan_id, severity, line)`.

### `public.repairs`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `finding_id` | `uuid` | References `findings(id)` on delete cascade |
| `owner_id` | `uuid` | References `auth.users(id)` on delete cascade |
| `status` | `text` | Check `previewed`, `applied`, `refused`, `failed`, `rolled_back` |
| `strategy` | `text` | Check `line`, `span` |
| `patch_hash` | `text` | Hash of the patch, not the source |
| `verified` | `boolean` | Backend verification result |
| `backup_ref` | `text` | Optional local or encrypted backup reference |
| `error` | `text` | Optional safe error |
| `created_at` | `timestamptz` | Default `now()` |
| `applied_at` | `timestamptz` | Nullable |

Do not store a plaintext backup of customer source in a shared bucket.

### `public.usage_events`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `owner_id` | `uuid` | References `auth.users(id)` on delete cascade |
| `project_id` | `uuid` | Nullable, references `projects(id)` on delete set null |
| `kind` | `text` | Check `scan`, `repair`, `ai_explanation` |
| `quantity` | `integer` | Non-negative; no source content |
| `occurred_at` | `timestamptz` | Default `now()` |

### `public.byok_configs`

This table stores metadata only. It never stores a key.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `owner_id` | `uuid` | References `auth.users(id)` on delete cascade |
| `provider` | `text` | Check `xai` |
| `model` | `text` | Non-secret model name |
| `key_fingerprint` | `text` | One-way fingerprint for support, never the key |
| `storage` | `text` | Check `desktop_os` |
| `created_at` | `timestamptz` | Default `now()` |
| `updated_at` | `timestamptz` | Default `now()` |

Unique: `(owner_id, provider)`.

### `public.audit_events`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `actor_id` | `uuid` | Nullable for system events |
| `action` | `text` | For example `scan.started`, `repair.applied` |
| `resource_type` | `text` | Table or service |
| `resource_id` | `uuid` | Nullable |
| `metadata` | `jsonb` | No secrets and no source |
| `created_at` | `timestamptz` | Default `now()` |

### `public.settings`

| Column | Type | Notes |
| --- | --- | --- |
| `owner_id` | `uuid` | Primary key, references `auth.users(id)` on delete cascade |
| `preferences` | `jsonb` | Non-secret UI preferences |
| `updated_at` | `timestamptz` | Default `now()` |

## Row Level Security

Enable RLS on every table above. The service role bypasses RLS, so it must not be used from a customer client.

Proposed policy pattern:

```sql
-- Example only; inspect the existing project before applying.
alter table public.projects enable row level security;

create policy projects_select_own
  on public.projects for select
  using (owner_id = auth.uid());

create policy projects_insert_own
  on public.projects for insert
  with check (owner_id = auth.uid());

create policy projects_update_own
  on public.projects for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy projects_delete_own
  on public.projects for delete
  using (owner_id = auth.uid());
```

For child tables, check ownership through the parent:

```sql
create policy scans_select_own
  on public.scans for select
  using (owner_id = auth.uid());

create policy findings_select_own
  on public.findings for select
  using (
    exists (
      select 1 from public.scans s
      where s.id = findings.scan_id and s.owner_id = auth.uid()
    )
  );
```

Rules:

- `anon` has no access to projects, scans, findings, repairs, usage or BYOK metadata.
- A user can read and write only rows where `owner_id = auth.uid()` or the parent project is theirs.
- `audit_events` inserts come from the server. Customer select is limited to their own actor rows, if exposed at all.
- Test with two users. A query that returns another user's row is a release blocker.

## Auth

The intended providers are GitHub and Google through Supabase Auth.

Required configuration, after credentials are available:

- Site URL and redirect allowlist for the website and desktop callback.
- GitHub OAuth client ID and secret, or a GitHub App with minimum scopes.
- Google OAuth client ID and secret.
- Email recovery template and redirect URL.
- Session persistence on the desktop using the OS-protected store, not a renderer-readable token.
- Account linking rules that do not silently merge two different email identities.

The CLI must use a device or PKCE flow. It must not ask the user to paste a password or a Supabase service key.

## Migrations and backups

Planned migration files, to be created only after inspection:

1. `profiles` and trigger for new auth users.
2. `projects` and `repository_connections`.
3. `scans` and `findings`.
4. `repairs` and `usage_events`.
5. `byok_configs`, `audit_events` and `settings`.
6. RLS policies, indexes and grants.

Production procedure:

1. Run `supabase migration list` against the existing project.
2. Export a logical backup.
3. Create the migration on a branch project.
4. Apply and run two-user RLS tests.
5. Apply to production during a change window.
6. Keep the backup until the new schema is verified.

## Required tests before hosted release

- Two users cannot read or write each other's projects, scans, findings, repairs or usage.
- An anonymous request gets no customer rows.
- A deleted user loses access and their owned rows follow the documented retention rule.
- A deleted project cascades to scans and findings, and repair metadata follows the chosen rule.
- The service-role key is absent from the web bundle, Electron renderer and CLI package.
- A scan retry does not create duplicate findings.
- A failed repair cannot delete the original finding.

## Open blockers

| Item | Missing input |
| --- | --- |
| Project inspection | A Codle Supabase project URL and service key; the current project is a stock/classroom app |
| Migration apply | A Codle project, `SUPABASE_DB_URL` and a reviewed migration |
| Auth provider setup | Correct Codle Supabase project and GitHub/Google provider configuration |
| Live RLS test | Two test users and a non-production Codle project |
| Backup verification | Database access and a restore target |
