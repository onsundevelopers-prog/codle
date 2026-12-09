"""Read-only schema discovery from SQL/DDL files and table search.

This parser reads real migration files. It never connects to a customer
database and never reads customer rows. Live PostgreSQL/Supabase inspection is
a separate capability that is blocked until a correct project and safe
credentials are available.
"""

from __future__ import annotations

import io
import re
import tarfile
import uuid
from typing import Any
from urllib.parse import quote

import httpx

from app import github, store
from app.config import settings

MAX_SQL_FILES = 40
MAX_SQL_BYTES = 300_000
MAX_SQL_TEXT = 500_000
_NAME = r'(?:"[^"]+"|`[^`]+`|[A-Za-z_][A-Za-z0-9_$]*(?:\.[A-Za-z_][A-Za-z0-9_$]*)?)'
_CREATE_TABLE = re.compile(
    rf"CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?({_NAME})\s*\(",
    re.IGNORECASE,
)
_ALTER_FK = re.compile(
    rf"ALTER\s+TABLE\s+(?:ONLY\s+)?({_NAME})\s+ADD\s+(?:CONSTRAINT\s+({_NAME})\s+)?"
    rf"FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+({_NAME})\s*\(([^)]+)\)",
    re.IGNORECASE | re.DOTALL,
)
_CREATE_INDEX = re.compile(
    rf"CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?({_NAME})\s+ON\s+({_NAME})\s*\(([^)]+)\)",
    re.IGNORECASE,
)
_CONSTRAINT_WORDS = {
    "not",
    "null",
    "default",
    "primary",
    "references",
    "unique",
    "check",
    "constraint",
    "collate",
    "generated",
    "identity",
}


def _ident(value: str) -> str:
    value = value.strip()
    if (value.startswith('"') and value.endswith('"')) or (
        value.startswith("`") and value.endswith("`")
    ):
        value = value[1:-1]
    return value


def _split_name(value: str) -> tuple[str, str]:
    parts = [_ident(p) for p in value.split(".", 1)]
    if len(parts) == 2:
        return parts[0], parts[1]
    return "public", parts[0]


def _matching_paren(text: str, start: int) -> int:
    depth = 0
    quote_char = ""
    i = start
    while i < len(text):
        ch = text[i]
        if quote_char:
            if ch == quote_char:
                quote_char = ""
        elif ch in {"'", '"', "`"}:
            quote_char = ch
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0:
                return i
        i += 1
    return -1


def _split_top_level(body: str) -> list[str]:
    parts: list[str] = []
    start = 0
    depth = 0
    quote_char = ""
    for i, ch in enumerate(body):
        if quote_char:
            if ch == quote_char:
                quote_char = ""
            continue
        if ch in {"'", '"', "`"}:
            quote_char = ch
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth = max(0, depth - 1)
        elif ch == "," and depth == 0:
            parts.append(body[start:i].strip())
            start = i + 1
    tail = body[start:].strip()
    if tail:
        parts.append(tail)
    return parts


def _column_parts(part: str) -> tuple[str, str]:
    match = re.match(rf"^({_NAME})\s+(.+)$", part, re.DOTALL)
    if not match:
        return "", ""
    return _ident(match.group(1)), match.group(2).strip()


def _data_type(rest: str) -> str:
    words: list[str] = []
    for token in re.split(r"\s+", rest):
        if token.lower().strip("(),") in _CONSTRAINT_WORDS:
            break
        words.append(token)
    return " ".join(words).strip().rstrip(",")


def _column_from_part(part: str) -> dict[str, Any] | None:
    name, rest = _column_parts(part)
    if not name:
        return None
    upper = rest.upper()
    is_pk = "PRIMARY KEY" in upper
    nullable = "NOT NULL" not in upper
    default = ""
    match = re.search(r"\bDEFAULT\s+(.+?)(?:\s+(?:NOT\s+NULL|PRIMARY\s+KEY|REFERENCES|UNIQUE|CHECK)\b|$)", rest, re.IGNORECASE | re.DOTALL)
    if match:
        default = match.group(1).strip()
    ref = re.search(
        rf"\bREFERENCES\s+({_NAME})\s*(?:\(([^)]+)\))?",
        rest,
        re.IGNORECASE,
    )
    return {
        "name": name,
        "data_type": _data_type(rest).upper(),
        "nullable": nullable,
        "default": default or None,
        "primary_key": is_pk,
        "references": (
            {
                "table": ref.group(1),
                "column": (ref.group(2) or "id").strip(),
            }
            if ref
            else None
        ),
    }


def _parse_table(match: re.Match[str], sql: str) -> dict[str, Any] | None:
    open_paren = sql.find("(", match.start())
    close_paren = _matching_paren(sql, open_paren)
    if close_paren < 0:
        return None
    schema_name, table_name = _split_name(match.group(1))
    table = {
        "schema": schema_name,
        "name": table_name,
        "columns": [],
        "primary_key": [],
        "foreign_keys": [],
        "indexes": [],
    }
    for part in _split_top_level(sql[open_paren + 1:close_paren]):
        upper = part.upper()
        if upper.startswith("PRIMARY KEY"):
            pk = re.search(r"\(([^)]+)\)", part)
            if pk:
                table["primary_key"] = [
                    _ident(v) for v in pk.group(1).split(",") if v.strip()
                ]
            continue
        if upper.startswith("CONSTRAINT") or upper.startswith("FOREIGN KEY"):
            fk = re.search(
                rf"(?:CONSTRAINT\s+{_NAME}\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+({_NAME})\s*\(([^)]+)\)",
                part,
                re.IGNORECASE | re.DOTALL,
            )
            if fk:
                for local, remote in zip(
                    [_ident(v) for v in fk.group(1).split(",")],
                    [_ident(v) for v in fk.group(3).split(",")],
                ):
                    table["foreign_keys"].append(
                        {
                            "column": local,
                            "references_table": _ident(fk.group(2)),
                            "references_column": remote,
                            "constraint": "",
                        }
                    )
            continue
        if upper.startswith("UNIQUE") or upper.startswith("CHECK"):
            continue
        column = _column_from_part(part)
        if not column:
            continue
        if column.pop("primary_key"):
            table["primary_key"].append(column["name"])
        reference = column.pop("references")
        table["columns"].append(column)
        if reference:
            table["foreign_keys"].append(
                {
                    "column": column["name"],
                    "references_table": _ident(reference["table"]),
                    "references_column": _ident(reference["column"]),
                    "constraint": "",
                }
            )
    if not table["primary_key"]:
        table["primary_key"] = [
            c["name"] for c in table["columns"] if c["name"] in {"id", "uuid"}
        ][:1]
    return table


def _merge_table(existing: dict[str, Any], incoming: dict[str, Any]) -> None:
    names = {c["name"] for c in existing["columns"]}
    for column in incoming["columns"]:
        if column["name"] not in names:
            existing["columns"].append(column)
            names.add(column["name"])
    for key in incoming["primary_key"]:
        if key not in existing["primary_key"]:
            existing["primary_key"].append(key)
    known_fk = {
        (f["column"], f["references_table"], f["references_column"])
        for f in existing["foreign_keys"]
    }
    for fk in incoming["foreign_keys"]:
        marker = (fk["column"], fk["references_table"], fk["references_column"])
        if marker not in known_fk:
            existing["foreign_keys"].append(fk)
            known_fk.add(marker)
    for index in incoming["indexes"]:
        if index not in existing["indexes"]:
            existing["indexes"].append(index)


def parse_sql(sql: str) -> list[dict[str, Any]]:
    """Parse CREATE TABLE, ALTER TABLE FK and CREATE INDEX statements."""
    # Remove line comments outside strings in a conservative way.
    sql = re.sub(r"--[^\n]*", "", sql)
    tables: dict[str, dict[str, Any]] = {}
    for match in _CREATE_TABLE.finditer(sql):
        table = _parse_table(match, sql)
        if not table:
            continue
        key = f"{table['schema']}.{table['name']}"
        if key in tables:
            _merge_table(tables[key], table)
        else:
            tables[key] = table
    for match in _ALTER_FK.finditer(sql):
        schema_name, table_name = _split_name(match.group(1))
        key = f"{schema_name}.{table_name}"
        table = tables.setdefault(
            key,
            {
                "schema": schema_name,
                "name": table_name,
                "columns": [],
                "primary_key": [],
                "foreign_keys": [],
                "indexes": [],
            },
        )
        local_cols = [_ident(v) for v in match.group(3).split(",")]
        remote_cols = [_ident(v) for v in match.group(5).split(",")]
        for local, remote in zip(local_cols, remote_cols):
            table["foreign_keys"].append(
                {
                    "column": local,
                    "references_table": _ident(match.group(4)),
                    "references_column": remote,
                    "constraint": _ident(match.group(2) or ""),
                }
            )
    for match in _CREATE_INDEX.finditer(sql):
        schema_name, table_name = _split_name(match.group(2))
        key = f"{schema_name}.{table_name}"
        if key in tables:
            tables[key]["indexes"].append(
                {
                    "name": _ident(match.group(1)),
                    "columns": [_ident(v) for v in match.group(3).split(",")],
                }
            )
    return list(tables.values())


def find_tables(
    tables: list[dict[str, Any]], relationships: list[dict[str, Any]], query: str
) -> list[dict[str, Any]]:
    terms = [t for t in re.split(r"\W+", query.lower()) if len(t) >= 2]
    if not terms:
        return []
    results: list[dict[str, Any]] = []
    for table in tables:
        table_name = table["name"].lower()
        columns = table.get("columns", [])
        matched_columns = [
            c["name"]
            for c in columns
            if any(term in c["name"].lower() for term in terms)
        ]
        matched_table = any(term in table_name for term in terms)
        score = (3 if matched_table else 0) + len(matched_columns)
        if score == 0:
            continue
        results.append(
            {
                "schema": table["schema"],
                "table": table["name"],
                "columns": columns,
                "matched_columns": matched_columns,
                "primary_key": table.get("primary_key", []),
                "relationships": [
                    r
                    for r in relationships
                    if r["from_table"] == table["name"]
                    or r["to_table"] == table["name"]
                ],
                "score": score,
                "confidence": "high" if matched_table else "medium",
            }
        )
    return sorted(results, key=lambda item: (-item["score"], item["table"]))[:20]


def relationships_from_tables(tables: list[dict[str, Any]]) -> list[dict[str, Any]]:
    relationships: list[dict[str, Any]] = []
    for table in tables:
        for fk in table.get("foreign_keys", []):
            relationships.append(
                {
                    "from_schema": table["schema"],
                    "from_table": table["name"],
                    "from_column": fk["column"],
                    "to_table": _split_name(fk["references_table"])[1],
                    "to_column": fk["references_column"],
                    "constraint_name": fk.get("constraint", ""),
                }
            )
    return relationships


async def fetch_sql_sources(
    user_id: str, owner: str, repo: str, ref: str | None
) -> list[dict[str, str]]:
    """Fetch real SQL files from GitHub's source archive, without records."""
    token = github.connection_token(user_id)
    branch = ref or "HEAD"
    url = f"https://codeload.github.com/{quote(owner)}/{quote(repo)}/tar.gz/{quote(branch, safe='')}"
    headers = {"User-Agent": "Codle/0.1"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    async with httpx.AsyncClient(follow_redirects=True, timeout=90) as client:
        response = await client.get(url, headers=headers)
    if response.status_code == 401:
        raise github.GitHubError(401, "GitHub rejected the stored authorization.")
    if response.status_code == 404:
        raise github.GitHubError(404, "The repository or branch was not found.")
    if response.status_code >= 400:
        raise github.GitHubError(502, f"GitHub source archive returned HTTP {response.status_code}.")
    sources: list[dict[str, str]] = []
    with tarfile.open(fileobj=io.BytesIO(response.content), mode="r:gz") as archive:
        for member in archive:
            if not member.isfile() or member.size > MAX_SQL_BYTES:
                continue
            parts = member.name.split("/", 1)
            path = parts[1] if len(parts) == 2 else member.name
            if not path.lower().endswith(".sql") or any(
                p in {"node_modules", ".git", "vendor", "dist"} for p in path.split("/")
            ):
                continue
            handle = archive.extractfile(member)
            if not handle:
                continue
            try:
                sources.append({"path": path, "content": handle.read().decode("utf-8")})
            except UnicodeDecodeError:
                continue
            if len(sources) >= MAX_SQL_FILES:
                break
    return sources


def scan_sql(sql: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[str]]:
    if len(sql) > MAX_SQL_TEXT:
        raise ValueError("SQL input is too large.")
    tables = parse_sql(sql)
    relationships = relationships_from_tables(tables)
    warnings = [] if tables else ["No CREATE TABLE statement was found."]
    return tables, relationships, warnings
