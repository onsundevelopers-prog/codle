#!/usr/bin/env python3
"""Apply the Codle Supabase migrations to a temporary local PostgreSQL and run
the two-user RLS test.

This is a local verification harness. It starts a throwaway PostgreSQL server
(`pgserver` ships the binaries), creates the small parts of Supabase that the
schema depends on (`auth.users`, `auth.uid()`, and the `anon`, `authenticated`
and `service_role` roles), then runs these files in order:

    supabase/migrations/001 ... 008
    supabase/seed.sql
    supabase/tests/rls_test.sql

It never touches a real Supabase project.

Setup (once, in the backend virtualenv):

    backend/.venv/bin/pip install pgserver psycopg[binary]

Run:

    backend/.venv/bin/python supabase/tests/run_local_pg.py

Exit code 0 means every migration applied, the seed was skipped safely, all
18 tables exist, every table has RLS, and the two-user assertions passed.
"""

from __future__ import annotations

import pathlib
import sys
import tempfile

import pgserver

ROOT = pathlib.Path(__file__).resolve().parents[2]
MIGRATIONS = sorted((ROOT / "supabase" / "migrations").glob("*.sql"))
SEED = ROOT / "supabase" / "seed.sql"
RLS_TEST = ROOT / "supabase" / "tests" / "rls_test.sql"

EXPECTED_TABLES = {
    "profiles",
    "user_preferences",
    "account_settings",
    "github_connections",
    "connected_repositories",
    "oauth_states",
    "projects",
    "scans",
    "findings",
    "finding_events",
    "repair_attempts",
    "schema_scans",
    "schema_tables",
    "schema_relationships",
    "ai_settings",
    "usage_records",
    "audit_events",
    "background_jobs",
}

SUPABASE_STUBS = """
create schema if not exists auth;

create table if not exists auth.users (
  instance_id uuid,
  id uuid primary key,
  aud varchar(255),
  role varchar(255),
  email varchar(255),
  email_confirmed_at timestamptz,
  raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid;
$$;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end
$$;

grant usage on schema auth to public;
grant execute on function auth.uid() to public;
"""

RLS_DISABLED_QUERY = """
select c.relname
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and not c.relrowsecurity
  and c.relname = any(%s)
order by c.relname;
"""

TABLES_QUERY = """
select table_name
from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE'
order by table_name;
"""


def run(conn, path: pathlib.Path) -> None:
    conn.execute(path.read_text())  # type: ignore[arg-type]


def main() -> int:
    if not MIGRATIONS:
        print("FAIL: no migrations found")
        return 1

    data = tempfile.mkdtemp(prefix="codle-pg-")
    server = pgserver.get_server(data, cleanup_mode="delete")
    try:
        import psycopg

        conn = psycopg.connect(server.get_uri(), autocommit=True)

        conn.execute(SUPABASE_STUBS)
        print("OK   Supabase stubs (auth.users, auth.uid, roles)")

        for path in MIGRATIONS:
            conn.execute(path.read_text())
            print(f"OK   {path.relative_to(ROOT)}")

        conn.execute(SEED.read_text())
        print(f"OK   {SEED.relative_to(ROOT)} (skips without an auth user)")

        tables = [row[0] for row in conn.execute(TABLES_QUERY).fetchall()]
        missing = EXPECTED_TABLES - set(tables)
        extra = set(tables) - EXPECTED_TABLES
        if missing or extra:
            print(f"FAIL table set: missing={sorted(missing)} extra={sorted(extra)}")
            return 1
        print(f"OK   {len(tables)} tables created")

        disabled = conn.execute(
            RLS_DISABLED_QUERY, (sorted(EXPECTED_TABLES),)
        ).fetchall()
        if disabled:
            print(f"FAIL RLS disabled on: {[r[0] for r in disabled]}")
            return 1
        print("OK   RLS enabled on all 18 tables")

        conn.execute(RLS_TEST.read_text())
        print("OK   two-user RLS test passed")

        policies = conn.execute(
            "select count(*) from pg_policies where schemaname = 'public'"
        ).fetchone()[0]
        permissive = conn.execute(
            "select count(*) from pg_policies "
            "where schemaname = 'public' and (qual = 'true' or with_check = 'true')"
        ).fetchone()[0]
        print(f"OK   {policies} policies; {permissive} permissive")
        if permissive:
            print("FAIL permissive policy found")
            return 1

        for notice in getattr(conn, "notices", []):
            print(f"     {notice.strip()}")
        conn.close()
        print("ALL SUPABASE MIGRATION TESTS PASSED")
        return 0
    except Exception as exc:  # noqa: BLE001 - the harness must report any failure
        print(f"FAIL: {type(exc).__name__}: {exc}")
        return 1
    finally:
        server.cleanup()


if __name__ == "__main__":
    sys.exit(main())
