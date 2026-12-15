"""PostgreSQL test against a throwaway local server.

Proves the hosted database path without a real Supabase project: schema
creation, every store operation, owner isolation, HTTP auth on Postgres,
RLS deny-all for a non-owner role, and cascade deletion.

Run from ``backend/``:

    ../backend/.venv/bin/python test_postgres_backend.py

Needs the test-only packages used by the harness:
    backend/.venv/bin/pip install "psycopg[binary]" pgserver
"""

from __future__ import annotations

import os
import tempfile

import pgserver

DATA = tempfile.mkdtemp(prefix="codle-pg-")
server = pgserver.get_server(DATA, cleanup_mode="delete")
URI = server.get_uri()

os.environ["CODLE_DATABASE_URL"] = URI
os.environ["CODLE_ENV"] = "development"
os.environ["CODLE_SECRET_KEY"] = "test-secret-for-codle-postgres-only"
os.environ.pop("CODLE_DB_PATH", None)

import psycopg  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import db, github, store  # noqa: E402
from app.auth.service import create_access_token  # noqa: E402
from app.main import app  # noqa: E402

client = TestClient(app)

assert db.is_postgres(), "CODLE_DATABASE_URL was not read"
health = client.get("/health")
assert health.status_code == 200, health.text
assert health.json() == {"status": "ok", "service": "codle", "database": "ok"}, health.text
assert client.get("/health/live").status_code == 200
print("PASS health reports the database on postgres")

snapshot = store.diagnostic_snapshot()
assert snapshot["dialect"] == "postgresql", snapshot
for table in (
    "users",
    "github_connections",
    "oauth_states",
    "scans",
    "findings",
    "schema_scans",
    "schema_tables",
    "schema_relationships",
    "ai_settings",
):
    assert table in snapshot["tables"], (table, snapshot)
print(f"PASS schema created ({len(snapshot['tables'])} tables, no duplicate DDL)")

# The version gate must skip the whole DDL list on later process starts.
with db.connection() as conn:
    assert store._schema_is_current(conn) is True  # noqa: SLF001 - test hook
    versions = conn.execute(
        "SELECT version FROM schema_migrations ORDER BY version"
    ).fetchall()
assert len(versions) == 1, versions
print("PASS schema version gate records one version")

user = store.upsert_user(
    "github:1", email="a@example.invalid", name="A", github_login="a"
)
assert user.id == "github:1" and user.email == "a@example.invalid"
assert store.get_user("github:1") is not None
updated = store.update_user_profile("github:1", name="A2", picture=None)
assert updated is not None and updated.name == "A2"
print("PASS user upsert, read and profile update")

token = create_access_token(user.id)
auth = {"Authorization": f"Bearer {token}"}
assert client.get("/api/v1/auth/me").status_code == 401
assert client.get("/api/v1/auth/me", headers=auth).status_code == 200
assert client.get("/api/v1/github/scans", headers=auth).status_code == 200
print("PASS protected HTTP routes on postgres")

store.save_ai_settings(
    user.id, provider="openai", model="gpt-4o-mini", base_url="", key_encrypted="enc"
)
saved = store.get_ai_settings(user.id)
assert saved is not None and saved["provider"] == "openai"
store.save_github_connection(
    user.id, github_id=1234, login="a", token_encrypted="enc", scopes="repo"
)
connection = store.get_github_connection(user.id)
assert connection is not None and connection["login"] == "a"
assert store.delete_github_connection(user.id)
print("PASS AI settings and GitHub grant round-trip")

state = github.new_state("https://example.test")
found, origin = store.consume_oauth_state(state)
assert found and origin == "https://example.test"
assert store.consume_oauth_state(state) == (False, None)
print("PASS OAuth state is one-time")

scan_id = store.create_scan(user.id, "owner", "repo", None)
store.add_findings(
    scan_id,
    [
        {
            "id": "f1",
            "rule_id": "r1",
            "severity": "warning",
            "title": "t",
            "message": "m",
            "file_path": "a.py",
            "line": 1,
            "column": 0,
            "fingerprint": "fp",
        }
    ],
)
store.finish_scan(scan_id, status="complete", file_count=1, finding_count=1)
scan = store.get_scan(user.id, scan_id)
assert scan is not None and scan["findings"][0]["file_path"] == "a.py"
assert store.get_scan("github:2", scan_id) is None, "another user must not read the scan"
assert store.list_scans(user.id)[0]["id"] == scan_id
print("PASS scans, findings and owner isolation")

schema_scan = store.save_schema_scan(
    user.id,
    owner="owner",
    repo="repo",
    ref=None,
    source="sql",
    tables=[{"schema": "public", "name": "t", "columns": []}],
    relationships=[],
    warnings=["w"],
)
assert schema_scan["table_count"] == 1
assert store.latest_schema_scan_id(user.id) == schema_scan["id"]
assert store.get_schema_scan("github:2", schema_scan["id"]) is None
print("PASS schema scans and owner isolation")

# Upgrade from schema version 1: an existing database gets the new finding
# detail columns when the API applies the schema again after SCHEMA_VERSION
# changed. Simulate a v1 database and a fresh process.
with psycopg.connect(URI, autocommit=True) as conn:
    conn.execute("ALTER TABLE findings DROP COLUMN explanation")
    conn.execute("DELETE FROM schema_migrations WHERE version = 2")
store._schema_ready = False  # noqa: SLF001 - simulate a new process
store.ping()
with psycopg.connect(URI, autocommit=True) as conn:
    rows = conn.execute(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'findings'"
    ).fetchall()
    columns = {row[0] for row in rows}
    version = conn.execute("SELECT max(version) FROM schema_migrations").fetchone()[0]
assert {
    "evidence",
    "explanation",
    "impact",
    "suggested_fix",
    "best_action",
} <= columns, columns
assert version == 2, version
upgraded = store.get_scan(user.id, scan_id)
assert upgraded is not None and upgraded["findings"][0]["explanation"] == ""
print("PASS schema version 1 database upgrades in place to version 2")

# RLS: a role that is not the table owner must see nothing and cannot insert.
# Supabase creates these roles by default; here we simulate the same situation.
with psycopg.connect(URI, autocommit=True) as conn:
    conn.execute("CREATE ROLE codle_public_test NOLOGIN")
    conn.execute("GRANT USAGE ON SCHEMA public TO codle_public_test")
    conn.execute(
        "GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA public TO codle_public_test"
    )
    conn.execute("SET ROLE codle_public_test")
    count = conn.execute("SELECT count(*) FROM users").fetchone()[0]
    assert count == 0, f"RLS leaked {count} user rows"
    try:
        conn.execute(
            "INSERT INTO users (id, created_at, updated_at) VALUES ('x', 'n', 'n')"
        )
        raise AssertionError("RLS allowed an insert by a non-owner role")
    except psycopg.errors.InsufficientPrivilege:
        pass
    conn.execute("RESET ROLE")
print("PASS RLS deny-all for a non-owner role")

assert store.delete_user(user.id)
assert store.get_user(user.id) is None
assert store.get_scan(user.id, scan_id) is None
print("PASS account deletion removes owned rows")

print("ALL POSTGRES TESTS PASSED")
