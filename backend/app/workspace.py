"""Repository graph documents, editable visual workspaces and change-aware sync.

A workspace holds a document of boards, columns, cards and connectors plus the
repository graph it was generated from. User edits never change generated code:
layout and notes stay in the document. Rescans update generated cards by stable
source key and keep user edits.

Proposal generation and local apply live in ``app.workspace_proposals``.
"""

from __future__ import annotations

import copy
import hashlib
import json
import logging
import os
import posixpath
import re
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from app import github, store
from app.analysis.decision import enrich
from app.analysis.rules import run_rules
from app.config import settings
from app.local_auth import LOCAL_USER_ID
from app.repo_graph import (
    EXTENSION_LANGUAGES,
    build_repo_graph,
    is_sensitive_source_path,
    language_for_path,
    normalize_path,
)

logger = logging.getLogger("codle.workspace")

GENERATED_TEMPLATES = (
    "blueprint",
    "data_model",
    "user_flows",
    "findings",
    "work_in_progress",
    "environment",
)

SYNC_STATES = {
    "in_sync",
    "visual_only",
    "proposed",
    "ready_for_implementation",
    "implementing",
    "implemented",
    "verification_failed",
    "out_of_sync",
}

CARD_TYPES = {
    "note",
    "code",
    "table",
    "finding",
    "link",
    "checklist",
    "group",
    "route",
    "env",
    "service",
    "issue",
    "todo",
}

_LOCAL_SKIP_DIRS = {
    "node_modules",
    "vendor",
    "dist",
    "build",
    ".git",
    "__pycache__",
    ".next",
    ".nuxt",
    ".venv",
    "venv",
    "coverage",
    ".turbo",
    "target",
    "out",
    ".codle",
}
_LOCAL_MAX_FILES = 200
_LOCAL_MAX_FILE_BYTES = 512_000
_LOCAL_MAX_TOTAL_BYTES = 8_000_000
_LOCAL_SKIP_SUFFIXES = (
    ".lock",
    ".min.js",
    ".min.css",
    ".map",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".ico",
    ".pdf",
    ".zip",
    ".woff",
    ".woff2",
    ".ttf",
    ".mp4",
)


class WorkspaceError(Exception):
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


_ENV_ASSIGNMENT_RE = re.compile(r"^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=")


def _env_names_only(text: str) -> str:
    """Keep env variable names and drop every value or comment line."""
    names: list[str] = []
    for line in text.splitlines():
        match = _ENV_ASSIGNMENT_RE.match(line)
        if match:
            name = match.group(1)
            if name not in names:
                names.append(name)
    return "\n".join(f"{name}=" for name in names)


def _now() -> str:
    return datetime.now(UTC).isoformat()


def _sid(prefix: str, key: str) -> str:
    return f"{prefix}_{hashlib.sha1(key.encode('utf-8')).hexdigest()[:14]}"


def _newid(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:14]}"


def _clean_text(value: Any, max_len: int, default: str = "") -> str:
    if value is None:
        return default
    text = str(value).replace("\x00", "").strip() if max_len < 200 else str(value).replace("\x00", "")
    if not text and default:
        text = default
    return text[:max_len]


_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{3,8}$")


def _clean_color(value: Any) -> str | None:
    if isinstance(value, str) and _COLOR_RE.match(value.strip()):
        return value.strip()
    return None


def _signature(
    title: str, body: str, meta: dict[str, Any] | None, card_type: str, source_key: str | None
) -> str:
    clean = {
        k: v
        for k, v in (meta or {}).items()
        if k
        not in {
            "base_signature",
            "source_changed",
            "upstream",
            "last_proposal",
            "applied_proposal",
            "applied_at",
            "done_by_user",
        }
    }
    payload = json.dumps(
        {"title": title, "body": body, "meta": clean, "type": card_type, "source_key": source_key},
        sort_keys=True,
        default=str,
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:20]


def _make_card(
    template: str,
    column_id: str,
    card_type: str,
    title: str,
    body: str,
    source_key: str | None,
    *,
    meta: dict[str, Any] | None = None,
    position: int = 0,
    generated: bool = True,
    color: str | None = None,
    sync_state: str | None = None,
    now: str | None = None,
    card_id: str | None = None,
) -> dict[str, Any]:
    stamp = now or _now()
    card_meta = dict(meta or {})
    clean_title = _clean_text(title, 160, "Untitled")
    clean_body = _clean_text(body, 20_000)
    if generated and source_key:
        card_meta["base_signature"] = _signature(clean_title, clean_body, card_meta, card_type, source_key)
    if card_id is None:
        card_id = _sid("card", f"{template}:{source_key}") if generated and source_key else _newid("card")
    return {
        "id": card_id,
        "column_id": column_id,
        "type": card_type if card_type in CARD_TYPES else "note",
        "title": clean_title,
        "body": clean_body,
        "meta": card_meta,
        "source_key": source_key,
        "generated": generated,
        "edited": False,
        "protected": False,
        "missing": False,
        "color": _clean_color(color),
        "sync_state": sync_state or ("in_sync" if generated else "visual_only"),
        "done": False,
        "position": position,
        "created_at": stamp,
        "updated_at": stamp,
    }


def _make_column(template: str, key: str, title: str, position: int, color: str | None) -> dict[str, Any]:
    return {
        "id": _sid("col", f"{template}:{key}"),
        "title": title,
        "position": position,
        "color": _clean_color(color),
    }


def _make_board(
    template: str,
    title: str,
    description: str,
    position: int,
    columns: list[dict[str, Any]],
    cards: list[dict[str, Any]],
    connectors: list[dict[str, Any]],
    now: str,
) -> dict[str, Any]:
    return {
        "id": _sid("board", template),
        "template": template,
        "title": title,
        "description": description,
        "position": position,
        "columns": columns,
        "cards": cards,
        "connectors": connectors,
        "created_at": now,
        "updated_at": now,
    }


def _make_connector(
    template: str, from_card: str, to_card: str, label: str, style: str, source_key: str
) -> dict[str, Any]:
    return {
        "id": _sid("conn", f"{template}:{source_key}"),
        "from": from_card,
        "to": to_card,
        "label": _clean_text(label, 80),
        "style": "dashed" if style == "dashed" else "solid",
        "generated": True,
        "source_key": source_key,
    }


def _file_title(info: dict[str, Any]) -> str:
    routes = info.get("routes") or []
    if routes:
        first = f"{routes[0]['method']} {routes[0]['path']}"
        extra = f" +{len(routes) - 1}" if len(routes) > 1 else ""
        return first + extra
    return posixpath.basename(info["path"])


_ENTRY_NAMES = {
    "index.ts",
    "index.tsx",
    "index.js",
    "index.jsx",
    "main.py",
    "app.py",
    "main.ts",
    "main.js",
    "server.ts",
    "server.js",
    "page.tsx",
    "page.ts",
    "layout.tsx",
    "route.ts",
    "route.js",
    "__init__.py",
    "manage.py",
    "wsgi.py",
    "asgi.py",
}


def _blueprint_column(info: dict[str, Any]) -> str:
    path = info["path"]
    lower = path.lower()
    parts = lower.split("/")
    base = parts[-1]
    lang = info["language"]
    if info.get("is_test"):
        return "tests"
    if info.get("routes"):
        return "entry"
    if base in _ENTRY_NAMES and (len(parts) <= 2 or any(p in {"app", "pages", "routes", "src"} for p in parts[:2])):
        return "entry"
    if (
        lang in {"css", "scss", "less", "json", "yaml", "toml", "sql", "markdown"}
        or base.startswith(".env")
        or base.startswith(("requirements", "dockerfile", "vite.config", "next.config", "tsconfig", "eslint", "prettier"))
    ):
        return "config"
    if (
        any(p in {"components", "component", "pages", "views", "ui", "layouts", "styles", "templates"} for p in parts)
        or lang in {"vue", "svelte", "html"}
        or lower.endswith((".tsx", ".jsx"))
    ):
        return "ui"
    if (
        any(
            p
            in {
                "app",
                "backend",
                "server",
                "api",
                "routes",
                "routers",
                "services",
                "lib",
                "utils",
                "models",
                "handlers",
                "core",
                "controllers",
                "data",
                "dao",
                "db",
                "database",
                "middleware",
                "src",
            }
            for p in parts
        )
        or lang in {"python", "go", "rust", "java", "php", "ruby", "csharp", "c", "cpp"}
    ):
        return "services"
    return "tests"


def _blueprint_score(info: dict[str, Any]) -> int:
    base = posixpath.basename(info["path"])
    score = len(info.get("routes") or []) * 12 + len(info.get("imported_by") or []) * 3
    score += 8 if base in _ENTRY_NAMES else 0
    score += 4 if info["path"].count("/") <= 1 else 0
    if info["language"] in {"typescript", "python", "javascript"}:
        score += 1
    return score


def generate_workspace_document(
    graph: dict[str, Any],
    *,
    owner: str = "",
    repo: str = "",
    ref: str | None = None,
    source: str = "github",
) -> dict[str, Any]:
    """Generate the pre-made boards from real graph facts only."""
    now = _now()
    boards: list[dict[str, Any]] = []
    stats = graph.get("stats") or {}

    # 1. Blueprint -----------------------------------------------------------
    all_files = graph.get("files") or []
    ranked = sorted(all_files, key=lambda item: (-_blueprint_score(item), item["path"]))
    shown = ranked[:150]
    col_defs = [
        ("entry", "Entry points", "#5be3b0"),
        ("ui", "UI & pages", "#8bd3ff"),
        ("services", "Modules & services", "#b7f7d8"),
        ("config", "Data & config", "#f5c56b"),
        ("tests", "Tests & other", "#9aa8b6"),
    ]
    columns = [
        _make_column("blueprint", key, title, position, color)
        for position, (key, title, color) in enumerate(col_defs)
    ]
    col_by_key = {key: col["id"] for key, col in zip([c[0] for c in col_defs], columns)}
    cards: list[dict[str, Any]] = []
    card_by_file: dict[str, str] = {}
    counters: dict[str, int] = {key: 0 for key, _, _ in col_defs}
    for info in shown:
        col_key = _blueprint_column(info)
        col_id = col_by_key[col_key]
        pos = counters[col_key]
        counters[col_key] += 1
        file_k = info["key"]
        route_text = ", ".join(f"{r['method']} {r['path']}" for r in (info.get("routes") or [])[:4])
        body_parts = [info["path"], f"{info['language']} · {info['lines']} lines"]
        if info.get("imported_by"):
            body_parts.append(f"imported by {len(info['imported_by'])}")
        card = _make_card(
            "blueprint",
            col_id,
            "code",
            _file_title(info),
            "\n".join(body_parts),
            file_k,
            meta={
                "path": info["path"],
                "language": info["language"],
                "lines": info["lines"],
                "routes": route_text,
                "exports": info.get("exports") or [],
                "imported_by": info.get("imported_by") or [],
                "is_test": bool(info.get("is_test")),
                "file_key": file_k,
            },
            position=pos,
            now=now,
        )
        cards.append(card)
        card_by_file[file_k] = card["id"]

    connectors: list[dict[str, Any]] = []
    edges = sorted(graph.get("imports") or [], key=lambda e: (e["from"], e["to"]))
    for edge in edges:
        if len(connectors) >= 240:
            break
        from_card = card_by_file.get(edge["from"])
        to_card = card_by_file.get(edge["to"])
        if not from_card or not to_card or from_card == to_card:
            continue
        spec = str(edge.get("specifier") or "imports")
        label = spec if len(spec) <= 34 else "imports"
        source_key = f"import:{edge['from']}->{edge['to']}"
        connectors.append(
            _make_connector("blueprint", from_card, to_card, label, "solid", source_key)
        )
    hidden_count = max(0, len(all_files) - len(shown))
    description = (
        f"{len(shown)} of {len(all_files)} source files, grouped by role. Arrows are real import links."
        + (f" {hidden_count} lower-priority files are not shown." if hidden_count else "")
    )
    boards.append(
        _make_board(
            "blueprint",
            "Blueprint",
            description,
            0,
            columns,
            cards,
            connectors,
            now,
        )
    )

    # 2. Data model ----------------------------------------------------------
    tables = graph.get("tables") or []
    if tables:
        unique_tables: dict[str, dict[str, Any]] = {}
        for table in tables:
            unique_tables.setdefault(table["key"], table)
        table_list = sorted(unique_tables.values(), key=lambda t: (t["schema"], t["name"]))
        schemas: list[str] = []
        for table in table_list:
            if table["schema"] not in schemas:
                schemas.append(table["schema"])
        schemas = schemas[:5]
        schema_cols = [
            _make_column("data_model", f"schema:{name}", name, idx, "#a78bfa")
            for idx, name in enumerate(schemas)
        ]
        fallback_col = schema_cols[0]["id"]
        col_for_schema = {name: col["id"] for name, col in zip(schemas, schema_cols)}
        t_cards: list[dict[str, Any]] = []
        t_card_by_key: dict[str, str] = {}
        positions: dict[str, int] = {}
        for table in table_list:
            col_id = col_for_schema.get(table["schema"], fallback_col)
            pos = positions.get(col_id, 0)
            positions[col_id] = pos + 1
            columns_list = table.get("columns") or []
            col_lines = []
            for col in columns_list[:10]:
                pk = " PK" if col.get("name") in (table.get("primary_key") or []) else ""
                nullable = "?" if col.get("nullable") else ""
                col_lines.append(f"{col.get('name', '?')}{nullable} {col.get('data_type', col.get('type', ''))}{pk}".strip())
            if len(columns_list) > 10:
                col_lines.append(f"… {len(columns_list) - 10} more columns")
            body = f"{table['schema']}.{table['name']}\n" + "\n".join(col_lines)
            card = _make_card(
                "data_model",
                col_id,
                "table",
                f"{table['schema']}.{table['name']}",
                body,
                table["key"],
                meta={
                    "schema": table["schema"],
                    "name": table["name"],
                    "columns": columns_list,
                    "primary_key": table.get("primary_key") or [],
                    "foreign_keys": table.get("foreign_keys") or [],
                    "indexes": table.get("indexes") or [],
                    "file_path": table.get("file_path") or "",
                    "file_key": table.get("file") or "",
                },
                position=pos,
                color="#a78bfa",
                now=now,
            )
            t_cards.append(card)
            t_card_by_key[table["key"]] = card["id"]
        t_connectors: list[dict[str, Any]] = []
        for rel in graph.get("relationships") or []:
            a = t_card_by_key.get(rel.get("from_key"))
            b = t_card_by_key.get(rel.get("to_key"))
            if a and b and a != b and len(t_connectors) < 200:
                source_key = f"fk:{rel.get('from_key')}->{rel.get('to_key')}"
                t_connectors.append(
                    _make_connector(
                        "data_model",
                        a,
                        b,
                        f"{rel['from_column']} → {rel['to_column']}",
                        "solid",
                        source_key,
                    )
                )
        boards.append(
            _make_board(
                "data_model",
                "Data model",
                f"{len(table_list)} table{'s' if len(table_list) != 1 else ''} and {len(t_connectors)} foreign-key links from real SQL files. No database rows are read.",
                len(boards),
                schema_cols,
                t_cards,
                t_connectors,
                now,
            )
        )

    # 3. User flows ----------------------------------------------------------
    routes = graph.get("routes") or []
    if routes:
        flow_cols = [
            _make_column("user_flows", "pages", "Pages & screens", 0, "#8bd3ff"),
            _make_column("user_flows", "api", "API endpoints", 1, "#5be3b0"),
            _make_column("user_flows", "handlers", "Handlers", 2, "#b7f7d8"),
        ]
        flow_col_by_key = {"pages": flow_cols[0]["id"], "api": flow_cols[1]["id"], "handlers": flow_cols[2]["id"]}
        flow_cards: list[dict[str, Any]] = []
        flow_connectors: list[dict[str, Any]] = []
        handler_card_by_file: dict[str, str] = {}
        flow_positions: dict[str, int] = {"pages": 0, "api": 0, "handlers": 0}
        files_by_path = {f["path"]: f for f in all_files}
        for route in routes[:140]:
            file_path = route.get("file_path") or ""
            file_k = route.get("file") or (f"file:{file_path}" if file_path else "")
            is_api = route["path"].startswith("/api") or route["method"] != "GET" or route.get("framework") in {"python", "express"}
            col_key = "api" if is_api else "pages"
            pos = flow_positions[col_key]
            flow_positions[col_key] += 1
            route_card = _make_card(
                "user_flows",
                flow_col_by_key[col_key],
                "route",
                f"{route['method']} {route['path']}",
                f"{file_path}:{route.get('line', 1)}" + (f" · {route.get('handler')}" if route.get("handler") else ""),
                route["key"],
                meta={
                    "method": route["method"],
                    "path": route["path"],
                    "file_path": file_path,
                    "file_key": file_k,
                    "line": route.get("line", 1),
                    "handler": route.get("handler") or "",
                    "framework": route.get("framework") or "",
                },
                position=pos,
                color="#5be3b0" if is_api else "#8bd3ff",
                now=now,
            )
            flow_cards.append(route_card)
            if file_k and file_path:
                handler_card_id = handler_card_by_file.get(file_k)
                if handler_card_id is None:
                    h_pos = flow_positions["handlers"]
                    flow_positions["handlers"] += 1
                    info = files_by_path.get(file_path) or {}
                    handler_card = _make_card(
                        "user_flows",
                        flow_col_by_key["handlers"],
                        "code",
                        posixpath.basename(file_path),
                        f"{file_path}\n{(info.get('language') or language_for_path(file_path))} · {info.get('lines', 0)} lines",
                        file_k,
                        meta={
                            "path": file_path,
                            "language": info.get("language") or language_for_path(file_path),
                            "lines": info.get("lines", 0),
                            "file_key": file_k,
                        },
                        position=h_pos,
                        now=now,
                    )
                    flow_cards.append(handler_card)
                    handler_card_by_file[file_k] = handler_card["id"]
                    handler_card_id = handler_card["id"]
                if len(flow_connectors) < 160:
                    flow_connectors.append(
                        _make_connector(
                            "user_flows",
                            route_card["id"],
                            handler_card_id,
                            route.get("handler") or "handled in",
                            "solid",
                            f"flow:{route['key']}->{file_k}",
                        )
                    )
        boards.append(
            _make_board(
                "user_flows",
                "User flows",
                f"{len(routes)} route{'s' if len(routes) != 1 else ''} found by static parsing. Arrows link each route to its handler file.",
                len(boards),
                flow_cols,
                flow_cards,
                flow_connectors,
                now,
            )
        )

    # 4. Findings ------------------------------------------------------------
    findings = graph.get("findings") or []
    if findings:
        f_cols = [
            _make_column("findings", "critical", "Critical", 0, "#ff6b6b"),
            _make_column("findings", "warning", "Warnings", 1, "#f5c56b"),
            _make_column("findings", "suggestions", "Suggestions", 2, "#9aa8b6"),
        ]
        f_col_by_sev = {"critical": f_cols[0]["id"], "warning": f_cols[1]["id"]}
        f_cards: list[dict[str, Any]] = []
        f_positions: dict[str, int] = {}
        for finding in findings[:400]:
            sev = str(finding.get("severity") or "warning").lower()
            col_id = f_col_by_sev.get(sev, f_cols[2]["id"])
            pos = f_positions.get(col_id, 0)
            f_positions[col_id] = pos + 1
            body_lines = [str(finding.get("message") or "")]
            if finding.get("impact"):
                body_lines.append(f"Why it matters: {finding['impact']}")
            if finding.get("best_action") or finding.get("suggested_fix"):
                body_lines.append(f"Fix: {finding.get('best_action') or finding.get('suggested_fix')}")
            card = _make_card(
                "findings",
                col_id,
                "finding",
                finding.get("title") or finding.get("rule_id") or "Finding",
                "\n".join(line for line in body_lines if line),
                finding["key"],
                meta={
                    "rule_id": finding.get("rule_id") or "",
                    "severity": sev,
                    "file_path": finding.get("file_path") or "",
                    "line": finding.get("line") or 1,
                    "evidence": finding.get("evidence") or "",
                    "explanation": finding.get("explanation") or "",
                    "impact": finding.get("impact") or "",
                    "suggested_fix": finding.get("suggested_fix") or "",
                    "best_action": finding.get("best_action") or "",
                    "solutions": finding.get("solutions") or [],
                    "fingerprint": finding.get("fingerprint") or "",
                },
                position=pos,
                color={"critical": "#ff6b6b", "warning": "#f5c56b"}.get(sev, "#9aa8b6"),
                now=now,
            )
            f_cards.append(card)
        boards.append(
            _make_board(
                "findings",
                "Findings",
                f"{len(findings)} rule-backed finding{'s' if len(findings) != 1 else ''} from the scan. Cards use the rule id, line and evidence from the repository.",
                len(boards),
                f_cols,
                f_cards,
                [],
                now,
            )
        )

    # 5. Work in progress ----------------------------------------------------
    todos = [
        f for f in findings if str(f.get("rule_id") or "").startswith("todo")
    ]
    issues = graph.get("issues") or []
    if todos or issues:
        wip_cols = [
            _make_column("work_in_progress", "todos", "TODOs & fixes", 0, "#f5c56b"),
            _make_column("work_in_progress", "architecture", "Architecture notes", 1, "#ff9f7a"),
            _make_column("work_in_progress", "notes", "Notes & decisions", 2, "#5be3b0"),
        ]
        wip_cards: list[dict[str, Any]] = []
        positions: dict[str, int] = {}
        for finding in todos[:120]:
            pos = positions.get(wip_cols[0]["id"], 0)
            positions[wip_cols[0]["id"]] = pos + 1
            wip_cards.append(
                _make_card(
                    "work_in_progress",
                    wip_cols[0]["id"],
                    "todo",
                    finding.get("title") or "TODO",
                    str(finding.get("message") or ""),
                    finding["key"],
                    meta={
                        "rule_id": finding.get("rule_id") or "",
                        "severity": finding.get("severity") or "suggestion",
                        "file_path": finding.get("file_path") or "",
                        "line": finding.get("line") or 1,
                        "evidence": finding.get("evidence") or "",
                    },
                    position=pos,
                    color="#f5c56b",
                    now=now,
                )
            )
        for issue in issues[:80]:
            pos = positions.get(wip_cols[1]["id"], 0)
            positions[wip_cols[1]["id"]] = pos + 1
            sev = issue.get("severity") or "info"
            wip_cards.append(
                _make_card(
                    "work_in_progress",
                    wip_cols[1]["id"],
                    "issue",
                    issue.get("title") or "Architecture note",
                    issue.get("detail") or "",
                    issue["key"],
                    meta={
                        "kind": issue.get("kind") or "",
                        "severity": sev,
                        "files": issue.get("files") or [],
                    },
                    position=pos,
                    color={"critical": "#ff6b6b", "warning": "#f5c56b"}.get(sev, "#ff9f7a"),
                    now=now,
                )
            )
        boards.append(
            _make_board(
                "work_in_progress",
                "Work in progress",
                "Open markers from code, architecture notes from static analysis, and a column for your own notes and decisions.",
                len(boards),
                wip_cols,
                wip_cards,
                [],
                now,
            )
        )

    # 6. Environment ---------------------------------------------------------
    envs = graph.get("env") or []
    services = graph.get("services") or []
    if envs or services:
        env_cols = [
            _make_column("environment", "env", "Environment variables", 0, "#f5c56b"),
            _make_column("environment", "services", "Services & integrations", 1, "#5be3b0"),
        ]
        env_cards: list[dict[str, Any]] = []
        positions = {}
        for entry in envs[:120]:
            pos = positions.get(env_cols[0]["id"], 0)
            positions[env_cols[0]["id"]] = pos + 1
            meta = {
                "name": entry["name"],
                "files": entry.get("files") or [],
                "examples": entry.get("examples") or [],
                "used_in_code": bool(entry.get("used_in_code")),
                "example": bool(entry.get("example")),
            }
            body_bits = []
            if meta["files"]:
                body_bits.append("Used in: " + ", ".join(meta["files"][:4]))
            if meta["examples"]:
                body_bits.append("Listed in: " + ", ".join(meta["examples"][:2]))
            if not body_bits:
                body_bits.append("Name only. Values are never read or shown.")
            env_cards.append(
                _make_card(
                    "environment",
                    env_cols[0]["id"],
                    "env",
                    entry["name"],
                    "\n".join(body_bits),
                    entry["key"],
                    meta=meta,
                    position=pos,
                    color="#f5c56b",
                    now=now,
                )
            )
        for svc in services[:60]:
            pos = positions.get(env_cols[1]["id"], 0)
            positions[env_cols[1]["id"]] = pos + 1
            env_cards.append(
                _make_card(
                    "environment",
                    env_cols[1]["id"],
                    "service",
                    svc["name"],
                    ", ".join(svc.get("packages") or []) + f"\nUsed by {len(svc.get('files') or [])} file(s)",
                    svc["key"],
                    meta={
                        "packages": svc.get("packages") or [],
                        "files": svc.get("files") or [],
                        "count": svc.get("count") or 0,
                    },
                    position=pos,
                    color="#5be3b0",
                    now=now,
                )
            )
        boards.append(
            _make_board(
                "environment",
                "Environment",
                "Env var names (never values) and services detected from real imports.",
                len(boards),
                env_cols,
                env_cards,
                [],
                now,
            )
        )

    return {
        "schema_version": 1,
        "source": source,
        "repo": f"{owner}/{repo}".strip("/"),
        "generated_at": now,
        "updated_at": now,
        "boards": boards,
        "removed": [],
    }


# ---------------------------------------------------------------------------
# Validation and persistence
# ---------------------------------------------------------------------------


def _validate_boards(boards: Any) -> list[dict[str, Any]]:
    if not isinstance(boards, list):
        raise WorkspaceError(422, "boards must be a list.")
    if len(boards) > 30:
        raise WorkspaceError(422, "A workspace can have at most 30 boards.")
    clean_boards: list[dict[str, Any]] = []
    board_ids: set[str] = set()
    for b_index, raw in enumerate(boards):
        if not isinstance(raw, dict):
            raise WorkspaceError(422, f"Board {b_index + 1} is not an object.")
        board_id = _clean_text(raw.get("id"), 80) or _newid("board")
        if board_id in board_ids:
            raise WorkspaceError(422, f"Duplicate board id: {board_id}")
        board_ids.add(board_id)
        template = _clean_text(raw.get("template"), 40, "custom")
        title = _clean_text(raw.get("title"), 120, "Untitled board")
        description = _clean_text(raw.get("description"), 500)
        try:
            board_pos = int(raw.get("position", b_index))
        except (TypeError, ValueError):
            board_pos = b_index

        raw_columns = raw.get("columns") if isinstance(raw.get("columns"), list) else []
        if len(raw_columns) > 20:
            raise WorkspaceError(422, "A board can have at most 20 columns.")
        columns: list[dict[str, Any]] = []
        col_ids: set[str] = set()
        for c_index, col in enumerate(raw_columns):
            if not isinstance(col, dict):
                continue
            col_id = _clean_text(col.get("id"), 80) or _newid("col")
            if col_id in col_ids:
                raise WorkspaceError(422, f"Duplicate column id: {col_id}")
            col_ids.add(col_id)
            try:
                col_pos = int(col.get("position", c_index))
            except (TypeError, ValueError):
                col_pos = c_index
            columns.append(
                {
                    "id": col_id,
                    "title": _clean_text(col.get("title"), 120, "Untitled column"),
                    "position": col_pos,
                    "color": _clean_color(col.get("color")),
                }
            )
        if not columns:
            columns.append(
                {"id": _newid("col"), "title": "Notes", "position": 0, "color": "#5be3b0"}
            )
            col_ids.add(columns[0]["id"])
        first_col = columns[0]["id"]

        raw_cards = raw.get("cards") if isinstance(raw.get("cards"), list) else []
        if len(raw_cards) > 400:
            raise WorkspaceError(422, "A board can have at most 400 cards.")
        cards: list[dict[str, Any]] = []
        card_ids: set[str] = set()
        for k_index, card in enumerate(raw_cards):
            if not isinstance(card, dict):
                continue
            card_id = _clean_text(card.get("id"), 80) or _newid("card")
            if card_id in card_ids:
                raise WorkspaceError(422, f"Duplicate card id: {card_id}")
            card_ids.add(card_id)
            column_id = _clean_text(card.get("column_id"), 80)
            if column_id not in col_ids:
                column_id = first_col
            card_type = _clean_text(card.get("type"), 20, "note")
            if card_type not in CARD_TYPES:
                card_type = "note"
            meta = card.get("meta") if isinstance(card.get("meta"), dict) else {}
            try:
                if len(json.dumps(meta, default=str)) > 60_000:
                    meta = {}
            except (TypeError, ValueError):
                meta = {}
            generated = bool(card.get("generated"))
            edited = bool(card.get("edited"))
            protected = bool(card.get("protected"))
            missing = bool(card.get("missing"))
            sync_state = _clean_text(card.get("sync_state"), 40, "")
            if sync_state not in SYNC_STATES:
                sync_state = "in_sync" if generated else "visual_only"
            if not generated and sync_state == "in_sync":
                sync_state = "visual_only"
            if edited and sync_state == "in_sync":
                sync_state = "visual_only"
            if missing:
                sync_state = "out_of_sync"
            source_key = _clean_text(card.get("source_key"), 300) or None
            try:
                position = int(card.get("position", k_index))
            except (TypeError, ValueError):
                position = k_index
            stamp = _clean_text(card.get("updated_at"), 40) or _now()
            cards.append(
                {
                    "id": card_id,
                    "column_id": column_id,
                    "type": card_type,
                    "title": _clean_text(card.get("title"), 160, "Untitled"),
                    "body": _clean_text(card.get("body"), 20_000),
                    "meta": meta,
                    "source_key": source_key,
                    "generated": generated,
                    "edited": edited,
                    "protected": protected,
                    "missing": missing,
                    "color": _clean_color(card.get("color")),
                    "sync_state": sync_state,
                    "done": bool(card.get("done")),
                    "position": position,
                    "created_at": _clean_text(card.get("created_at"), 40) or stamp,
                    "updated_at": stamp,
                }
            )

        raw_connectors = raw.get("connectors") if isinstance(raw.get("connectors"), list) else []
        if len(raw_connectors) > 600:
            raise WorkspaceError(422, "A board can have at most 600 connectors.")
        connectors: list[dict[str, Any]] = []
        conn_ids: set[str] = set()
        for conn in raw_connectors:
            if not isinstance(conn, dict):
                continue
            conn_id = _clean_text(conn.get("id"), 80) or _newid("conn")
            if conn_id in conn_ids:
                raise WorkspaceError(422, f"Duplicate connector id: {conn_id}")
            conn_ids.add(conn_id)
            from_id = _clean_text(conn.get("from"), 80)
            to_id = _clean_text(conn.get("to"), 80)
            if from_id not in card_ids or to_id not in card_ids:
                raise WorkspaceError(422, "A connector points to a card that is not on this board.")
            if from_id == to_id:
                raise WorkspaceError(422, "A connector cannot link a card to itself.")
            connectors.append(
                {
                    "id": conn_id,
                    "from": from_id,
                    "to": to_id,
                    "label": _clean_text(conn.get("label"), 80),
                    "style": "dashed" if conn.get("style") == "dashed" else "solid",
                    "generated": bool(conn.get("generated")),
                    "source_key": _clean_text(conn.get("source_key"), 300) or None,
                    "applied_at": _clean_text(conn.get("applied_at"), 40) or None,
                }
            )
        clean_boards.append(
            {
                "id": board_id,
                "template": template,
                "title": title,
                "description": description,
                "position": board_pos,
                "columns": columns,
                "cards": cards,
                "connectors": connectors,
                "created_at": _clean_text(raw.get("created_at"), 40) or _now(),
                "updated_at": _now(),
            }
        )
    return clean_boards


def _validate_removed(removed: Any) -> list[dict[str, Any]]:
    if not isinstance(removed, list):
        return []
    clean: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in removed[:300]:
        if not isinstance(item, dict):
            continue
        kind = item.get("kind") if item.get("kind") in {"card", "connector"} else "card"
        source_key = _clean_text(item.get("source_key"), 300)
        if not source_key or source_key in seen:
            continue
        seen.add(source_key)
        clean.append(
            {
                "kind": kind,
                "source_key": source_key,
                "board_id": _clean_text(item.get("board_id"), 80),
                "title": _clean_text(item.get("title"), 160),
                "removed_at": _clean_text(item.get("removed_at"), 40) or _now(),
            }
        )
    return clean


def _workspace_payload(ws: dict[str, Any]) -> dict[str, Any]:
    graph = ws.get("graph") or {}
    payload = dict(ws)
    payload["stats"] = graph.get("stats") or {}
    payload["frameworks"] = graph.get("frameworks") or []
    payload["proposals"] = store.list_proposals(ws["user_id"], ws["id"])
    payload["snapshots"] = store.list_workspace_snapshots(ws["user_id"], ws["id"])
    return payload


def get_workspace_payload(user_id: str, workspace_id: str) -> dict[str, Any]:
    ws = store.get_workspace(user_id, workspace_id)
    if not ws:
        raise WorkspaceError(404, "Workspace not found.")
    return _workspace_payload(ws)


def list_workspaces(user_id: str) -> list[dict[str, Any]]:
    return store.list_workspaces(user_id)


def create_workspace_from_scan(user_id: str, scan_id: str, name: str | None = None) -> dict[str, Any]:
    scan = store.get_scan(user_id, scan_id)
    if not scan:
        raise WorkspaceError(404, "Scan not found.")
    graph = store.get_repo_graph(scan_id)
    if not graph:
        raise WorkspaceError(
            409,
            "This scan has no repository map. Run a new repository scan to build the map.",
        )
    if not graph.get("files"):
        raise WorkspaceError(
            409,
            "The scan found no supported source files, so there is no map to build.",
        )
    document = generate_workspace_document(
        graph,
        owner=scan.get("owner", ""),
        repo=scan.get("repo", ""),
        ref=scan.get("ref"),
        source="github",
    )
    title = name or f"{scan['owner']}/{scan['repo']}"
    ws = store.create_workspace(
        user_id,
        name=title,
        source="github",
        owner=scan["owner"],
        repo=scan["repo"],
        ref=scan.get("ref"),
        scan_id=scan_id,
        root_path=None,
        graph=graph,
        document=document,
    )
    return _workspace_payload(ws)


def update_workspace(
    user_id: str,
    workspace_id: str,
    *,
    expected_version: int,
    title: str | None,
    boards: list[dict[str, Any]],
    removed: list[dict[str, Any]],
) -> dict[str, Any]:
    ws = store.get_workspace(user_id, workspace_id)
    if not ws:
        raise WorkspaceError(404, "Workspace not found.")
    clean_boards = _validate_boards(boards)
    clean_removed = _validate_removed(removed)
    document = copy.deepcopy(ws.get("document") or {})
    document["boards"] = clean_boards
    document["removed"] = clean_removed
    document["updated_at"] = _now()
    try:
        updated = store.update_workspace(
            user_id,
            workspace_id,
            expected_version=expected_version,
            title=title,
            document=document,
        )
    except store.VersionConflict as exc:
        raise WorkspaceError(
            409,
            f"The map changed in another tab (current version {exc.current_version}). Reload the latest map.",
        ) from exc
    if not updated:
        raise WorkspaceError(404, "Workspace not found.")
    return _workspace_payload(updated)


def delete_workspace(user_id: str, workspace_id: str) -> None:
    if not store.delete_workspace(user_id, workspace_id):
        raise WorkspaceError(404, "Workspace not found.")


# ---------------------------------------------------------------------------
# Local folders
# ---------------------------------------------------------------------------


def _is_local_source_file(path: Path) -> bool:
    name = path.name.lower()
    if name.startswith(".env") and name not in {".env.example", ".env.sample", ".env.template"}:
        return True  # only variable names are read, never values
    dot = name.rfind(".")
    if dot < 0:
        return False
    return name[dot:] in EXTENSION_LANGUAGES


def collect_local_sources(root_path: str) -> tuple[Path, list[dict[str, str]]]:
    root = Path(root_path).expanduser().resolve()
    if not root.exists() or not root.is_dir():
        raise WorkspaceError(400, "The folder does not exist or is not a directory.")
    sources: list[dict[str, str]] = []
    total_bytes = 0
    for current, dirs, files in os.walk(root):
        dirs[:] = sorted(d for d in dirs if d not in _LOCAL_SKIP_DIRS and not d.startswith(".next"))
        for filename in sorted(files):
            lower = filename.lower()
            if lower.endswith(_LOCAL_SKIP_SUFFIXES):
                continue
            file_path = Path(current) / filename
            rel = file_path.relative_to(root).as_posix()
            if is_sensitive_source_path(rel) and not lower.startswith(".env"):
                continue
            if not _is_local_source_file(file_path):
                continue
            try:
                if file_path.is_symlink():
                    continue
                size = file_path.stat().st_size
            except OSError:
                continue
            if size > _LOCAL_MAX_FILE_BYTES or total_bytes + size > _LOCAL_MAX_TOTAL_BYTES:
                continue
            if len(sources) >= _LOCAL_MAX_FILES:
                break
            try:
                raw = file_path.read_bytes()
            except OSError:
                continue
            if b"\x00" in raw:
                continue
            content = raw.decode("utf-8", errors="replace")
            if lower.startswith(".env"):
                # Graph and map code only need the variable names, never values.
                content = _env_names_only(content)
            sources.append(
                {
                    "path": rel,
                    "language": language_for_path(rel),
                    "content": content,
                }
            )
            total_bytes += len(raw)
        if len(sources) >= _LOCAL_MAX_FILES:
            break
    if not sources:
        raise WorkspaceError(409, "No supported source files were found in this folder.")
    return root, sources


def analyze_sources(sources: list[dict[str, str]]) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []
    for source in sources:
        language = source["language"]
        if language not in {
            "python",
            "javascript",
            "typescript",
            "css",
            "scss",
            "html",
            "json",
        }:
            continue
        try:
            issues = run_rules(source["content"], language)
        except Exception as exc:
            logger.warning(
                "Rule analysis failed for %s: %s: %s",
                source.get("path"),
                type(exc).__name__,
                exc,
            )
            continue
        lines = source["content"].splitlines()
        for issue in issues:
            enrich(issue)
            evidence = ""
            if 1 <= issue.line <= len(lines):
                evidence = lines[issue.line - 1].strip()[:400]
            fingerprint = hashlib.sha256(
                f"{issue.rule_id}:{source['path']}:{issue.line}:{issue.column}".encode("utf-8")
            ).hexdigest()
            findings.append(
                {
                    "id": str(uuid.uuid4()),
                    "rule_id": issue.rule_id,
                    "severity": issue.severity.value,
                    "title": issue.title,
                    "message": issue.message,
                    "file_path": source["path"],
                    "line": issue.line,
                    "column": issue.column,
                    "end_line": issue.end_line,
                    "end_column": issue.end_column,
                    "evidence": evidence,
                    "explanation": (issue.explanation or "")[:2000],
                    "impact": (issue.impact or "")[:1000],
                    "suggested_fix": (issue.suggested_fix or "")[:1000],
                    "best_action": (issue.best_action or "")[:600],
                    "solutions": [option.model_dump() for option in (issue.solutions or [])],
                    "fingerprint": fingerprint,
                }
            )
    return findings


def _local_graph(root_path: str) -> tuple[dict[str, Any], str]:
    root, sources = collect_local_sources(root_path)
    findings = analyze_sources(sources)
    return build_repo_graph(sources, findings), str(root)


def create_local_workspace(
    user_id: str, root_path: str, name: str | None = None
) -> dict[str, Any]:
    if not settings.local_mode or user_id != LOCAL_USER_ID:
        raise WorkspaceError(
            403,
            "Local folders can only be mapped by the Codle desktop app in local mode.",
        )
    graph, resolved_root = _local_graph(root_path)
    root = Path(resolved_root)
    # Local mode has no sign-in. The row keeps workspace ownership and foreign
    # keys valid in the local database without exposing any credential.
    if user_id == LOCAL_USER_ID and not store.get_user(user_id):
        store.upsert_user(user_id, email="desktop@codle.local", name="Codle Desktop")
    document = generate_workspace_document(
        graph, owner="local", repo=root.name, ref="working tree", source="local"
    )
    ws = store.create_workspace(
        user_id,
        name=name or root.name,
        source="local",
        owner="local",
        repo=root.name,
        ref="working tree",
        scan_id=None,
        root_path=resolved_root,
        graph=graph,
        document=document,
    )
    return _workspace_payload(ws)


async def _rebuild_graph_for_workspace(user_id: str, ws: dict[str, Any]) -> tuple[dict[str, Any], str | None]:
    if ws["source"] == "local":
        root_path = ws.get("root_path")
        if not root_path:
            raise WorkspaceError(409, "This local workspace has no folder path.")
        try:
            graph, _ = _local_graph(root_path)
        except WorkspaceError:
            raise
        return graph, None
    owner, repo = ws.get("owner") or "", ws.get("repo") or ""
    if not owner or not repo:
        raise WorkspaceError(409, "This workspace has no repository.")
    try:
        result = await github.scan_repository(user_id, owner, repo, ws.get("ref"))
    except github.GitHubError as exc:
        raise WorkspaceError(exc.status_code, exc.detail) from exc
    scan_id = result["id"]
    graph = store.get_repo_graph(scan_id)
    if not graph:
        raise WorkspaceError(409, "The rescan did not produce a repository graph.")
    return graph, scan_id


# ---------------------------------------------------------------------------
# Change-aware rescan sync
# ---------------------------------------------------------------------------


def _sync_board_cards(
    old_board: dict[str, Any],
    fresh_board: dict[str, Any],
    removed_keys: set[str],
    now: str,
    summary: dict[str, int],
) -> dict[str, Any]:
    old_cards = old_board.get("cards") or []
    fresh_cards = fresh_board.get("cards") or []
    old_columns = copy.deepcopy(old_board.get("columns") or [])
    col_ids = {col["id"] for col in old_columns}
    max_col_pos = max((int(col.get("position") or 0) for col in old_columns), default=-1)
    for col in fresh_board.get("columns") or []:
        if col["id"] not in col_ids:
            max_col_pos += 1
            new_col = copy.deepcopy(col)
            new_col["position"] = max_col_pos
            old_columns.append(new_col)
            col_ids.add(col["id"])
    first_col = old_columns[0]["id"] if old_columns else _newid("col")

    user_cards = [copy.deepcopy(c) for c in old_cards if not c.get("generated")]
    old_gen = {
        c.get("source_key"): c
        for c in old_cards
        if c.get("generated") and c.get("source_key")
    }
    fresh_by_key = {c["source_key"]: c for c in fresh_cards if c.get("source_key")}
    result_cards: list[dict[str, Any]] = list(user_cards)
    summary["user_cards_kept"] += len(user_cards)

    # Existing generated cards that disappeared from the graph stay in place,
    # marked missing, so layout and notes are never silently destroyed.
    for key, old_card in old_gen.items():
        if key in fresh_by_key:
            continue
        missing_card = copy.deepcopy(old_card)
        was_missing = bool(missing_card.get("missing"))
        missing_card["missing"] = True
        missing_card["sync_state"] = "out_of_sync"
        missing_card["updated_at"] = now
        if missing_card.get("column_id") not in col_ids:
            missing_card["column_id"] = first_col
        result_cards.append(missing_card)
        if not was_missing:
            summary["missing_cards"] += 1

    # Next free position per column keeps new cards below existing ones.
    next_pos: dict[str, int] = {}
    for card in old_cards:
        col = card.get("column_id")
        next_pos[col] = max(next_pos.get(col, -1), int(card.get("position") or 0))

    for key, fresh in fresh_by_key.items():
        fresh_copy = copy.deepcopy(fresh)
        fresh_copy["meta"] = fresh_copy.get("meta") or {}
        fresh_sig = fresh_copy["meta"].get("base_signature") or _signature(
            fresh_copy["title"],
            fresh_copy["body"],
            fresh_copy["meta"],
            fresh_copy["type"],
            key,
        )
        fresh_copy["meta"]["base_signature"] = fresh_sig
        old_card = old_gen.get(key)
        if old_card is None:
            if key in removed_keys:
                continue
            target_col = fresh_copy.get("column_id")
            if target_col not in col_ids:
                target_col = first_col
            pos = next_pos.get(target_col, -1) + 1
            next_pos[target_col] = pos
            fresh_copy["column_id"] = target_col
            fresh_copy["position"] = pos
            result_cards.append(fresh_copy)
            summary["added_cards"] += 1
            continue

        card = copy.deepcopy(old_card)
        meta = card.get("meta") or {}
        old_sig = meta.get("base_signature") or _signature(
            card["title"], card["body"], meta, card["type"], key
        )
        upstream_changed = fresh_sig != old_sig
        was_missing = bool(card.get("missing"))
        user_owned = bool(card.get("edited") or card.get("protected"))
        if upstream_changed:
            if user_owned:
                meta["source_changed"] = True
                meta["upstream"] = {
                    "title": fresh_copy["title"],
                    "body": fresh_copy["body"],
                    "meta": {
                        k: v
                        for k, v in (fresh_copy.get("meta") or {}).items()
                        if k not in {"source_changed", "upstream"}
                    },
                    "type": fresh_copy["type"],
                    "signature": fresh_sig,
                }
                meta["base_signature"] = fresh_sig
                card["meta"] = meta
                card["missing"] = False
                card["sync_state"] = "out_of_sync"
                card["updated_at"] = now
                summary["conflicts"] += 1
            else:
                card["title"] = fresh_copy["title"]
                card["body"] = fresh_copy["body"]
                card["meta"] = fresh_copy["meta"]
                card["type"] = fresh_copy["type"]
                card["color"] = fresh_copy.get("color", card.get("color"))
                card["missing"] = False
                card["sync_state"] = "in_sync"
                card["edited"] = False
                card["updated_at"] = now
                summary["updated_cards"] += 1
        else:
            meta["base_signature"] = fresh_sig
            card["meta"] = meta
            if was_missing:
                card["missing"] = False
                summary["restored_cards"] += 1
            if was_missing and not meta.get("source_changed"):
                if user_owned and card.get("sync_state") in {"out_of_sync", "in_sync"}:
                    card["sync_state"] = "visual_only"
                elif not user_owned:
                    card["sync_state"] = "in_sync"
        if card.get("column_id") not in col_ids:
            card["column_id"] = fresh_copy.get("column_id") or first_col
        result_cards.append(card)

    fresh_id_to_result: dict[str, str] = {}
    fresh_keys_by_id = {c["id"]: c.get("source_key") for c in fresh_cards}
    result_id_by_key = {
        c.get("source_key"): c["id"] for c in result_cards if c.get("source_key")
    }
    for fresh_id, key in fresh_keys_by_id.items():
        if key and key in result_id_by_key:
            fresh_id_to_result[fresh_id] = result_id_by_key[key]

    result_ids = {c["id"] for c in result_cards}
    old_user_conns = [
        copy.deepcopy(c)
        for c in (old_board.get("connectors") or [])
        if not c.get("generated")
        and c.get("from") in result_ids
        and c.get("to") in result_ids
    ]
    old_gen_conns = {
        c.get("source_key"): c
        for c in (old_board.get("connectors") or [])
        if c.get("generated") and c.get("source_key")
    }
    fresh_conn_by_key = {
        c["source_key"]: c for c in (fresh_board.get("connectors") or []) if c.get("source_key")
    }
    result_conns = list(old_user_conns)
    for key, fresh_conn in fresh_conn_by_key.items():
        from_id = fresh_id_to_result.get(fresh_conn["from"])
        to_id = fresh_id_to_result.get(fresh_conn["to"])
        if not from_id or not to_id or from_id == to_id:
            continue
        existing = old_gen_conns.get(key)
        conn = copy.deepcopy(fresh_conn)
        conn["from"] = from_id
        conn["to"] = to_id
        if existing is not None:
            conn["id"] = existing["id"]
        else:
            summary["new_connectors"] += 1
        result_conns.append(conn)
    for key, old_conn in old_gen_conns.items():
        if key not in fresh_conn_by_key and key not in removed_keys:
            summary["removed_connectors"] += 1

    board = copy.deepcopy(old_board)
    board["columns"] = old_columns
    board["cards"] = result_cards
    board["connectors"] = result_conns
    if not board.get("description") and fresh_board.get("description"):
        board["description"] = fresh_board["description"]
    board["updated_at"] = now
    return board


def sync_document_with_graph(
    old_document: dict[str, Any],
    new_graph: dict[str, Any],
    *,
    owner: str,
    repo: str,
    ref: str | None,
    source: str,
    now: str | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Apply a fresh graph to an existing workspace document.

    Rules:
    - Fresh generated cards use stable ids from their source key.
    - Unedited cards update in place. Edited or protected cards keep user text
      and become out of sync when the underlying code changed.
    - Missing generated cards stay in place and are marked missing, unless the
      user deleted them (tombstone in ``document.removed``).
    - User cards, custom boards, user connectors and manual layout survive.
    """
    stamp = now or _now()
    fresh = generate_workspace_document(
        new_graph, owner=owner, repo=repo, ref=ref, source=source
    )
    removed_keys = {
        item.get("source_key")
        for item in (old_document.get("removed") or [])
        if isinstance(item, dict) and item.get("source_key")
    }
    summary = {
        "added_cards": 0,
        "updated_cards": 0,
        "missing_cards": 0,
        "restored_cards": 0,
        "conflicts": 0,
        "user_cards_kept": 0,
        "new_connectors": 0,
        "removed_connectors": 0,
    }
    old_boards = old_document.get("boards") or []
    old_by_template: dict[str, dict[str, Any]] = {}
    for board in old_boards:
        template = board.get("template")
        if template in GENERATED_TEMPLATES and template not in old_by_template:
            old_by_template[template] = board

    result_boards: list[dict[str, Any]] = []
    handled_templates: set[str] = set()
    for fresh_board in fresh.get("boards") or []:
        template = fresh_board["template"]
        handled_templates.add(template)
        old_board = old_by_template.get(template)
        if old_board is None:
            board = copy.deepcopy(fresh_board)
            board["updated_at"] = stamp
            summary["added_cards"] += len([c for c in board["cards"] if c.get("generated")])
            result_boards.append(board)
        else:
            result_boards.append(
                _sync_board_cards(old_board, fresh_board, removed_keys, stamp, summary)
            )
    for old_board in old_boards:
        template = old_board.get("template")
        if template in handled_templates:
            continue
        if template in GENERATED_TEMPLATES:
            # The whole generated board disappeared from the graph. Keep it,
            # mark its generated cards missing so nothing the user arranged is
            # lost, and keep user cards untouched.
            board = copy.deepcopy(old_board)
            for card in board.get("cards") or []:
                if card.get("generated") and not card.get("missing"):
                    card["missing"] = True
                    card["sync_state"] = "out_of_sync"
                    summary["missing_cards"] += 1
                elif not card.get("generated"):
                    summary["user_cards_kept"] += 1
            board["updated_at"] = stamp
            result_boards.append(board)
        else:
            result_boards.append(copy.deepcopy(old_board))

    document = copy.deepcopy(old_document)
    document["boards"] = result_boards
    document["generated_at"] = new_graph.get("generated_at") or stamp
    document["updated_at"] = stamp
    document["source"] = source
    return document, summary


async def rescan_workspace(user_id: str, workspace_id: str) -> dict[str, Any]:
    ws = store.get_workspace(user_id, workspace_id)
    if not ws:
        raise WorkspaceError(404, "Workspace not found.")
    new_graph, new_scan_id = await _rebuild_graph_for_workspace(user_id, ws)
    old_graph = ws.get("graph") or {}
    new_document, summary = sync_document_with_graph(
        ws.get("document") or {},
        new_graph,
        owner=ws.get("owner") or "",
        repo=ws.get("repo") or "",
        ref=ws.get("ref"),
        source=ws.get("source") or "github",
    )
    changed = any(int(value or 0) > 0 for value in summary.values())
    if changed or new_scan_id:
        try:
            updated = store.update_workspace(
                user_id,
                workspace_id,
                expected_version=ws["version"],
                title=None,
                document=new_document,
                graph=new_graph,
                scan_id=new_scan_id,
            )
        except store.VersionConflict as exc:
            raise WorkspaceError(
                409,
                f"The map changed in another tab during the rescan (current version {exc.current_version}). Reload and rescan again.",
            ) from exc
        if not updated:
            raise WorkspaceError(404, "Workspace not found.")
        store.add_workspace_snapshot(
            user_id,
            workspace_id,
            graph_hash=str(new_graph.get("hash") or ""),
            document=new_document,
            reason="rescan" if changed else "rescan (no graph changes)",
        )
        ws = updated
    summary["changed"] = changed
    summary["graph_changed"] = (old_graph.get("hash") or "") != (new_graph.get("hash") or "")
    return {"workspace": _workspace_payload(ws), "rescan": summary}


# ---------------------------------------------------------------------------
# Source navigation
# ---------------------------------------------------------------------------


async def read_workspace_source(
    user_id: str, workspace_id: str, path: str, line: int | None = None
) -> dict[str, Any]:
    ws = store.get_workspace(user_id, workspace_id)
    if not ws:
        raise WorkspaceError(404, "Workspace not found.")
    rel = normalize_path(path)
    if not rel or rel.startswith("..") or rel.startswith("/") or ":" in rel.split("/")[0]:
        raise WorkspaceError(400, "The file path is invalid.")
    if is_sensitive_source_path(rel):
        raise WorkspaceError(403, "This file is hidden because it can hold secrets.")
    if ws["source"] == "local":
        root_path = ws.get("root_path")
        if not root_path:
            raise WorkspaceError(409, "This local workspace has no folder path.")
        root = Path(root_path).expanduser().resolve()
        target = (root / rel).resolve()
        try:
            target.relative_to(root)
        except ValueError as exc:
            raise WorkspaceError(400, "The file path leaves the workspace folder.") from exc
        if not target.exists() or not target.is_file():
            raise WorkspaceError(404, "File not found.")
        file_size = target.stat().st_size
        with target.open("rb") as handle:
            raw = handle.read(300_001)
        if b"\x00" in raw:
            raise WorkspaceError(415, "That file is binary and cannot be shown here.")
        truncated = file_size > 300_000 or len(raw) > 300_000
        content = raw[:300_000].decode("utf-8", errors="replace")
        return {
            "path": rel,
            "content": content,
            "truncated": truncated,
            "language": language_for_path(rel),
            "total_lines": content.count("\n") + 1,
            "line": line,
            "github_url": None,
            "source": "local",
        }
    owner, repo = ws.get("owner") or "", ws.get("repo") or ""
    if not owner or not repo:
        raise WorkspaceError(409, "This workspace has no repository.")
    try:
        file_data = await github.fetch_source_file(user_id, owner, repo, rel, ws.get("ref"))
    except github.GitHubError as exc:
        raise WorkspaceError(exc.status_code, exc.detail) from exc
    content = file_data["content"]
    return {
        "path": rel,
        "content": content,
        "truncated": bool(file_data.get("truncated")),
        "language": file_data.get("language") or language_for_path(rel),
        "total_lines": content.count("\n") + 1,
        "line": line,
        "github_url": file_data.get("html_url"),
        "source": "github",
    }


async def read_repo_file(
    user_id: str, ws: dict[str, Any], path: str, *, max_chars: int = 120_000
) -> str | None:
    """Read a repo file for proposal generation. None means the file is absent."""
    rel = normalize_path(path)
    if not rel or rel.startswith(".."):
        return None
    if is_sensitive_source_path(rel):
        return None
    if ws.get("source") == "local":
        root_path = ws.get("root_path")
        if not root_path:
            return None
        root = Path(root_path).expanduser().resolve()
        target = (root / rel).resolve()
        try:
            target.relative_to(root)
        except ValueError:
            return None
        if not target.exists() or not target.is_file():
            return None
        try:
            return target.read_text(encoding="utf-8", errors="replace")[:max_chars]
        except OSError:
            return None
    owner, repo = ws.get("owner") or "", ws.get("repo") or ""
    if not owner or not repo:
        return None
    try:
        data = await github.fetch_source_file(user_id, owner, repo, rel, ws.get("ref"))
    except github.GitHubError as exc:
        if exc.status_code == 404:
            return None
        raise WorkspaceError(exc.status_code, exc.detail) from exc
    return str(data.get("content") or "")[:max_chars]
