#!/usr/bin/env python3
"""Test the preflight SQL and decision rules against a real PostgreSQL.

    backend/.venv/bin/python supabase/tests/preflight_test.py
"""

from __future__ import annotations

import pathlib
import sys
import tempfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import pgserver  # noqa: E402
import psycopg  # noqa: E402

from apply_remote import (  # noqa: E402
    PROFILE_COLUMNS_SQL,
    PUBLIC_TABLES_SQL,
    assess,
)

STOCK_PROFILES = """
drop schema if exists public cascade;
create schema public;
create table public.profiles (
  id uuid primary key,
  email text not null default '',
  role text not null default 'authenticated',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
"""

failures: list[str] = []


def check(name: str, condition: bool, detail: str = "") -> None:
    if condition:
        print(f"PASS {name}")
    else:
        failures.append(name)
        print(f"FAIL {name} {detail}")


def main() -> int:
    server = pgserver.get_server(tempfile.mkdtemp(prefix="codle-preflight-"), cleanup_mode="delete")
    try:
        conn = psycopg.connect(server.get_uri(), autocommit=True)

        def run(sql: str) -> tuple[list[str], list[str], list[str], list[str]]:
            conn.execute(sql)
            tables = [row[0] for row in conn.execute(PUBLIC_TABLES_SQL).fetchall()]
            columns = [row[0] for row in conn.execute(PROFILE_COLUMNS_SQL).fetchall()]
            problems, notes = assess(tables, columns)
            return tables, columns, problems, notes

        tables, columns, problems, notes = run(STOCK_PROFILES)
        check("stock profiles: no problems", problems == [], str(problems))
        check("stock profiles: columns read", columns == ["id", "email", "role", "created_at", "updated_at"], str(columns))
        check("stock profiles: table listed", tables == ["profiles"], str(tables))
        check("stock profiles: note added", any("only adds" in n for n in notes), str(notes))

        _, _, problems, notes = run(STOCK_PROFILES + "create table public.other_app (id int);")
        check("foreign table: no problems", problems == [], str(problems))
        check("foreign table: untouched note", any("other_app" in n and "untouched" in n for n in notes), str(notes))

        _, _, problems, _ = run(STOCK_PROFILES + "create table public.scans (id uuid primary key);")
        check("existing scans stops", any("scans" in p for p in problems), str(problems))

        _, _, problems, _ = run(STOCK_PROFILES + "alter table public.profiles add column username text;")
        check("unknown profiles column stops", any("username" in p for p in problems), str(problems))

        _, _, problems, _ = run(
            "drop schema if exists public cascade; create schema public;"
            "create table public.profiles (email text);"
        )
        check("profiles without id stops", any("required columns" in p for p in problems), str(problems))

        _, _, problems, notes = run(
            "drop schema if exists public cascade; create schema public;"
        )
        check("empty schema passes", problems == [] and not notes, str(problems) + str(notes))
    finally:
        server.cleanup()

    print("PREFLIGHT TESTS PASSED" if not failures else f"FAILURES: {failures}")
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
