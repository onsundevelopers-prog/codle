"""Apply supabase/migrations to a hosted Supabase project.

The script uses the Supabase Management API with a personal access token.
The token is read from the environment and is never printed.

    export SUPABASE_ACCESS_TOKEN=...        # project secret, never a file
    python3 supabase/apply_remote.py --check      # is the project reachable
    python3 supabase/apply_remote.py --preflight  # read tables, change nothing
    python3 supabase/apply_remote.py --apply      # preflight, then 001..008
    python3 supabase/apply_remote.py --verify     # table, RLS and policy counts

The preflight lists every public table and the columns of public.profiles. It
stops before any change when an existing table would be reused unexpectedly.
`--apply` always runs the preflight first.

Only additive SQL runs. The migrations never drop a table or delete a row.
Stop on the first failing file. A failed file leaves earlier files applied;
each file is written to be safe to run again.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

API = "https://api.supabase.com/v1"
PROJECT_REF = os.environ.get("SUPABASE_PROJECT_REF", "qbqxdquwdpmpbnszbkel")
MIGRATIONS = Path(__file__).resolve().parent / "migrations"

# Tables the migrations create. `profiles` is the only table extended in place.
CODLE_TABLES = {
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

# Columns public.profiles may hold before the run: the stock Supabase shape plus
# the columns Codle adds. Any other column means another app uses the table.
PROFILE_ALLOWED_COLUMNS = {
    "id",
    "email",
    "role",
    "name",
    "picture",
    "plan",
    "github_login",
    "created_at",
    "updated_at",
}
PROFILE_REQUIRED_COLUMNS = {"id", "email"}

PUBLIC_TABLES_SQL = """
select table_name
from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE'
order by table_name
"""
PROFILE_COLUMNS_SQL = """
select column_name
from information_schema.columns
where table_schema = 'public' and table_name = 'profiles'
order by ordinal_position
"""
VERIFY_SQL = """
select
  (select count(*) from information_schema.tables
     where table_schema = 'public') as tables,
  (select count(*) from pg_tables
     where schemaname = 'public' and rowsecurity) as rls_tables,
  (select count(*) from pg_policies
     where schemaname = 'public') as policies,
  (select count(*) from pg_policies
     where schemaname = 'public' and (qual = 'true' or with_check = 'true')) as permissive
"""


def token() -> str:
    value = os.environ.get("SUPABASE_ACCESS_TOKEN", "").strip()
    if not value:
        print(
            "SUPABASE_ACCESS_TOKEN is not set. Create a personal access token at\n"
            "https://supabase.com/dashboard/account/tokens and save it in\n"
            "Freebuff: Settings > Project settings > Secrets. Do not paste it here.",
            file=sys.stderr,
        )
        raise SystemExit(2)
    return value


def call(method: str, path: str, body: dict | None = None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(
        f"{API}{path}",
        method=method,
        data=data,
        headers={
            "Authorization": f"Bearer {token()}",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=180) as response:
            raw = response.read().decode()
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode()[:600]
        raise SystemExit(f"Supabase API {exc.code} on {path}: {detail}") from exc
    return json.loads(raw) if raw else None


def check() -> None:
    project = call("GET", f"/projects/{PROJECT_REF}")
    print(f"Project: {project.get('name')} ({project.get('id')})")
    print(f"Region: {project.get('region')}  Status: {project.get('status')}")


def query(sql: str):
    return call("POST", f"/projects/{PROJECT_REF}/database/query", {"query": sql})


def assess(
    tables: list[str], profile_columns: list[str]
) -> tuple[list[str], list[str]]:
    """Decide whether it is safe to apply. Pure function, easy to test."""
    problems: list[str] = []
    notes: list[str] = []
    existing = set(tables)
    profile_set = set(profile_columns)

    for name in sorted(existing - CODLE_TABLES):
        notes.append(f"public.{name} is not a Codle table; it is left untouched")

    if "profiles" in existing:
        missing = PROFILE_REQUIRED_COLUMNS - profile_set
        if missing:
            problems.append(
                f"public.profiles is missing required columns: {sorted(missing)}"
            )
        unknown = profile_set - PROFILE_ALLOWED_COLUMNS
        if unknown:
            problems.append(
                "public.profiles has columns Codle does not know "
                f"(another app may use it): {sorted(unknown)}"
            )
        if not missing and not unknown:
            notes.append(
                "public.profiles exists; the migration only adds missing Codle columns"
            )

    reused = sorted((existing & CODLE_TABLES) - {"profiles"})
    for name in reused:
        problems.append(
            f"public.{name} already exists; the migration would keep it unchanged "
            "and later steps could fail"
        )

    return problems, notes


def preflight() -> int:
    tables = [row["table_name"] for row in query(PUBLIC_TABLES_SQL)]
    profile_columns = [row["column_name"] for row in query(PROFILE_COLUMNS_SQL)]

    print(f"Public tables: {len(tables)}")
    for name in tables:
        print(f"  - {name}")
    if profile_columns:
        print(f"public.profiles columns: {', '.join(profile_columns)}")
    else:
        print("public.profiles columns: none (table does not exist yet)")

    problems, notes = assess(tables, profile_columns)
    for note in notes:
        print(f"NOTE  {note}")
    for problem in problems:
        print(f"STOP  {problem}")

    if problems:
        print("PREFLIGHT STOP: review the items above. Nothing was applied.")
        return 1
    print("PREFLIGHT PASS")
    return 0


def apply() -> None:
    print("Preflight (no changes yet) ...")
    if preflight() != 0:
        raise SystemExit("Stopped before apply. Nothing was changed.")
    files = sorted(MIGRATIONS.glob("*.sql"))
    if not files:
        raise SystemExit("No migration files found.")
    for path in files:
        print(f"Applying {path.name} ...", end=" ", flush=True)
        query(path.read_text())
        print("done")
    print("All migrations applied.")


def verify() -> None:
    rows = query(VERIFY_SQL)
    row = rows[0] if isinstance(rows, list) and rows else rows
    print(json.dumps(row, indent=2))
    tables = int(row.get("tables", 0))
    rls = int(row.get("rls_tables", 0))
    permissive = int(row.get("permissive", 0))
    ok = tables >= 18 and rls >= 18 and permissive == 0
    print("VERIFY PASS" if ok else "VERIFY FAIL")
    raise SystemExit(0 if ok else 1)


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "--help"
    if mode == "--check":
        check()
    elif mode == "--preflight":
        raise SystemExit(preflight())
    elif mode == "--apply":
        apply()
    elif mode == "--verify":
        verify()
    else:
        print(__doc__)
        raise SystemExit(1)
