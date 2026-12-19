"""PostgreSQL schema for the Codle API.

This is the single schema of the hosted product. The API is the only client:
it connects as the database owner with ``CODLE_DATABASE_URL``. Row Level
Security is enabled on every table with no policy, so the public Supabase
``anon`` / ``authenticated`` roles can read nothing even if the project URL and
publishable key are known. The owner role (the API) is not restricted by RLS.

Every statement is idempotent: the API applies this list on the first database
use of each process, and an operator can apply the same SQL by hand:

    backend/.venv/bin/python -m app.schema_postgres | psql "$CODLE_DATABASE_URL"

The tables and columns match ``app/store.py`` exactly (SQLite uses the same
shapes in ``store._sqlite_schema``).
"""

from __future__ import annotations

# Bump this when a statement below changes, so an existing database applies the
# new schema on the next cold start instead of skipping the whole list.
SCHEMA_VERSION = 3

TABLES: tuple[str, ...] = (
    "schema_migrations",
    "users",
    "github_connections",
    "oauth_states",
    "scans",
    "findings",
    "schema_scans",
    "schema_tables",
    "schema_relationships",
    "ai_settings",
    "repo_graphs",
    "workspaces",
    "workspace_snapshots",
    "workspace_proposals",
)

STATEMENTS: tuple[str, ...] = (
    """
    CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL DEFAULT '',
        name TEXT NOT NULL DEFAULT '',
        picture TEXT,
        plan TEXT NOT NULL DEFAULT 'free',
        github_login TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS github_connections (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        github_id BIGINT NOT NULL,
        login TEXT NOT NULL,
        token_encrypted TEXT NOT NULL,
        scopes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS oauth_states (
        state TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        origin TEXT
    )
    """,
    """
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
    )
    """,
    """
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
    )
    """,
    """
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
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS schema_tables (
        id TEXT PRIMARY KEY,
        scan_id TEXT NOT NULL REFERENCES schema_scans(id) ON DELETE CASCADE,
        schema_name TEXT NOT NULL,
        table_name TEXT NOT NULL,
        primary_key_json TEXT NOT NULL DEFAULT '[]',
        columns_json TEXT NOT NULL DEFAULT '[]',
        foreign_keys_json TEXT NOT NULL DEFAULT '[]',
        indexes_json TEXT NOT NULL DEFAULT '[]'
    )
    """,
    """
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
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS ai_settings (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        provider TEXT NOT NULL,
        model TEXT NOT NULL DEFAULT '',
        base_url TEXT NOT NULL DEFAULT '',
        key_encrypted TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    # Version 3: repository graphs, editable visual workspaces, snapshots and
    # proposals. Graph and document bodies are JSON text in both dialects.
    """
    CREATE TABLE IF NOT EXISTS repo_graphs (
        scan_id TEXT PRIMARY KEY REFERENCES scans(id) ON DELETE CASCADE,
        graph_json TEXT NOT NULL,
        graph_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
    )
    """,
    """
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
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS workspace_snapshots (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        graph_hash TEXT NOT NULL DEFAULT '',
        document_json TEXT NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
    )
    """,
    """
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
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_workspaces_user_updated ON workspaces(user_id, updated_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_workspace_snapshots_workspace ON workspace_snapshots(workspace_id, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_workspace_proposals_workspace ON workspace_proposals(workspace_id, created_at DESC)",
    # Databases created before the browser-origin column existed.
    "ALTER TABLE oauth_states ADD COLUMN IF NOT EXISTS origin TEXT",
    # Version 2: findings keep the evidence line and the plain-English detail
    # so a saved scan shows the same context as the live analysis.
    "ALTER TABLE findings ADD COLUMN IF NOT EXISTS evidence TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE findings ADD COLUMN IF NOT EXISTS explanation TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE findings ADD COLUMN IF NOT EXISTS impact TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE findings ADD COLUMN IF NOT EXISTS suggested_fix TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE findings ADD COLUMN IF NOT EXISTS best_action TEXT NOT NULL DEFAULT ''",
    "CREATE INDEX IF NOT EXISTS idx_scans_user_started ON scans(user_id, started_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_findings_scan ON findings(scan_id, severity, line)",
    "CREATE INDEX IF NOT EXISTS idx_schema_scans_user ON schema_scans(user_id, started_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_schema_tables_scan ON schema_tables(scan_id, schema_name, table_name)",
    "CREATE INDEX IF NOT EXISTS idx_oauth_states_created ON oauth_states(created_at)",
    # Deny-all RLS. The API connects as the table owner and is not restricted;
    # PostgREST clients with the publishable key are.
    *(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY" for table in TABLES),
    # Supabase grants table privileges to these roles by default. Remove them so
    # the public key cannot read Codle rows even if a policy is added later.
    """
    DO $$
    DECLARE
        role_name text;
        table_name text;
    BEGIN
        FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated']
        LOOP
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
                FOREACH table_name IN ARRAY ARRAY[
                    'users', 'github_connections', 'oauth_states', 'scans',
                    'findings', 'schema_scans', 'schema_tables',
                    'schema_relationships', 'ai_settings', 'repo_graphs',
                    'workspaces', 'workspace_snapshots', 'workspace_proposals',
                    'schema_migrations'
                ]
                LOOP
                    EXECUTE 'REVOKE ALL ON TABLE public.' || quote_ident(table_name)
                        || ' FROM ' || quote_ident(role_name);
                END LOOP;
            END IF;
        END LOOP;
    END
    $$
    """,
)


def ddl() -> str:
    """The full schema as one SQL script for a manual ``psql`` run."""
    return ";\n\n".join(statement.strip() for statement in STATEMENTS) + ";\n"


if __name__ == "__main__":  # pragma: no cover - operator convenience
    print(ddl())
