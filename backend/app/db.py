"""Database access for the Codle API.

Production uses PostgreSQL (Supabase Postgres or any Postgres) through
``CODLE_DATABASE_URL``. Local development and the test scripts keep SQLite
through ``CODLE_DB_PATH``, so offline work needs no service.

The API is the only database client. The browser never gets a database
credential. ``psycopg`` is imported only when a Postgres URL is configured, so
a SQLite-only checkout does not need the driver installed.
"""

from __future__ import annotations

import os
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

from app.config import settings


class DatabaseUnavailable(RuntimeError):
    """The configured database cannot be reached or used."""


def is_postgres() -> bool:
    return bool((settings.database_url or "").strip())


def database_label() -> str:
    return "postgresql" if is_postgres() else "sqlite"


def _base_dir() -> Path:
    return Path(__file__).resolve().parent.parent


def sqlite_path() -> Path:
    """Absolute path of the local SQLite file.

    ``data/codle.db`` is relative to the ``backend`` folder. A Vercel function
    has a read-only filesystem and only per-instance ``/tmp`` scratch space, so
    SQLite there would silently lose every row. Refuse it instead.
    """
    raw = os.getenv("CODLE_DB_PATH") or settings.db_path
    path = Path(raw)
    if path.is_absolute():
        return path
    if os.getenv("VERCEL"):
        raise DatabaseUnavailable(
            "CODLE_DATABASE_URL is required on Vercel. A local SQLite file does "
            "not persist in a serverless function."
        )
    return _base_dir() / path


class Cursor:
    """Small cursor wrapper that hides the placeholder difference.

    Store queries use ``?`` (the SQLite form). Postgres needs ``%s``. No query
    string, identifier or comment in this codebase contains a literal ``?``.
    """

    __slots__ = ("_cursor", "_postgres")

    def __init__(self, cursor: Any, *, postgres: bool) -> None:
        self._cursor = cursor
        self._postgres = postgres

    def execute(self, sql: str, params: Any = ()) -> "Cursor":
        self._cursor.execute(_adapt(sql) if self._postgres else sql, params)
        return self

    def executemany(self, sql: str, rows: Any) -> "Cursor":
        self._cursor.executemany(_adapt(sql) if self._postgres else sql, rows)
        return self

    def fetchone(self) -> Any:
        return self._cursor.fetchone()

    def fetchall(self) -> list[Any]:
        return self._cursor.fetchall()

    @property
    def rowcount(self) -> int:
        return int(self._cursor.rowcount)


class Connection:
    """Connection wrapper with the small surface the store uses."""

    def __init__(self, raw: Any, *, postgres: bool) -> None:
        self._raw = raw
        self._postgres = postgres

    def execute(self, sql: str, params: Any = ()) -> Cursor:
        cursor = self._raw.cursor()
        return Cursor(cursor, postgres=self._postgres).execute(sql, params)

    def executemany(self, sql: str, rows: Any) -> Cursor:
        cursor = self._raw.cursor()
        return Cursor(cursor, postgres=self._postgres).executemany(sql, rows)

    def executescript(self, script: str) -> None:
        if self._postgres:
            raise RuntimeError("executescript is SQLite-only; use the statement list")
        self._raw.executescript(script)

    def commit(self) -> None:
        self._raw.commit()

    def rollback(self) -> None:
        self._raw.rollback()

    def close(self) -> None:
        self._raw.close()


def _adapt(sql: str) -> str:
    return sql.replace("?", "%s")


def _connect_sqlite() -> Any:
    path = sqlite_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = sqlite3.connect(path, timeout=10)
    raw.row_factory = sqlite3.Row
    raw.execute("PRAGMA foreign_keys = ON")
    return raw


def _connect_postgres() -> Any:
    import psycopg
    from psycopg.rows import dict_row

    url = settings.database_url.strip()
    # Supabase's shared pooler runs in transaction mode: prepared statements
    # are not supported and a stale socket can hang a thawed function.
    # One short-lived connection per use, no preparation, a hard connect
    # timeout, and one retry after a dropped socket.
    last_error: Exception | None = None
    for attempt in range(2):
        try:
            return psycopg.connect(
                url,
                row_factory=dict_row,
                prepare_threshold=None,
                connect_timeout=10,
                application_name="codle-api",
            )
        except Exception as exc:  # psycopg.OperationalError and friends
            last_error = exc
            if attempt == 0:
                time.sleep(0.2)
    raise DatabaseUnavailable(
        "The database cannot be reached. Check CODLE_DATABASE_URL, the Supabase "
        "pooler port (6543) and sslmode=require."
    ) from last_error


def _connect() -> Connection:
    if is_postgres():
        return Connection(_connect_postgres(), postgres=True)
    return Connection(_connect_sqlite(), postgres=False)


@contextmanager
def connection() -> Iterator[Connection]:
    conn = _connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        try:
            conn.rollback()
        except Exception:
            pass
        raise
    finally:
        conn.close()
