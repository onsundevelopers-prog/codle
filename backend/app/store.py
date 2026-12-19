"""Persistence for users, GitHub grants, scans, findings and AI settings.

PostgreSQL is used in production (``CODLE_DATABASE_URL``) and SQLite for local
development and tests (``CODLE_DB_PATH``). Both use the same table shapes. The
SQL below stays in the SQLite dialect; ``app.db`` adapts placeholders.
"""

from __future__ import annotations

import json
import threading
import uuid
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from typing import Any

from app import db
from app.models import UserProfile
from app.schema_postgres import SCHEMA_VERSION
from app.schema_postgres import STATEMENTS as POSTGRES_SCHEMA

_lock = threading.Lock()
_schema_ready = False


class VersionConflict(Exception):
    """The workspace changed after the client loaded it."""

    def __init__(self, current_version: int | None = None):
        super().__init__("Workspace version conflict")
        self.current_version = current_version


def _now() -> str:
    return datetime.now(UTC).isoformat()


def _sqlite_schema() -> str:
    return """
    CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL DEFAULT '',
        name TEXT NOT NULL DEFAULT '',
        picture TEXT,
        plan TEXT NOT NULL DEFAULT 'free',
        github_login TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS github_connections (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        github_id INTEGER NOT NULL,
        login TEXT NOT NULL,
        token_encrypted TEXT NOT NULL,
        scopes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS oauth_states (
        state TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        origin TEXT
    );
    CREATE TABLE IF NOT EXISTS scans (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        owner TEXT NOT NULL,
        repo TEXT NOT NULL,
        ref TEXT,
        status TEXT NOT NULL,
        file_count INTEGER NOT NULL DEFAULT 0,
        finding_count INTEGER NOT NULL DEFAULT 0,
        error TEXT,
        started_at TEXT NOT NULL,
        finished_at TEXT
    );
    CREATE TABLE IF NOT EXISTS findings (
        id TEXT PRIMARY KEY,
        scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
        rule_id TEXT NOT NULL,
        severity TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        file_path TEXT NOT NULL,
        line INTEGER NOT NULL,
        column_number INTEGER NOT NULL DEFAULT 0,
        end_line INTEGER,
        end_column INTEGER,
        evidence TEXT NOT NULL DEFAULT '',
        explanation TEXT NOT NULL DEFAULT '',
        impact TEXT NOT NULL DEFAULT '',
        suggested_fix TEXT NOT NULL DEFAULT '',
        best_action TEXT NOT NULL DEFAULT '',
        fingerprint TEXT NOT NULL,
        created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_scans_user_started
        ON scans(user_id, started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_findings_scan
        ON findings(scan_id, severity, line);
    CREATE TABLE IF NOT EXISTS schema_scans (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        owner TEXT NOT NULL,
        repo TEXT NOT NULL,
        ref TEXT,
        source TEXT NOT NULL,
        status TEXT NOT NULL,
        table_count INTEGER NOT NULL DEFAULT 0,
        relationship_count INTEGER NOT NULL DEFAULT 0,
        warnings TEXT,
        error TEXT,
        started_at TEXT NOT NULL,
        finished_at TEXT
    );
    CREATE TABLE IF NOT EXISTS schema_tables (
        id TEXT PRIMARY KEY,
        scan_id TEXT NOT NULL REFERENCES schema_scans(id) ON DELETE CASCADE,
        schema_name TEXT NOT NULL,
        table_name TEXT NOT NULL,
        primary_key_json TEXT NOT NULL DEFAULT '[]',
        columns_json TEXT NOT NULL DEFAULT '[]',
        foreign_keys_json TEXT NOT NULL DEFAULT '[]',
        indexes_json TEXT NOT NULL DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS schema_relationships (
        id TEXT PRIMARY KEY,
        scan_id TEXT NOT NULL REFERENCES schema_scans(id) ON DELETE CASCADE,
        from_schema TEXT NOT NULL DEFAULT 'public',
        from_table TEXT NOT NULL,
        from_column TEXT NOT NULL,
        to_schema TEXT NOT NULL DEFAULT 'public',
        to_table TEXT NOT NULL,
        to_column TEXT NOT NULL,
        constraint_name TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS ai_settings (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        provider TEXT NOT NULL,
        model TEXT NOT NULL DEFAULT '',
        base_url TEXT NOT NULL DEFAULT '',
        key_encrypted TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_schema_scans_user
        ON schema_scans(user_id, started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_schema_tables_scan
        ON schema_tables(scan_id, schema_name, table_name);
    CREATE TABLE IF NOT EXISTS repo_graphs (
        scan_id TEXT PRIMARY KEY REFERENCES scans(id) ON DELETE CASCADE,
        graph_json TEXT NOT NULL,
        graph_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        source TEXT NOT NULL,
        owner TEXT NOT NULL DEFAULT '',
        repo TEXT NOT NULL DEFAULT '',
        ref TEXT,
        scan_id TEXT,
        root_path TEXT,
        graph_hash TEXT NOT NULL DEFAULT '',
        graph_json TEXT NOT NULL,
        document_json TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS workspace_snapshots (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        graph_hash TEXT NOT NULL DEFAULT '',
        document_json TEXT NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS workspace_proposals (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL DEFAULT '',
        intent TEXT NOT NULL DEFAULT 'documentation',
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'proposed',
        summary TEXT NOT NULL DEFAULT '',
        plan_json TEXT NOT NULL DEFAULT '{}',
        changes_json TEXT NOT NULL DEFAULT '[]',
        base_version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        applied_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_workspaces_user_updated
        ON workspaces(user_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_workspace_snapshots_workspace
        ON workspace_snapshots(workspace_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_workspace_proposals_workspace
        ON workspace_proposals(workspace_id, created_at DESC);
    """


def _schema_is_current(conn: db.Connection) -> bool:
    """One cheap SELECT on a normal start; a fresh database raises and runs DDL."""
    try:
        row = conn.execute(
            "SELECT version FROM schema_migrations WHERE version = ?",
            (SCHEMA_VERSION,),
        ).fetchone()
        return row is not None
    except Exception:
        # A missing table aborts a Postgres transaction. Recover it.
        conn.rollback()
        return False


def _ensure_schema(conn: db.Connection) -> None:
    """Create the tables once per database version, once per process."""
    global _schema_ready
    if _schema_ready:
        return
    with _lock:
        if _schema_ready:
            return
        if _schema_is_current(conn):
            _schema_ready = True
            return
        if db.is_postgres():
            for statement in POSTGRES_SCHEMA:
                conn.execute(statement)
        else:
            conn.executescript(_sqlite_schema())
            # Backfill columns for files created before they existed.
            for statement in (
                "ALTER TABLE oauth_states ADD COLUMN origin TEXT",
                "ALTER TABLE findings ADD COLUMN evidence TEXT NOT NULL DEFAULT ''",
                "ALTER TABLE findings ADD COLUMN explanation TEXT NOT NULL DEFAULT ''",
                "ALTER TABLE findings ADD COLUMN impact TEXT NOT NULL DEFAULT ''",
                "ALTER TABLE findings ADD COLUMN suggested_fix TEXT NOT NULL DEFAULT ''",
                "ALTER TABLE findings ADD COLUMN best_action TEXT NOT NULL DEFAULT ''",
            ):
                try:
                    conn.execute(statement)
                except Exception:
                    pass
        conn.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations "
            "(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)"
        )
        conn.execute(
            "INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?) "
            "ON CONFLICT DO NOTHING",
            (SCHEMA_VERSION, _now()),
        )
        _schema_ready = True


@contextmanager
def connection():
    with db.connection() as conn:
        _ensure_schema(conn)
        yield conn


def ping() -> None:
    """Cheap liveness query for the health endpoint."""
    with connection() as conn:
        conn.execute("SELECT 1").fetchone()


def upsert_user(
    user_id: str,
    *,
    email: str = "",
    name: str = "",
    picture: str | None = None,
    github_login: str | None = None,
) -> UserProfile:
    now = _now()
    with connection() as conn:
        conn.execute(
            """
            INSERT INTO users (id, email, name, picture, github_login, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                email = excluded.email,
                name = excluded.name,
                picture = excluded.picture,
                github_login = COALESCE(excluded.github_login, users.github_login),
                updated_at = excluded.updated_at
            """,
            (user_id, email, name, picture, github_login, now, now),
        )
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return _user_profile(row)


def get_user(user_id: str) -> UserProfile | None:
    with connection() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return _user_profile(row) if row else None


def update_user_profile(user_id: str, *, name: str, picture: str | None) -> UserProfile | None:
    with connection() as conn:
        conn.execute(
            "UPDATE users SET name = ?, picture = ?, updated_at = ? WHERE id = ?",
            (name, picture, _now(), user_id),
        )
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return _user_profile(row) if row else None


def delete_user(user_id: str) -> bool:
    with connection() as conn:
        cursor = conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        return cursor.rowcount > 0


def _user_profile(row: Any) -> UserProfile:
    return UserProfile(
        id=row["id"],
        email=row["email"],
        name=row["name"],
        picture=row["picture"],
        plan=row["plan"],
    )


def get_ai_settings(user_id: str) -> dict[str, Any] | None:
    with connection() as conn:
        row = conn.execute("SELECT * FROM ai_settings WHERE user_id = ?", (user_id,)).fetchone()
    return dict(row) if row else None


def save_ai_settings(
    user_id: str,
    *,
    provider: str,
    model: str,
    base_url: str,
    key_encrypted: str,
) -> None:
    now = _now()
    with connection() as conn:
        conn.execute(
            """
            INSERT INTO ai_settings
                (user_id, provider, model, base_url, key_encrypted, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                provider = excluded.provider,
                model = excluded.model,
                base_url = excluded.base_url,
                key_encrypted = excluded.key_encrypted,
                updated_at = excluded.updated_at
            """,
            (user_id, provider, model, base_url, key_encrypted, now, now),
        )


def delete_ai_settings(user_id: str) -> bool:
    with connection() as conn:
        cursor = conn.execute("DELETE FROM ai_settings WHERE user_id = ?", (user_id,))
        return cursor.rowcount > 0


def delete_github_connection(user_id: str) -> bool:
    with connection() as conn:
        cursor = conn.execute("DELETE FROM github_connections WHERE user_id = ?", (user_id,))
        return cursor.rowcount > 0


def save_github_connection(
    user_id: str,
    *,
    github_id: int,
    login: str,
    token_encrypted: str,
    scopes: str,
) -> None:
    now = _now()
    with connection() as conn:
        conn.execute(
            """
            INSERT INTO github_connections
                (user_id, github_id, login, token_encrypted, scopes, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                github_id = excluded.github_id,
                login = excluded.login,
                token_encrypted = excluded.token_encrypted,
                scopes = excluded.scopes,
                updated_at = excluded.updated_at
            """,
            (user_id, github_id, login, token_encrypted, scopes, now, now),
        )


def get_github_connection(user_id: str) -> dict[str, Any] | None:
    with connection() as conn:
        row = conn.execute(
            "SELECT * FROM github_connections WHERE user_id = ?", (user_id,)
        ).fetchone()
    if not row:
        return None
    return {
        "user_id": row["user_id"],
        "github_id": row["github_id"],
        "login": row["login"],
        "token_encrypted": row["token_encrypted"],
        "scopes": row["scopes"],
    }


def create_oauth_state(state: str, origin: str | None = None) -> None:
    cutoff = (datetime.now(UTC) - timedelta(minutes=10)).isoformat()
    with connection() as conn:
        # Drop expired states so the table cannot grow without bound.
        conn.execute("DELETE FROM oauth_states WHERE created_at < ?", (cutoff,))
        conn.execute(
            "INSERT INTO oauth_states (state, created_at, origin) VALUES (?, ?, ?)",
            (state, _now(), origin),
        )


def consume_oauth_state(state: str) -> tuple[bool, str | None]:
    cutoff = (datetime.now(UTC) - timedelta(minutes=10)).isoformat()
    with connection() as conn:
        row = conn.execute(
            "SELECT origin FROM oauth_states WHERE state = ? AND created_at >= ?",
            (state, cutoff),
        ).fetchone()
        if not row:
            return False, None
        origin = row["origin"]
        conn.execute("DELETE FROM oauth_states WHERE state = ?", (state,))
        return True, origin


def create_scan(user_id: str, owner: str, repo: str, ref: str | None) -> str:
    scan_id = uuid.uuid4().hex
    with connection() as conn:
        conn.execute(
            """
            INSERT INTO scans (id, user_id, owner, repo, ref, status, started_at)
            VALUES (?, ?, ?, ?, ?, 'running', ?)
            """,
            (scan_id, user_id, owner, repo, ref, _now()),
        )
    return scan_id


def set_scan_ref(scan_id: str, ref: str | None) -> None:
    with connection() as conn:
        conn.execute("UPDATE scans SET ref = ? WHERE id = ?", (ref, scan_id))


def finish_scan(
    scan_id: str,
    *,
    status: str,
    file_count: int,
    finding_count: int,
    error: str | None = None,
) -> None:
    with connection() as conn:
        conn.execute(
            """
            UPDATE scans SET status = ?, file_count = ?, finding_count = ?,
                error = ?, finished_at = ? WHERE id = ?
            """,
            (status, file_count, finding_count, error, _now(), scan_id),
        )


def add_findings(scan_id: str, findings: list[dict[str, Any]]) -> None:
    now = _now()
    with connection() as conn:
        conn.executemany(
            """
            INSERT INTO findings
                (id, scan_id, rule_id, severity, title, message, file_path, line,
                 column_number, end_line, end_column, evidence, explanation, impact,
                 suggested_fix, best_action, fingerprint, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    f["id"],
                    scan_id,
                    f["rule_id"],
                    f["severity"],
                    f["title"],
                    f["message"],
                    f["file_path"],
                    f["line"],
                    f.get("column", 0),
                    f.get("end_line"),
                    f.get("end_column"),
                    str(f.get("evidence") or ""),
                    str(f.get("explanation") or ""),
                    str(f.get("impact") or ""),
                    str(f.get("suggested_fix") or ""),
                    str(f.get("best_action") or ""),
                    f["fingerprint"],
                    now,
                )
                for f in findings
            ],
        )


def _row_text(row: Any, key: str) -> str:
    """Read an optional text column from a sqlite3.Row or a dict."""
    try:
        return str(row[key] or "")
    except (KeyError, IndexError):
        return ""


def get_scan(user_id: str, scan_id: str) -> dict[str, Any] | None:
    with connection() as conn:
        scan = conn.execute(
            "SELECT * FROM scans WHERE id = ? AND user_id = ?", (scan_id, user_id)
        ).fetchone()
        if not scan:
            return None
        findings = conn.execute(
            "SELECT * FROM findings WHERE scan_id = ? ORDER BY file_path, line, column_number",
            (scan_id,),
        ).fetchall()
        graph_row = conn.execute(
            "SELECT graph_json FROM repo_graphs WHERE scan_id = ?", (scan_id,)
        ).fetchone()
    result = dict(scan)
    result["graph_available"] = bool(graph_row)
    # Solutions live in the stored graph findings. Attach them by location so
    # scan detail can show trade-offs without a new findings column.
    solutions_by_location: dict[tuple[str, str, int], list[dict[str, Any]]] = {}
    if graph_row:
        try:
            graph_data = json.loads(graph_row["graph_json"] or "{}")
            for item in graph_data.get("findings") or []:
                options = item.get("solutions")
                if isinstance(options, list) and options:
                    key = (str(item.get("rule_id") or ""), str(item.get("file_path") or ""), int(item.get("line") or 0))
                    solutions_by_location[key] = options
        except (TypeError, ValueError, AttributeError):
            solutions_by_location = {}
    result["findings"] = [
        {
            "id": f["id"],
            "rule_id": f["rule_id"],
            "severity": f["severity"],
            "title": f["title"],
            "message": f["message"],
            "file_path": f["file_path"],
            "line": f["line"],
            "column": f["column_number"],
            "end_line": f["end_line"],
            "end_column": f["end_column"],
            "evidence": _row_text(f, "evidence"),
            "explanation": _row_text(f, "explanation"),
            "impact": _row_text(f, "impact"),
            "suggested_fix": _row_text(f, "suggested_fix"),
            "best_action": _row_text(f, "best_action"),
            "solutions": solutions_by_location.get(
                (f["rule_id"], f["file_path"], int(f["line"] or 0)), []
            ),
            "fingerprint": f["fingerprint"],
        }
        for f in findings
    ]
    return result


def list_scans(user_id: str, limit: int = 20) -> list[dict[str, Any]]:
    with connection() as conn:
        rows = conn.execute(
            """
            SELECT s.*, CASE WHEN g.scan_id IS NULL THEN 0 ELSE 1 END AS graph_available
            FROM scans s LEFT JOIN repo_graphs g ON g.scan_id = s.id
            WHERE s.user_id = ? ORDER BY s.started_at DESC LIMIT ?
            """,
            (user_id, limit),
        ).fetchall()
    results = []
    for row in rows:
        item = dict(row)
        item["graph_available"] = bool(item.get("graph_available"))
        results.append(item)
    return results


def save_schema_scan(
    user_id: str,
    *,
    owner: str,
    repo: str,
    ref: str | None,
    source: str,
    tables: list[dict[str, Any]],
    relationships: list[dict[str, Any]],
    warnings: list[str],
) -> dict[str, Any]:
    scan_id = uuid.uuid4().hex
    now = _now()
    with connection() as conn:
        conn.execute(
            """
            INSERT INTO schema_scans
                (id, user_id, owner, repo, ref, source, status, table_count,
                 relationship_count, warnings, started_at, finished_at)
            VALUES (?, ?, ?, ?, ?, ?, 'complete', ?, ?, ?, ?, ?)
            """,
            (
                scan_id,
                user_id,
                owner,
                repo,
                ref,
                source,
                len(tables),
                len(relationships),
                json.dumps(warnings),
                now,
                now,
            ),
        )
        for table in tables:
            conn.execute(
                """
                INSERT INTO schema_tables
                    (id, scan_id, schema_name, table_name, primary_key_json,
                     columns_json, foreign_keys_json, indexes_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    uuid.uuid4().hex,
                    scan_id,
                    table["schema"],
                    table["name"],
                    json.dumps(table.get("primary_key", [])),
                    json.dumps(table.get("columns", [])),
                    json.dumps(table.get("foreign_keys", [])),
                    json.dumps(table.get("indexes", [])),
                ),
            )
        for rel in relationships:
            conn.execute(
                """
                INSERT INTO schema_relationships
                    (id, scan_id, from_schema, from_table, from_column,
                     to_schema, to_table, to_column, constraint_name)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    uuid.uuid4().hex,
                    scan_id,
                    rel.get("from_schema", "public"),
                    rel["from_table"],
                    rel["from_column"],
                    rel.get("to_schema", "public"),
                    rel["to_table"],
                    rel["to_column"],
                    rel.get("constraint_name", ""),
                ),
            )
    result = get_schema_scan(user_id, scan_id)
    assert result is not None
    return result


def get_schema_scan(user_id: str, scan_id: str) -> dict[str, Any] | None:
    with connection() as conn:
        scan = conn.execute(
            "SELECT * FROM schema_scans WHERE id = ? AND user_id = ?",
            (scan_id, user_id),
        ).fetchone()
        if not scan:
            return None
        tables = conn.execute(
            "SELECT * FROM schema_tables WHERE scan_id = ? ORDER BY schema_name, table_name",
            (scan_id,),
        ).fetchall()
        relationships = conn.execute(
            "SELECT * FROM schema_relationships WHERE scan_id = ? ORDER BY from_table, from_column",
            (scan_id,),
        ).fetchall()
    result = dict(scan)
    result["warnings"] = json.loads(result.get("warnings") or "[]")
    result["tables"] = [
        {
            "schema": t["schema_name"],
            "name": t["table_name"],
            "primary_key": json.loads(t["primary_key_json"]),
            "columns": json.loads(t["columns_json"]),
            "foreign_keys": json.loads(t["foreign_keys_json"]),
            "indexes": json.loads(t["indexes_json"]),
        }
        for t in tables
    ]
    result["relationships"] = [
        {
            "from_schema": r["from_schema"],
            "from_table": r["from_table"],
            "from_column": r["from_column"],
            "to_schema": r["to_schema"],
            "to_table": r["to_table"],
            "to_column": r["to_column"],
            "constraint_name": r["constraint_name"],
        }
        for r in relationships
    ]
    return result


def list_schema_scans(user_id: str, limit: int = 20) -> list[dict[str, Any]]:
    with connection() as conn:
        rows = conn.execute(
            "SELECT * FROM schema_scans WHERE user_id = ? ORDER BY started_at DESC LIMIT ?",
            (user_id, limit),
        ).fetchall()
    return [dict(row) for row in rows]


def latest_schema_scan_id(user_id: str) -> str | None:
    with connection() as conn:
        row = conn.execute(
            "SELECT id FROM schema_scans WHERE user_id = ? ORDER BY started_at DESC LIMIT 1",
            (user_id,),
        ).fetchone()
    return row["id"] if row else None


def diagnostic_snapshot() -> dict[str, Any]:
    """Non-secret database summary for debugging. Never returns a URL or key."""
    with connection() as conn:
        if db.is_postgres():
            rows = conn.execute(
                "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
            ).fetchall()
            tables = [r["tablename"] for r in rows]
        else:
            rows = conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
            ).fetchall()
            tables = [r["name"] for r in rows]
        counts = {}
        for table in tables:
            if table.startswith("sqlite_") or not table.isidentifier():
                continue
            counts[table] = conn.execute(
                f'SELECT COUNT(*) AS n FROM "{table}"'
            ).fetchone()["n"]
    return {"dialect": db.database_label(), "tables": counts}


# ---------------------------------------------------------------------------
# Repository graphs and visual workspaces
# ---------------------------------------------------------------------------


def save_repo_graph(scan_id: str, graph: dict[str, Any]) -> None:
    """Store the graph for a scan. One graph per scan; a repeated save replaces it."""
    with connection() as conn:
        conn.execute("DELETE FROM repo_graphs WHERE scan_id = ?", (scan_id,))
        conn.execute(
            "INSERT INTO repo_graphs (scan_id, graph_json, graph_hash, created_at) VALUES (?, ?, ?, ?)",
            (scan_id, json.dumps(graph), str(graph.get("hash") or ""), _now()),
        )


def get_repo_graph(scan_id: str) -> dict[str, Any] | None:
    with connection() as conn:
        row = conn.execute(
            "SELECT graph_json FROM repo_graphs WHERE scan_id = ?", (scan_id,)
        ).fetchone()
    if not row:
        return None
    try:
        return json.loads(row["graph_json"])
    except (TypeError, ValueError):
        return None


def _workspace_row(row: Any, *, with_graph: bool = True, with_document: bool = True) -> dict[str, Any]:
    item = dict(row)
    item["version"] = int(item.get("version") or 1)
    graph_json = item.pop("graph_json", None)
    document_json = item.pop("document_json", None)
    if with_graph:
        try:
            item["graph"] = json.loads(graph_json) if graph_json else None
        except (TypeError, ValueError):
            item["graph"] = None
    if with_document:
        try:
            item["document"] = json.loads(document_json) if document_json else None
        except (TypeError, ValueError):
            item["document"] = None
    return item


def create_workspace(
    user_id: str,
    *,
    name: str,
    source: str,
    owner: str,
    repo: str,
    ref: str | None,
    scan_id: str | None,
    root_path: str | None,
    graph: dict[str, Any],
    document: dict[str, Any],
) -> dict[str, Any]:
    workspace_id = uuid.uuid4().hex
    now = _now()
    graph_hash = str(graph.get("hash") or "")
    with connection() as conn:
        conn.execute(
            """
            INSERT INTO workspaces
                (id, user_id, name, source, owner, repo, ref, scan_id, root_path,
                 graph_hash, graph_json, document_json, version, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (
                workspace_id,
                user_id,
                name,
                source,
                owner,
                repo,
                ref,
                scan_id,
                root_path,
                graph_hash,
                json.dumps(graph),
                json.dumps(document),
                now,
                now,
            ),
        )
        conn.execute(
            """
            INSERT INTO workspace_snapshots
                (id, workspace_id, graph_hash, document_json, reason, created_at)
            VALUES (?, ?, ?, ?, 'initial', ?)
            """,
            (uuid.uuid4().hex, workspace_id, graph_hash, json.dumps(document), now),
        )
    workspace = get_workspace(user_id, workspace_id)
    assert workspace is not None
    return workspace


def get_workspace(user_id: str, workspace_id: str) -> dict[str, Any] | None:
    with connection() as conn:
        row = conn.execute(
            "SELECT * FROM workspaces WHERE id = ? AND user_id = ?",
            (workspace_id, user_id),
        ).fetchone()
    return _workspace_row(row) if row else None


def list_workspaces(user_id: str, limit: int = 50) -> list[dict[str, Any]]:
    with connection() as conn:
        rows = conn.execute(
            """
            SELECT id, user_id, name, source, owner, repo, ref, scan_id, root_path,
                   graph_hash, graph_json, document_json, version, created_at, updated_at
            FROM workspaces WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?
            """,
            (user_id, limit),
        ).fetchall()
        proposal_counts: dict[str, int] = {}
        for prow in conn.execute(
            """
            SELECT p.workspace_id AS workspace_id, COUNT(*) AS n
            FROM workspace_proposals p JOIN workspaces w ON w.id = p.workspace_id
            WHERE w.user_id = ? AND p.status IN ('proposed', 'ready', 'needs_ai')
            GROUP BY p.workspace_id
            """,
            (user_id,),
        ).fetchall():
            proposal_counts[prow["workspace_id"]] = int(prow["n"])
    results: list[dict[str, Any]] = []
    for row in rows:
        item = _workspace_row(row)
        document = item.get("document") or {}
        graph = item.get("graph") or {}
        boards = document.get("boards") or []
        cards = [card for board in boards for card in (board.get("cards") or [])]
        item.pop("document", None)
        item.pop("graph", None)
        item["stats"] = graph.get("stats") or {}
        item["frameworks"] = graph.get("frameworks") or []
        item["board_count"] = len(boards)
        item["card_count"] = len(cards)
        item["user_card_count"] = sum(1 for card in cards if not card.get("generated"))
        item["out_of_sync_count"] = sum(
            1 for card in cards if card.get("sync_state") == "out_of_sync" or card.get("missing")
        )
        item["pending_proposal_count"] = proposal_counts.get(item["id"], 0)
        results.append(item)
    return results


def update_workspace(
    user_id: str,
    workspace_id: str,
    *,
    expected_version: int,
    title: str | None,
    document: dict[str, Any],
    graph: dict[str, Any] | None = None,
    ref: str | None = None,
    scan_id: str | None = None,
) -> dict[str, Any] | None:
    """Update the document only if the client's version is current.

    Raises VersionConflict when another save or rescan changed the row first.
    """
    now = _now()
    with connection() as conn:
        if graph is not None:
            cursor = conn.execute(
                """
                UPDATE workspaces SET
                    name = COALESCE(?, name),
                    document_json = ?,
                    graph_json = ?,
                    graph_hash = ?,
                    scan_id = COALESCE(?, scan_id),
                    ref = COALESCE(?, ref),
                    version = version + 1,
                    updated_at = ?
                WHERE id = ? AND user_id = ? AND version = ?
                """,
                (
                    title,
                    json.dumps(document),
                    json.dumps(graph),
                    str(graph.get("hash") or ""),
                    scan_id,
                    ref,
                    now,
                    workspace_id,
                    user_id,
                    expected_version,
                ),
            )
        else:
            cursor = conn.execute(
                """
                UPDATE workspaces SET
                    name = COALESCE(?, name),
                    document_json = ?,
                    version = version + 1,
                    updated_at = ?
                WHERE id = ? AND user_id = ? AND version = ?
                """,
                (title, json.dumps(document), now, workspace_id, user_id, expected_version),
            )
        if cursor.rowcount == 0:
            row = conn.execute(
                "SELECT version FROM workspaces WHERE id = ? AND user_id = ?",
                (workspace_id, user_id),
            ).fetchone()
            if row is None:
                return None
            raise VersionConflict(int(row["version"]))
    return get_workspace(user_id, workspace_id)


def delete_workspace(user_id: str, workspace_id: str) -> bool:
    with connection() as conn:
        cursor = conn.execute(
            "DELETE FROM workspaces WHERE id = ? AND user_id = ?", (workspace_id, user_id)
        )
        return cursor.rowcount > 0


def add_workspace_snapshot(
    user_id: str, workspace_id: str, *, graph_hash: str, document: dict[str, Any], reason: str
) -> str | None:
    snapshot_id = uuid.uuid4().hex
    with connection() as conn:
        owned = conn.execute(
            "SELECT 1 AS ok FROM workspaces WHERE id = ? AND user_id = ?",
            (workspace_id, user_id),
        ).fetchone()
        if not owned:
            return None
        conn.execute(
            """
            INSERT INTO workspace_snapshots
                (id, workspace_id, graph_hash, document_json, reason, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (snapshot_id, workspace_id, graph_hash, json.dumps(document), reason[:80], _now()),
        )
    return snapshot_id


def list_workspace_snapshots(
    user_id: str, workspace_id: str, limit: int = 20
) -> list[dict[str, Any]]:
    with connection() as conn:
        rows = conn.execute(
            """
            SELECT s.id, s.workspace_id, s.graph_hash, s.reason, s.created_at
            FROM workspace_snapshots s JOIN workspaces w ON w.id = s.workspace_id
            WHERE s.workspace_id = ? AND w.user_id = ?
            ORDER BY s.created_at DESC LIMIT ?
            """,
            (workspace_id, user_id, limit),
        ).fetchall()
    return [dict(row) for row in rows]


def _proposal_row(row: Any) -> dict[str, Any]:
    item = dict(row)
    try:
        item["plan"] = json.loads(item.pop("plan_json", "{}") or "{}")
    except (TypeError, ValueError):
        item["plan"] = {}
    try:
        item["changes"] = json.loads(item.pop("changes_json", "[]") or "[]")
    except (TypeError, ValueError):
        item["changes"] = []
    return item


def create_proposal(
    user_id: str,
    workspace_id: str,
    *,
    title: str,
    intent: str,
    description: str,
    status: str,
    summary: str,
    plan: Any,
    changes: list[dict[str, Any]],
    base_version: int,
) -> dict[str, Any] | None:
    proposal_id = uuid.uuid4().hex
    now = _now()
    with connection() as conn:
        owned = conn.execute(
            "SELECT 1 AS ok FROM workspaces WHERE id = ? AND user_id = ?",
            (workspace_id, user_id),
        ).fetchone()
        if not owned:
            return None
        conn.execute(
            """
            INSERT INTO workspace_proposals
                (id, workspace_id, user_id, title, intent, description, status,
                 summary, plan_json, changes_json, base_version, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                proposal_id,
                workspace_id,
                user_id,
                title[:160],
                intent,
                description[:4000],
                status,
                summary[:4000],
                json.dumps(plan),
                json.dumps(changes),
                base_version,
                now,
                now,
            ),
        )
    return get_proposal(user_id, workspace_id, proposal_id)


def get_proposal(user_id: str, workspace_id: str, proposal_id: str) -> dict[str, Any] | None:
    with connection() as conn:
        row = conn.execute(
            """
            SELECT p.* FROM workspace_proposals p JOIN workspaces w ON w.id = p.workspace_id
            WHERE p.id = ? AND p.workspace_id = ? AND w.user_id = ?
            """,
            (proposal_id, workspace_id, user_id),
        ).fetchone()
    return _proposal_row(row) if row else None


def list_proposals(user_id: str, workspace_id: str, limit: int = 30) -> list[dict[str, Any]]:
    with connection() as conn:
        rows = conn.execute(
            """
            SELECT p.* FROM workspace_proposals p JOIN workspaces w ON w.id = p.workspace_id
            WHERE p.workspace_id = ? AND w.user_id = ?
            ORDER BY p.created_at DESC LIMIT ?
            """,
            (workspace_id, user_id, limit),
        ).fetchall()
    return [_proposal_row(row) for row in rows]


def update_proposal(
    user_id: str,
    workspace_id: str,
    proposal_id: str,
    *,
    status: str | None = None,
    summary: str | None = None,
    plan: Any = None,
    changes: list[dict[str, Any]] | None = None,
    applied_at: str | None = None,
) -> dict[str, Any] | None:
    existing = get_proposal(user_id, workspace_id, proposal_id)
    if not existing:
        return None
    final_plan = existing["plan"] if plan is None else plan
    final_changes = existing["changes"] if changes is None else changes
    with connection() as conn:
        conn.execute(
            """
            UPDATE workspace_proposals SET
                status = ?, summary = ?, plan_json = ?, changes_json = ?,
                applied_at = ?, updated_at = ?
            WHERE id = ? AND workspace_id = ? AND user_id = ?
            """,
            (
                status if status is not None else existing["status"],
                summary if summary is not None else existing["summary"],
                json.dumps(final_plan),
                json.dumps(final_changes),
                applied_at if applied_at is not None else existing.get("applied_at"),
                _now(),
                proposal_id,
                workspace_id,
                user_id,
            ),
        )
    return get_proposal(user_id, workspace_id, proposal_id)
