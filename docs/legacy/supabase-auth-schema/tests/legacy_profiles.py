#!/usr/bin/env python3
"""Apply the migrations to a database that already has a minimal profiles table.

A new Supabase project may hold `public.profiles` with only
(id, email, role, created_at, updated_at). This test proves the migrations
extend that table in place, keep its rows, and still finish cleanly.

    backend/.venv/bin/python supabase/tests/legacy_profiles.py
"""

from __future__ import annotations

import pathlib
import sys
import tempfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import pgserver  # noqa: E402
import psycopg  # noqa: E402

from run_local_pg import SUPABASE_STUBS  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
MIGRATIONS = sorted((ROOT / "supabase" / "migrations").glob("*.sql"))

LEGACY_TABLE = """
create table public.profiles (
  id uuid primary key,
  email text not null default '',
  role text not null default 'authenticated',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.profiles (id, email, role)
values ('11111111-1111-1111-1111-111111111111', 'legacy@example.com', 'authenticated');
"""


def main() -> int:
    data = tempfile.mkdtemp(prefix="codle-legacy-pg-")
    server = pgserver.get_server(data, cleanup_mode="delete")
    try:
        conn = psycopg.connect(server.get_uri(), autocommit=True)
        conn.execute(SUPABASE_STUBS)
        conn.execute(LEGACY_TABLE)
        print("OK   legacy profiles table with one row")

        for path in MIGRATIONS:
            conn.execute(path.read_text())
            print(f"OK   {path.name}")

        columns = {
            row[0]
            for row in conn.execute(
                """
                select column_name from information_schema.columns
                where table_schema = 'public' and table_name = 'profiles'
                """
            ).fetchall()
        }
        required = {"name", "picture", "plan", "github_login", "role"}
        missing = required - columns
        if missing:
            print(f"FAIL missing columns: {sorted(missing)}")
            return 1
        print(f"OK   profiles columns: {', '.join(sorted(columns))}")

        row = conn.execute(
            "select email, name, plan, role from public.profiles"
        ).fetchone()
        if row != ("legacy@example.com", "", "free", "authenticated"):
            print(f"FAIL legacy row changed: {row}")
            return 1
        print("OK   legacy row kept and backfilled with defaults")

        rls = conn.execute(
            "select count(*) from pg_tables where schemaname='public' and rowsecurity"
        ).fetchone()[0]
        policies = conn.execute(
            "select count(*) from pg_policies where schemaname='public'"
        ).fetchone()[0]
        print(f"OK   {rls} tables with RLS, {policies} policies")
        print("LEGACY PROFILE TEST PASSED")
        return 0
    finally:
        server.cleanup()


if __name__ == "__main__":
    raise SystemExit(main())
