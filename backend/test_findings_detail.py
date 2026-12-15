"""Finding detail persistence test.

A saved scan must keep the same context as the live analysis: the evidence
line, the explanation, the impact and the reviewed advice. This test also
checks that a database created with the version-1 findings table is upgraded
in place, so an existing hosted deployment keeps its rows.

Run from ``backend/``:
    .venv/bin/python test_findings_detail.py
"""

from __future__ import annotations

import os
import sqlite3
import tempfile

TMP = tempfile.mkdtemp(prefix="codle-findings-")
DB_PATH = os.path.join(TMP, "codle.db")

# Build a version-1 database by hand: findings has no detail columns yet.
legacy = sqlite3.connect(DB_PATH)
legacy.executescript(
    """
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
    INSERT INTO schema_migrations (version, applied_at) VALUES (1, '2026-01-01T00:00:00+00:00');
    CREATE TABLE users (
        id TEXT PRIMARY KEY, email TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '',
        picture TEXT, plan TEXT NOT NULL DEFAULT 'free', github_login TEXT,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE scans (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL, owner TEXT NOT NULL, repo TEXT NOT NULL,
        ref TEXT, status TEXT NOT NULL, file_count INTEGER NOT NULL DEFAULT 0,
        finding_count INTEGER NOT NULL DEFAULT 0, error TEXT, started_at TEXT NOT NULL,
        finished_at TEXT
    );
    CREATE TABLE findings (
        id TEXT PRIMARY KEY, scan_id TEXT NOT NULL, rule_id TEXT NOT NULL,
        severity TEXT NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL,
        file_path TEXT NOT NULL, line INTEGER NOT NULL,
        column_number INTEGER NOT NULL DEFAULT 0, end_line INTEGER, end_column INTEGER,
        fingerprint TEXT NOT NULL, created_at TEXT NOT NULL
    );
    INSERT INTO users VALUES ('u1', 'a@example.invalid', 'A', NULL, 'free', 'a',
        '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00');
    INSERT INTO scans VALUES ('s1', 'u1', 'o', 'r', 'main', 'complete', 1, 1, NULL,
        '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:01+00:00');
    INSERT INTO findings VALUES ('f0', 's1', 'r0', 'warning', 'Old finding', 'Old message',
        'old.py', 1, 0, NULL, NULL, 'fp0', '2026-01-01T00:00:00+00:00');
    """
)
legacy.commit()
legacy.close()

os.environ["CODLE_DB_PATH"] = DB_PATH
os.environ["CODLE_ENV"] = "development"
os.environ["CODLE_SECRET_KEY"] = "test-secret-for-codle-findings-not-production"
os.environ.pop("CODLE_DATABASE_URL", None)

from fastapi.testclient import TestClient  # noqa: E402

from app import github, store  # noqa: E402
from app.auth.service import create_access_token  # noqa: E402
from app.main import app  # noqa: E402
from app.models import CodeIssue  # noqa: E402

client = TestClient(app)

# The old row survived the migration and reads back with empty detail fields.
old = store.get_scan("u1", "s1")
assert old is not None, "the legacy scan must survive the migration"
assert old["findings"][0]["title"] == "Old finding"
assert old["findings"][0]["evidence"] == ""
print("PASS legacy findings table upgraded in place, old row kept")

source = "def load(name):\n    return db.execute('SELECT * FROM users WHERE name = ' + name)\n"
issue = CodeIssue(
    id="i1",
    severity="critical",
    title="SQL built from user input",
    message="The query concatenates user input, so a crafted name can read other rows.",
    line=2,
    column=8,
    end_line=2,
    impact="Any user can read or change rows they do not own.",
    explanation="The database gets the name as part of the SQL text instead of as a value.",
    suggested_fix="Pass the value as a bound parameter.",
    best_action="Use a parameterized query.",
    rule_id="sql-injection",
)
finding = github._finding("app.py", issue, source)  # noqa: SLF001 - pure helper under test
assert finding["evidence"] == "return db.execute('SELECT * FROM users WHERE name = ' + name)"
assert finding["explanation"].startswith("The database gets the name")
assert finding["impact"]
assert finding["suggested_fix"] == "Pass the value as a bound parameter."
assert finding["best_action"] == "Use a parameterized query."

scan_id = store.create_scan("u1", "owner", "repo", "main")
store.add_findings(scan_id, [finding])
store.finish_scan(scan_id, status="complete", file_count=1, finding_count=1)

token = create_access_token("u1")
auth = {"Authorization": f"Bearer {token}"}
detail = client.get(f"/api/v1/github/scans/{scan_id}", headers=auth)
assert detail.status_code == 200, detail.text
saved = detail.json()["findings"][0]
for key, expected in (
    ("evidence", finding["evidence"]),
    ("explanation", finding["explanation"]),
    ("impact", finding["impact"]),
    ("suggested_fix", finding["suggested_fix"]),
    ("best_action", finding["best_action"]),
):
    assert saved[key] == expected, (key, saved)
print("PASS finding detail persists and is returned by the scan API")

other = store.upsert_user("u2", email="b@example.invalid", name="B")
assert store.get_scan(other.id, scan_id) is None
assert client.get(f"/api/v1/github/scans/{scan_id}").status_code == 401
print("PASS finding detail remains owner-scoped")
print("ALL FINDINGS DETAIL TESTS PASSED")
