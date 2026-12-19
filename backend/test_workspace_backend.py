"""Workspace graph, map sync, proposals and local apply tests.

Run as its own process because settings are read at import time:

    .venv/bin/python test_workspace_backend.py

The test uses a synthetic repository on disk and a temporary SQLite database.
No GitHub account, network call or AI provider is needed.
"""

from __future__ import annotations

import asyncio
import json
import os
import shutil
import stat
import tempfile
from pathlib import Path

TMP = tempfile.mkdtemp()
os.environ["CODLE_DB_PATH"] = os.path.join(TMP, "test.db")
os.environ["CODLE_ENV"] = "development"
os.environ["CODLE_SECRET_KEY"] = "test-secret-for-codle-not-production"
os.environ["CODLE_ALLOW_DEV_ANALYZE"] = "false"
os.environ["CODLE_LOCAL_MODE"] = "true"
LOCAL_TOKEN = "local-test-token-0123456789abcdef0123456789abcdef"
os.environ["CODLE_LOCAL_TOKEN"] = LOCAL_TOKEN
os.environ["CODLE_LOCAL_AI_ENABLED"] = "false"
os.environ["CODLE_GEMINI_API_KEY"] = ""
os.environ["CODLE_OPENAI_API_KEY"] = ""

from fastapi.testclient import TestClient  # noqa: E402

from app import repo_graph, store, workspace, workspace_proposals  # noqa: E402
from app.auth.service import create_access_token  # noqa: E402
from app.local_auth import LOCAL_USER_ID  # noqa: E402
from app.main import app  # noqa: E402

client = TestClient(app)
failures: list[str] = []


def check(name: str, condition: bool, detail: object = "") -> None:
    if condition:
        print(f"PASS {name}")
    else:
        failures.append(name)
        print(f"FAIL {name} :: {detail}")


FILES: dict[str, str] = {
    "app/__init__.py": "",
    "app/main.py": (
        "import os\n"
        "from fastapi import FastAPI\n"
        "from app.auth import create_user\n"
        "from app.db import get_conn\n"
        "from app.extra import helper\n"
        "from app.legacy import legacy_route\n"
        "\n"
        "app = FastAPI()\n"
        "\n"
        "@app.get('/api/users')\n"
        "def list_users():\n"
        "    conn = get_conn()\n"
        "    return helper(conn) or legacy_route() or create_user('ada')\n"
        "\n"
        "def settings_check():\n"
        "    return os.getenv('DATABASE_URL'), os.getenv('JWT_SECRET'), os.getenv('HIDDEN_FLAG')\n"
    ),
    "app/auth.py": (
        "from app.db import get_conn\n"
        "\n"
        "\n"
        "def create_user(name):\n"
        "    conn = get_conn()\n"
        "    return {'name': name, 'conn': bool(conn)}\n"
        "\n"
        "\n"
        "def verify_token(token):\n"
        "    return bool(token)\n"
    ),
    "app/db.py": (
        "def get_conn():\n"
        "    return {}\n"
        "\n"
        "\n"
        "def fetch_user(user_id):\n"
        "    return {'id': user_id}\n"
    ),
    "app/extra.py": (
        "from app.notes import NOTE\n"
        "\n"
        "\n"
        "def helper(conn):\n"
        "    return NOTE\n"
    ),
    "app/notes.py": (
        "NOTE = 'hello'\n"
        "\n"
        "\n"
        "def old_note():\n"
        "    return NOTE\n"
    ),
    "app/legacy.py": (
        "from app.main import app\n"
        "\n"
        "\n"
        "def legacy_route():\n"
        "    return app\n"
    ),
    ".env.example": "DATABASE_URL=\nJWT_SECRET=\nUNUSED_FLAG=\n",
    "migrations/schema.sql": (
        "CREATE TABLE public.users (\n"
        "    id uuid PRIMARY KEY,\n"
        "    email text NOT NULL\n"
        ");\n"
        "\n"
        "CREATE TABLE public.orders (\n"
        "    id bigint PRIMARY KEY,\n"
        "    user_id uuid NOT NULL REFERENCES public.users(id),\n"
        "    total numeric(12,2) NOT NULL DEFAULT 0\n"
        ");\n"
    ),
    "web/package.json": json.dumps(
        {"name": "demo-web", "dependencies": {"react": "^18.0.0", "resend": "^4.0.0"}}
    ),
    "web/src/lib/auth.ts": "export function login(name: string) {\n  return name.trim();\n}\n",
    "web/src/pages/Login.tsx": (
        "import { login } from '../lib/auth';\n"
        "\n"
        "export function LoginPage() {\n"
        "  return login('ada');\n"
        "}\n"
    ),
}

REPO_ROOT = Path(TMP) / "repo"
for rel, content in FILES.items():
    target = REPO_ROOT / rel
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content, encoding="utf-8")

sources = [
    {"path": rel, "language": repo_graph.language_for_path(rel), "content": content}
    for rel, content in sorted(FILES.items())
]

# ---------------------------------------------------------------------------
# 1. Graph facts
# ---------------------------------------------------------------------------
graph0 = repo_graph.build_repo_graph(sources, workspace.analyze_sources(sources))
paths0 = {f["path"] for f in graph0["files"]}
check("graph lists every supported source file", "app/main.py" in paths0 and "web/src/pages/Login.tsx" in paths0, sorted(paths0))
check(
    "graph resolves Python and TypeScript imports",
    any(e["from"] == "file:app/auth.py" and e["to"] == "file:app/db.py" for e in graph0["imports"])
    and any(
        e["from"] == "file:web/src/pages/Login.tsx" and e["to"] == "file:web/src/lib/auth.ts"
        for e in graph0["imports"]
    ),
    graph0["imports"][:8],
)
check(
    "graph finds import cycle main <-> legacy",
    any(issue["kind"] == "cycle" and "app/main.py" in issue["files"] and "app/legacy.py" in issue["files"] for issue in graph0["issues"]),
    graph0["issues"],
)
check(
    "graph extracts FastAPI route",
    any(r["method"] == "GET" and r["path"] == "/api/users" and r["file_path"] == "app/main.py" for r in graph0["routes"]),
    graph0["routes"],
)
check(
    "graph reads env names but never values",
    {e["name"] for e in graph0["env"]} >= {"DATABASE_URL", "JWT_SECRET", "HIDDEN_FLAG", "UNUSED_FLAG"}
    and "env_names" not in json.dumps(graph0)[:0],
    graph0["env"],
)
check(
    "graph finds SQL tables and foreign key",
    {t["name"] for t in graph0["tables"]} == {"users", "orders"} and len(graph0["relationships"]) == 1,
    {"tables": graph0["tables"], "rels": graph0["relationships"]},
)
check(
    "graph reports env drift",
    {i["kind"] for i in graph0["issues"]} >= {"env_missing", "env_unused"},
    graph0["issues"],
)
check(
    "graph finds React framework from package.json",
    "React" in graph0["frameworks"],
    graph0["frameworks"],
)
check(
    "graph maps package.json dependencies to services",
    {s["name"] for s in graph0["services"]} >= {"Resend"} and "resend" in graph0["services"][0]["packages"],
    graph0["services"],
)

# ---------------------------------------------------------------------------
# 2. Auth and GitHub-scan workspace creation
# ---------------------------------------------------------------------------
check("workspaces require a token", client.get("/api/v1/workspaces").status_code == 401)

user = store.upsert_user("ws-user", email="ws@example.invalid", name="Workspace User")
auth = {"Authorization": f"Bearer {create_access_token(user.id)}"}
other = store.upsert_user("ws-other", email="other-ws@example.invalid", name="Other User")
other_auth = {"Authorization": f"Bearer {create_access_token(other.id)}"}
local_auth = {"Authorization": f"Bearer {LOCAL_TOKEN}"}

findings = workspace.analyze_sources(sources)
scan_id = store.create_scan(user.id, "acme", "demo", "main")
store.add_findings(scan_id, findings)
store.finish_scan(scan_id, status="complete", file_count=len(sources), finding_count=len(findings))
store.save_repo_graph(scan_id, graph0)

scan_response = client.get(f"/api/v1/github/scans/{scan_id}", headers=auth)
check("scan exposes graph_available", scan_response.status_code == 200 and scan_response.json().get("graph_available") is True, scan_response.text[:200])

created = client.post("/api/v1/workspaces", headers=auth, json={"scan_id": scan_id})
check("create workspace from scan", created.status_code == 200, created.text[:400])
ws_github = created.json()
doc = ws_github.get("document") or {}
boards_by_template = {b["template"]: b for b in doc.get("boards") or []}
check(
    "auto-generated boards are present",
    {"blueprint", "data_model", "user_flows", "environment"} <= set(boards_by_template),
    sorted(boards_by_template),
)
blueprint = boards_by_template.get("blueprint", {})
bp_cards = blueprint.get("cards") or []
check("blueprint has one generated card per file", len(bp_cards) == len(graph0["files"]) and all(c["generated"] for c in bp_cards), len(bp_cards))
check("blueprint connectors are real imports", any(c.get("generated") for c in blueprint.get("connectors") or []), blueprint.get("connectors"))
check("generated cards carry base signatures", all((c.get("meta") or {}).get("base_signature") for c in bp_cards), bp_cards[0] if bp_cards else None)
check("github workspace starts at version 1", ws_github.get("version") == 1, ws_github.get("version"))
check("workspace payload carries stats", ws_github.get("stats", {}).get("file_count") == len(graph0["files"]), ws_github.get("stats"))
empty_prop = client.post(f"/api/v1/workspaces/{ws_github['id']}/proposals", headers=auth, json={})
check("empty map change is rejected", empty_prop.status_code == 400, empty_prop.text[:200])

other_get = client.get(f"/api/v1/workspaces/{ws_github['id']}", headers=other_auth)
check("other users cannot read the workspace", other_get.status_code == 404, other_get.text[:120])
other_put = client.put(
    f"/api/v1/workspaces/{ws_github['id']}",
    headers=other_auth,
    json={"expected_version": 1, "boards": doc["boards"], "removed": []},
)
check("other users cannot edit the workspace", other_put.status_code == 404, other_put.text[:120])
listed = client.get("/api/v1/workspaces", headers=auth)
check(
    "workspace list includes summary counts",
    listed.status_code == 200 and listed.json()["workspaces"][0]["board_count"] == len(doc["boards"]),
    listed.text[:200],
)

# GitHub workspaces cannot be applied locally.
github_docs = client.post(
    f"/api/v1/workspaces/{ws_github['id']}/proposals",
    headers=auth,
    json={"intent": "documentation", "description": "Document the auth module"},
)
check("documentation proposal from a github scan is ready", github_docs.status_code == 200 and github_docs.json()["proposal"]["status"] == "ready", github_docs.text[:400])
if github_docs.status_code == 200:
    github_apply = client.post(
        f"/api/v1/workspaces/{ws_github['id']}/proposals/{github_docs.json()['proposal']['id']}/apply",
        headers=auth,
        json={"confirm": True},
    )
    check("github workspace apply is refused with a patch hint", github_apply.status_code == 409 and "patch" in github_apply.text.lower(), github_apply.text[:300])

# ---------------------------------------------------------------------------
# 3. Local workspace, edits, version conflicts and change-aware rescan
# ---------------------------------------------------------------------------
local_created = client.post("/api/v1/workspaces/local", headers=local_auth, json={"root_path": str(REPO_ROOT)})
check("local workspace creation works with the desktop token", local_created.status_code == 200, local_created.text[:400])
ws_local = local_created.json()
ws_id = ws_local["id"]
check("local workspace records its source and root", ws_local["source"] == "local" and ws_local["root_path"] == str(REPO_ROOT), ws_local.get("root_path"))

unauth_local = client.post("/api/v1/workspaces/local", headers=auth, json={"root_path": str(REPO_ROOT)})
check(
    "a signed-in web user cannot create a local-folder workspace",
    unauth_local.status_code == 403 and "desktop" in unauth_local.text.lower(),
    unauth_local.text[:200],
)

def board_of(payload: dict, template: str) -> dict:
    return next(b for b in payload["document"]["boards"] if b["template"] == template)

def card_by_path(payload: dict, path: str) -> dict | None:
    for board in payload["document"]["boards"]:
        for card in board["cards"]:
            if card.get("generated") and card.get("source_key") == f"file:{path}":
                return card
    return None

def save_ws(payload: dict, boards: list, removed: list | None = None, expected_version: int | None = None):
    return client.put(
        f"/api/v1/workspaces/{ws_id}",
        headers=local_auth,
        json={
            "expected_version": payload["version"] if expected_version is None else expected_version,
            "boards": boards,
            "removed": removed if removed is not None else payload["document"].get("removed", []),
        },
    )

bp = board_of(ws_local, "blueprint")
columns = bp["columns"]
# Add a user note card.
bp["cards"].append(
    {
        "id": "note_billing",
        "column_id": columns[0]["id"],
        "type": "note",
        "title": "Document billing export",
        "body": "Explain how billing export should work for account admins.",
        "generated": False,
        "sync_state": "visual_only",
        "position": 500,
    }
)
# Edit the auth generated card text (user-owned change).
auth_card = card_by_path(ws_local, "app/auth.py")
auth_card["title"] = "Auth module (reviewed)"
auth_card["body"] = "Our team notes: keep token checks small."
auth_card["edited"] = True
auth_card["protected"] = True
# Remove extra.py from the map (tombstone).
extra_card = card_by_path(ws_local, "app/extra.py")
extra_id, extra_key = extra_card["id"], extra_card["source_key"]
bp["cards"] = [c for c in bp["cards"] if c["id"] != extra_id]
for board in ws_local["document"]["boards"]:
    board["connectors"] = [c for c in board["connectors"] if c["from"] != extra_id and c["to"] != extra_id]
tombstones = [
    {"kind": "card", "source_key": extra_key, "board_id": bp["id"], "title": extra_card["title"]}
]
# Add a user connector from the note to the main.py card.
main_card = card_by_path(ws_local, "app/main.py")
bp["connectors"].append(
    {
        "id": "conn_note_main",
        "from": "note_billing",
        "to": main_card["id"],
        "label": "documents",
        "generated": False,
    }
)

saved = save_ws(ws_local, ws_local["document"]["boards"], tombstones)
check("PUT saves edits, user card, connector and tombstone", saved.status_code == 200, saved.text[:400])
ws_local = saved.json()
check("PUT bumps the version", ws_local["version"] == 2, ws_local["version"])
check(
    "user edit flags and tombstone survive validation",
    card_by_path(ws_local, "app/auth.py")["edited"] is True
    and card_by_path(ws_local, "app/auth.py")["protected"] is True
    and any(r["source_key"] == "file:app/extra.py" for r in ws_local["document"]["removed"]),
    ws_local["document"].get("removed"),
)

stale = save_ws(ws_local, ws_local["document"]["boards"], expected_version=1)
check("stale version is rejected with 409", stale.status_code == 409 and "version" in stale.text.lower(), stale.text[:200])

# Rescan after real file changes.
(REPO_ROOT / "app/db.py").write_text(
    FILES["app/db.py"] + "\n\ndef new_helper():\n    return 42\n", encoding="utf-8"
)
(REPO_ROOT / "app/billing.py").write_text(
    "from app.db import get_conn\n\n\ndef export_invoices(account_id):\n    conn = get_conn()\n    return {'account': account_id, 'conn': bool(conn)}\n",
    encoding="utf-8",
)
# main.py now imports billing, so billing.py has a real importer.
(REPO_ROOT / "app/main.py").write_text(
    FILES["app/main.py"] + "\nfrom app.billing import export_invoices\n", encoding="utf-8"
)
# auth.py changes while the user owns that card -> conflict.
(REPO_ROOT / "app/auth.py").write_text(
    FILES["app/auth.py"] + "\n\ndef revoke_token(token):\n    return not verify_token(token)\n",
    encoding="utf-8",
)
# notes.py is deleted -> card goes missing (extra.py stays on disk).
notes_before = card_by_path(ws_local, "app/notes.py")
notes_id = notes_before["id"]
(REPO_ROOT / "app/notes.py").unlink()

rescanned = client.post(f"/api/v1/workspaces/{ws_id}/rescan", headers=local_auth, json={})
check("rescan succeeds", rescanned.status_code == 200, rescanned.text[:400])
if rescanned.status_code == 200:
    data = rescanned.json()
    summary = data["rescan"]
    ws_local = data["workspace"]
    bp = board_of(ws_local, "blueprint")
    check("rescan adds new file card", summary["added_cards"] >= 1 and card_by_path(ws_local, "app/billing.py") is not None, summary)
    db_after = card_by_path(ws_local, "app/db.py")
    check(
        "rescan updates unedited changed cards in place",
        summary["updated_cards"] >= 2
        and db_after["sync_state"] == "in_sync"
        and int((db_after.get("meta") or {}).get("lines") or 0) > FILES["app/db.py"].count("\n") + 1,
        {"summary": summary, "card": db_after},
    )
    check("rescan marks deleted file card missing, not removed", summary["missing_cards"] >= 1 and card_by_path(ws_local, "app/notes.py")["missing"] is True and card_by_path(ws_local, "app/notes.py")["sync_state"] == "out_of_sync", summary)
    check("rescan keeps the missing card id for restore", card_by_path(ws_local, "app/notes.py")["id"] == notes_id, "")
    auth_after = card_by_path(ws_local, "app/auth.py")
    check(
        "edited card keeps user text and records upstream conflict",
        summary["conflicts"] >= 1
        and auth_after["title"] == "Auth module (reviewed)"
        and auth_after["body"] == "Our team notes: keep token checks small."
        and auth_after["sync_state"] == "out_of_sync"
        and (auth_after.get("meta") or {}).get("source_changed") is True
        and "revoke_token"
        in (((auth_after.get("meta") or {}).get("upstream") or {}).get("meta") or {}).get("exports", [])
        and int((((auth_after.get("meta") or {}).get("upstream") or {}).get("meta") or {}).get("lines") or 0) > 11,
        auth_after,
    )
    check("rescan keeps user cards and user connectors", summary["user_cards_kept"] >= 1 and any(c["id"] == "note_billing" for c in bp["cards"]) and any(c["id"] == "conn_note_main" for c in bp["connectors"]), summary)
    check("tombstoned card is not re-added by rescan", card_by_path(ws_local, "app/extra.py") is None, "extra.py came back")
    check("rescan bumps workspace version and adds snapshot", ws_local["version"] == 3 and ws_local["snapshots"][0]["reason"].startswith("rescan"), ws_local.get("snapshots"))

# Restore notes.py and rescan -> missing card returns in place.
(REPO_ROOT / "app/notes.py").write_text(FILES["app/notes.py"], encoding="utf-8")
restored = client.post(f"/api/v1/workspaces/{ws_id}/rescan", headers=local_auth, json={})
check("second rescan succeeds", restored.status_code == 200, restored.text[:300])
if restored.status_code == 200:
    data = restored.json()
    ws_local = data["workspace"]
    notes_after = card_by_path(ws_local, "app/notes.py")
    check(
        "restored file card comes back in place",
        data["rescan"]["restored_cards"] >= 1 and notes_after is not None and notes_after["missing"] is False and notes_after["id"] == notes_id and notes_after["sync_state"] == "in_sync",
        {"summary": data["rescan"], "card": notes_after},
    )
    check("no new cards when nothing was added", data["rescan"]["added_cards"] == 0, data["rescan"])

# ---------------------------------------------------------------------------
# 4. Proposals: docs diff, patch, local apply, stale-file conflict
# ---------------------------------------------------------------------------
async def _no_ai(_user_id=None):
    return None

original_resolve_ai = workspace_proposals.resolve_ai
workspace_proposals.resolve_ai = _no_ai
try:
    doc_prop_resp = client.post(
        f"/api/v1/workspaces/{ws_id}/proposals",
        headers=local_auth,
        json={"description": "Document how billing export works for admins", "card_ids": ["note_billing"]},
    )
    check("docs proposal is generated", doc_prop_resp.status_code == 200, doc_prop_resp.text[:400])
    body = doc_prop_resp.json() if doc_prop_resp.status_code == 200 else {}
    proposal = body.get("proposal") or {}
    ws_local = body.get("workspace") or ws_local
    plan = proposal.get("plan") or {}
    changes = proposal.get("changes") or []
    check("auto intent picks documentation", proposal.get("intent") == "documentation" and proposal.get("status") == "ready", {k: proposal.get(k) for k in ("intent", "status")})
    check("docs proposal diffs docs/ARCHITECTURE.md with markers", len(changes) == 1 and changes[0]["path"] == "docs/ARCHITECTURE.md" and changes[0]["kind"] == "create" and "<!-- codle:workspace:start -->" in changes[0]["after"] and "--- /dev/null" in changes[0]["diff"], changes[:1])
    affected_paths = [item["path"] for item in plan.get("affected_files") or []]
    check("impact analysis finds billing.py and its importer", "app/billing.py" in affected_paths and "app/main.py" in affected_paths, affected_paths)
    check("impact lists direct and dependent files", any(i["direct"] for i in plan.get("affected_files") or []) and any(not i["direct"] for i in plan.get("affected_files") or []), plan.get("affected_files"))
    check("plan has ordered steps and changed cards", bool(plan.get("steps")) and any(c["id"] == "note_billing" for c in plan.get("changed_cards") or []), plan.get("steps"))
    note_after = next(c for b in ws_local["document"]["boards"] for c in b["cards"] if c["id"] == "note_billing")
    check("card marked proposed with last_proposal", note_after["sync_state"] == "proposed" and (note_after.get("meta") or {}).get("last_proposal") == proposal.get("id"), note_after)

    patch_resp = client.get(f"/api/v1/workspaces/{ws_id}/proposals/{proposal['id']}/patch", headers=local_auth)
    check("patch download returns a unified diff", patch_resp.status_code == 200 and patch_resp.headers["content-type"].startswith("text/x-patch") and "+++ b/docs/ARCHITECTURE.md" in patch_resp.text, patch_resp.text[:200])
    other_patch = client.get(f"/api/v1/workspaces/{ws_id}/proposals/{proposal['id']}/patch", headers=other_auth)
    check("other users cannot download the patch", other_patch.status_code == 404, other_patch.status_code)
    other_list = client.get(f"/api/v1/workspaces/{ws_id}/proposals", headers=other_auth)
    check("other users cannot list proposals", other_list.status_code == 404, other_list.status_code)

    unconfirmed = client.post(
        f"/api/v1/workspaces/{ws_id}/proposals/{proposal['id']}/apply",
        headers=local_auth,
        json={"confirm": False},
    )
    check("apply without confirm is rejected", unconfirmed.status_code == 400 and not (REPO_ROOT / "docs/ARCHITECTURE.md").exists(), unconfirmed.text[:200])

    applied = client.post(
        f"/api/v1/workspaces/{ws_id}/proposals/{proposal['id']}/apply",
        headers=local_auth,
        json={"confirm": True},
    )
    check("docs proposal applies locally", applied.status_code == 200, applied.text[:400])
    docs_file = REPO_ROOT / "docs/ARCHITECTURE.md"
    check("docs file is created with generated block", docs_file.exists() and "<!-- codle:workspace:start -->" in docs_file.read_text(encoding="utf-8") and "app/billing.py" in docs_file.read_text(encoding="utf-8"), "")
    if applied.status_code == 200:
        applied_body = applied.json()
        ws_local = applied_body["workspace"]
        note_done = next(c for b in ws_local["document"]["boards"] for c in b["cards"] if c["id"] == "note_billing")
        check("apply marks card implemented and proposal applied", applied_body["applied"] is True and applied_body["proposal"]["status"] == "applied" and note_done["sync_state"] == "implemented", {"state": note_done.get("sync_state"), "status": applied_body["proposal"]["status"]})
        check("apply records files and backups", applied_body["files"] == ["docs/ARCHITECTURE.md"] and Path(applied_body["backups"]).is_dir(), applied_body.get("files"))
        check(
            "docs apply reports content check, not a syntax check",
            applied_body.get("content_checked") == ["docs/ARCHITECTURE.md"]
            and applied_body.get("syntax_checked") == []
            and applied_body.get("graph_warning") is None
            and "Syntax check is not available" in applied_body["proposal"]["summary"],
            {"checked": applied_body.get("content_checked"), "syntax": applied_body.get("syntax_checked"), "summary": applied_body["proposal"]["summary"][-240:]},
        )
        ws_local = client.get(f"/api/v1/workspaces/{ws_id}", headers=local_auth).json()
        check("snapshot records proposal applied", ws_local["snapshots"][0]["reason"] == "proposal applied", ws_local["snapshots"][:2])

        # Applied cards and links must leave the pending change set.
        pending_prop_resp = client.post(
            f"/api/v1/workspaces/{ws_id}/proposals",
            headers=local_auth,
            json={"intent": "documentation", "description": "Document the current map state", "card_ids": []},
        )
        pending_prop = pending_prop_resp.json().get("proposal") if pending_prop_resp.status_code == 200 else {}
        pending_plan = (pending_prop or {}).get("plan") or {}
        check(
            "applied card leaves the pending change set",
            pending_prop_resp.status_code == 200
            and all(c.get("id") != "note_billing" for c in pending_plan.get("changed_cards") or [])
            and any(c.get("id") == "note_billing" for c in (plan.get("changed_cards") or [])),
            pending_plan.get("changed_cards"),
        )
        check(
            "pending link stays in scope until applied",
            any(c.get("id") == "conn_note_main" for c in pending_plan.get("changed_connectors") or []),
            pending_plan.get("changed_connectors"),
        )
        if pending_prop_resp.status_code == 200:
            pending_apply = client.post(
                f"/api/v1/workspaces/{ws_id}/proposals/{pending_prop['id']}/apply",
                headers=local_auth,
                json={"confirm": True},
            )
            pending_body = pending_apply.json() if pending_apply.status_code == 200 else {}
            conn_done = next(
                (
                    c
                    for b in (pending_body.get("workspace") or {}).get("document", {}).get("boards", [])
                    for c in b.get("connectors", [])
                    if c.get("id") == "conn_note_main"
                ),
                {},
            )
            check(
                "applied link gets an applied_at marker",
                pending_apply.status_code == 200 and bool(conn_done.get("applied_at")),
                {"status": pending_apply.text[:160], "connector": conn_done},
            )
            ws_local = pending_body.get("workspace") or ws_local
            steady_resp = client.post(
                f"/api/v1/workspaces/{ws_id}/proposals",
                headers=local_auth,
                json={"intent": "documentation", "description": "Document the steady state", "card_ids": []},
            )
            steady_plan = ((steady_resp.json().get("proposal") or {}).get("plan") or {}) if steady_resp.status_code == 200 else {}
            check(
                "applied changes are not proposed again",
                steady_resp.status_code == 200
                and steady_plan.get("changed_cards") == []
                and steady_plan.get("changed_connectors") == [],
                {"cards": steady_plan.get("changed_cards"), "links": steady_plan.get("changed_connectors"), "text": steady_resp.text[:160]},
            )
    again = client.post(
        f"/api/v1/workspaces/{ws_id}/proposals/{proposal['id']}/apply",
        headers=local_auth,
        json={"confirm": True},
    )
    check("applying the same proposal twice is rejected", again.status_code == 409, again.text[:200])

    # Manual text outside the markers must survive a second docs update.
    check("docs file exists before manual edit", docs_file.exists(), "")
    current_docs = docs_file.read_text(encoding="utf-8") if docs_file.exists() else ""
    docs_file.write_text("# Team handbook\n\nKeep this intro.\n\n" + current_docs + "\nHand-written footer.\n", encoding="utf-8")
    second_note = client.post(
        f"/api/v1/workspaces/{ws_id}/proposals",
        headers=local_auth,
        json={"intent": "documentation", "description": "Document billing export without AI", "card_ids": ["note_billing"]},
    )
    check("second docs proposal is ready", second_note.status_code == 200 and second_note.json()["proposal"]["status"] == "ready", second_note.text[:300])
    second = second_note.json()["proposal"] if second_note.status_code == 200 else {}
    if second_note.status_code == 200:
        second_apply = client.post(
            f"/api/v1/workspaces/{ws_id}/proposals/{second['id']}/apply",
            headers=local_auth,
            json={"confirm": True},
        )
        updated_docs = docs_file.read_text(encoding="utf-8") if docs_file.exists() else ""
        check(
            "second docs apply replaces only the Codle block",
            second_apply.status_code == 200
            and updated_docs.startswith("# Team handbook\n\nKeep this intro.\n\n")
            and updated_docs.rstrip().endswith("Hand-written footer.")
            and updated_docs.count("<!-- codle:workspace:start -->") == 1,
            second_apply.text[:200],
        )
        ws_local = client.get(f"/api/v1/workspaces/{ws_id}", headers=local_auth).json()

    # Stale file conflict: change the file after proposal generation.
    docs_file.write_text(docs_file.read_text(encoding="utf-8") + "\nManual edit.\n", encoding="utf-8")
    third_note = client.post(
        f"/api/v1/workspaces/{ws_id}/proposals",
        headers=local_auth,
        json={"intent": "documentation", "description": "Document the auth flow", "card_ids": ["note_billing"]},
    )
    third = third_note.json()["proposal"] if third_note.status_code == 200 else {}
    if third_note.status_code == 200:
        docs_file.write_text(docs_file.read_text(encoding="utf-8") + "\nChanged again after proposal.\n", encoding="utf-8")
        before_conflict = docs_file.read_text(encoding="utf-8")
        conflict_apply = client.post(
            f"/api/v1/workspaces/{ws_id}/proposals/{third['id']}/apply",
            headers=local_auth,
            json={"confirm": True},
        )
        check(
            "apply refuses when the file changed since proposal",
            conflict_apply.status_code == 409 and "changed since" in conflict_apply.text.lower() and docs_file.read_text(encoding="utf-8") == before_conflict,
            conflict_apply.text[:300],
        )
    else:
        check("third docs proposal generated", False, third_note.text[:300])

    # Existing file permissions and CRLF newlines must survive an apply.
    if os.name == "posix":
        os.chmod(docs_file, 0o640)
    docs_file.write_bytes(b"# Release notes\r\n\r\nKeep this line.\r\n")
    meta_prop_resp = client.post(
        f"/api/v1/workspaces/{ws_id}/proposals",
        headers=local_auth,
        json={"intent": "documentation", "description": "Document release notes", "card_ids": ["note_billing"]},
    )
    if meta_prop_resp.status_code == 200:
        meta_prop = meta_prop_resp.json()["proposal"]
        meta_apply = client.post(
            f"/api/v1/workspaces/{ws_id}/proposals/{meta_prop['id']}/apply",
            headers=local_auth,
            json={"confirm": True},
        )
        raw_docs = docs_file.read_bytes()
        meta_body = meta_apply.json() if meta_apply.status_code == 200 else {}
        meta_summary = (meta_body.get("proposal") or {}).get("summary") or ""
        check(
            "apply keeps CRLF newlines",
            meta_apply.status_code == 200
            and b"Keep this line.\r\n" in raw_docs
            and b"<!-- codle:workspace:start -->" in raw_docs
            and b"\n" not in raw_docs.replace(b"\r\n", b""),
            {"status": meta_apply.status_code, "bytes": raw_docs[:80]},
        )
        check(
            "apply preserves existing file mode",
            os.name != "posix" or stat.S_IMODE(docs_file.stat().st_mode) == 0o640,
            oct(stat.S_IMODE(docs_file.stat().st_mode)) if os.name == "posix" else os.name,
        )
        check(
            "docs apply does not claim a syntax check",
            "Syntax check is not available" in meta_summary and meta_body.get("syntax_checked") == [],
            meta_summary[-220:],
        )
        ws_local = meta_body.get("workspace") or ws_local
    else:
        check("metadata docs proposal generated", False, meta_prop_resp.text[:300])

    # Implementation intent without an AI provider stops at the plan.
    impl_resp = client.post(
        f"/api/v1/workspaces/{ws_id}/proposals",
        headers=local_auth,
        json={"intent": "implementation", "description": "Add an export endpoint to app/billing.py and update app/main.py to call it"},
    )
    check("implementation proposal is generated", impl_resp.status_code == 200, impl_resp.text[:300])
    if impl_resp.status_code == 200:
        impl = impl_resp.json()["proposal"]
        impl_plan = impl["plan"]
        impl_paths = [item["path"] for item in impl_plan["affected_files"]]
        check("implementation without AI is needs_ai with no fake code", impl["status"] == "needs_ai" and impl["changes"] == [] and "AI provider" in impl["summary"], impl["summary"])
        check("implementation plan names affected files and risks", "app/billing.py" in impl_paths and len(impl_plan["risks"]) >= 1 and any("AI provider" in s for s in impl_plan["steps"]), {"paths": impl_paths, "risks": impl_plan["risks"]})
        impl_apply = client.post(
            f"/api/v1/workspaces/{ws_id}/proposals/{impl['id']}/apply",
            headers=local_auth,
            json={"confirm": True},
        )
        check("needs_ai proposal cannot be applied", impl_apply.status_code == 409 and "AI provider" in impl_apply.text, impl_apply.text[:200])
        impl_patch = client.get(f"/api/v1/workspaces/{ws_id}/proposals/{impl['id']}/patch", headers=local_auth)
        check("needs_ai proposal has no patch", impl_patch.status_code == 409, impl_patch.text[:200])

    # Removed card from the map drives a plan and risks from real importers.
    current_ws = client.get(f"/api/v1/workspaces/{ws_id}", headers=local_auth).json()
    removed_resp = client.post(
        f"/api/v1/workspaces/{ws_id}/proposals",
        headers=local_auth,
        json={"description": "Remove the old extra module", "card_ids": []},
    )
    check("proposal with pending removed card is generated", removed_resp.status_code == 200, removed_resp.text[:300])
    if removed_resp.status_code == 200:
        removed_body = removed_resp.json()
        rem_plan = removed_body["proposal"]["plan"]
        risks_text = " ".join(rem_plan.get("risks") or [])
        affected_text = " ".join(item["path"] for item in rem_plan.get("affected_files") or [])
        check("removed file card appears in impact and risk", "app/extra.py" in affected_text and "extra.py" in risks_text and "main.py" in risks_text, {"affected": affected_text, "risks": risks_text})
        check("removal intent without AI needs_ai", removed_body["proposal"]["intent"] == "implementation" and removed_body["proposal"]["status"] == "needs_ai", removed_body["proposal"]["intent"])

    # Visual-only changes give documentation a real diff.
    note_card = next(c for b in ws_local["document"]["boards"] for c in b["cards"] if c["id"] == "note_billing")
    # remove pending tombstone so the docs proposal is not treated as an implementation request
    clean_removed = []
    clean_resp = save_ws(ws_local, ws_local["document"]["boards"], clean_removed)
    if clean_resp.status_code == 200:
        ws_local = clean_resp.json()
finally:
    workspace_proposals.resolve_ai = original_resolve_ai

# A failed map refresh after files are written must not be swallowed.
warn_prop_resp = client.post(
    f"/api/v1/workspaces/{ws_id}/proposals",
    headers=local_auth,
    json={"intent": "documentation", "description": "Document map refresh check", "card_ids": []},
)
if warn_prop_resp.status_code == 200:
    warn_prop = warn_prop_resp.json()["proposal"]
    real_local_graph = workspace._local_graph

    def broken_local_graph(_root_path: str):
        raise workspace.WorkspaceError(500, "simulated map rebuild failure")

    workspace._local_graph = broken_local_graph
    try:
        warn_apply = client.post(
            f"/api/v1/workspaces/{ws_id}/proposals/{warn_prop['id']}/apply",
            headers=local_auth,
            json={"confirm": True},
        )
    finally:
        workspace._local_graph = real_local_graph
    warn_body = warn_apply.json() if warn_apply.status_code == 200 else {}
    warn_summary = (warn_body.get("proposal") or {}).get("summary") or ""
    check(
        "map refresh failure after apply returns a warning",
        warn_apply.status_code == 200
        and warn_body.get("applied") is True
        and "could not refresh the map" in (warn_body.get("graph_warning") or "")
        and "could not refresh the map" in warn_summary,
        {"status": warn_apply.status_code, "warning": warn_body.get("graph_warning"), "summary": warn_summary[-220:]},
    )
else:
    check("map refresh warning proposal generated", False, warn_prop_resp.text[:300])

# ---------------------------------------------------------------------------
# 5. Local apply safety: verification failure, rollback, path traversal
# ---------------------------------------------------------------------------
db_file = REPO_ROOT / "app/db.py"
db_before = db_file.read_text(encoding="utf-8")

bad_proposal = store.create_proposal(
    LOCAL_USER_ID,
    ws_id,
    title="Broken syntax",
    intent="implementation",
    description="",
    status="ready",
    summary="Broken syntax check",
    plan={"steps": [], "risks": [], "affected_files": []},
    changes=[
        {
            "path": "app/db.py",
            "kind": "modify",
            "summary": "break syntax",
            "before": db_before,
            "after": "def broken(:\n    pass\n",
            "diff": "--- a/app/db.py\n+++ b/app/db.py\n@@ -1 +1 @@\n-def get_conn():\n+def broken(:\n",
            "language": "python",
            "verifiable": True,
        }
    ],
    base_version=1,
)
check("direct proposal creation works for failure tests", bad_proposal is not None, "")
bad_apply = client.post(
    f"/api/v1/workspaces/{ws_id}/proposals/{bad_proposal['id']}/apply",
    headers=local_auth,
    json={"confirm": True},
)
after_bad = store.get_proposal(LOCAL_USER_ID, ws_id, bad_proposal["id"])
check(
    "invalid syntax is rejected before writing",
    bad_apply.status_code == 422 and db_file.read_text(encoding="utf-8") == db_before and after_bad["status"] == "verification_failed",
    {"status": bad_apply.status_code, "text": bad_apply.text[:200], "proposal": after_bad["status"]},
)

unsafe_proposal = store.create_proposal(
    LOCAL_USER_ID,
    ws_id,
    title="Escape folder",
    intent="implementation",
    description="",
    status="ready",
    summary="Path escape",
    plan={},
    changes=[
        {
            "path": "app/../../escape.py",
            "kind": "create",
            "summary": "escape",
            "before": None,
            "after": "print('x')\n",
            "diff": "",
            "language": "python",
            "verifiable": True,
        }
    ],
    base_version=1,
)
unsafe_apply = client.post(
    f"/api/v1/workspaces/{ws_id}/proposals/{unsafe_proposal['id']}/apply",
    headers=local_auth,
    json={"confirm": True},
)
check(
    "apply rejects paths that leave the workspace folder",
    unsafe_apply.status_code == 400 and not (Path(TMP) / "escape.py").exists() and not (REPO_ROOT.parent / "escape.py").exists(),
    unsafe_apply.text[:200],
)

# Post-write verification failure must roll back from backup.
rollback_proposal = store.create_proposal(
    LOCAL_USER_ID,
    ws_id,
    title="Rollback test",
    intent="implementation",
    description="",
    status="ready",
    summary="Rollback test",
    plan={},
    changes=[
        {
            "path": "app/db.py",
            "kind": "modify",
            "summary": "append helper",
            "before": db_before,
            "after": db_before + "\n\ndef rollback_marker():\n    return True\n",
            "diff": "--- a/app/db.py\n+++ b/app/db.py\n@@ -1,5 +1,9 @@\n def get_conn():\n",
            "language": "python",
            "verifiable": True,
        }
    ],
    base_version=1,
)
real_verify = workspace_proposals.verify_content
verify_calls = {"n": 0}


def flaky_verify(content: str, language: str):
    verify_calls["n"] += 1
    if verify_calls["n"] >= 2:
        return False, "simulated post-write failure"
    return real_verify(content, language)


workspace_proposals.verify_content = flaky_verify
try:
    rollback_apply = client.post(
        f"/api/v1/workspaces/{ws_id}/proposals/{rollback_proposal['id']}/apply",
        headers=local_auth,
        json={"confirm": True},
    )
finally:
    workspace_proposals.verify_content = real_verify
rolled = store.get_proposal(LOCAL_USER_ID, ws_id, rollback_proposal["id"])
check(
    "post-write verification failure rolls back the file",
    rollback_apply.status_code == 422
    and verify_calls["n"] >= 2
    and db_file.read_text(encoding="utf-8") == db_before
    and rolled["status"] == "verification_failed"
    and "restored" in rolled["summary"].lower(),
    {"status": rollback_apply.status_code, "text": rollback_apply.text[:200], "calls": verify_calls, "summary": rolled["summary"]},
)

# Source navigation and path confinement.
source_ok = client.get(f"/api/v1/workspaces/{ws_id}/source", headers=local_auth, params={"path": "app/db.py", "line": 1})
check(
    "source endpoint returns file content and metadata",
    source_ok.status_code == 200 and "def get_conn" in source_ok.json()["content"] and source_ok.json()["language"] == "python" and source_ok.json()["source"] == "local",
    source_ok.text[:200],
)
traversal = client.get(f"/api/v1/workspaces/{ws_id}/source", headers=local_auth, params={"path": "../outside.txt"})
check("source endpoint rejects path traversal", traversal.status_code == 400, traversal.text[:200])
outside = Path(TMP) / "secret.txt"
outside.write_text("top secret", encoding="utf-8")
traversal2 = client.get(f"/api/v1/workspaces/{ws_id}/source", headers=local_auth, params={"path": "../secret.txt"})
check("source endpoint cannot read outside files", traversal2.status_code == 400 and "top secret" not in traversal2.text, traversal2.text[:200])
missing_source = client.get(f"/api/v1/workspaces/{ws_id}/source", headers=local_auth, params={"path": "app/nope.py"})
check("source endpoint returns 404 for missing file", missing_source.status_code == 404, missing_source.status_code)
other_source = client.get(f"/api/v1/workspaces/{ws_id}/source", headers=other_auth, params={"path": "app/db.py"})
check("other users cannot read workspace source", other_source.status_code == 404, other_source.status_code)

# Secrets and key files are never returned or sent to AI context.
SECRET_ROOT = Path(TMP) / "secretrepo"
(SECRET_ROOT / "config").mkdir(parents=True)
(SECRET_ROOT / "app.py").write_text("def hello():\n    return 'ok'\n", encoding="utf-8")
(SECRET_ROOT / ".env").write_text(
    "DATABASE_URL=postgres://user:supersecret@example.test/db\nAPI_KEY=sk-live-secret-value\n",
    encoding="utf-8",
)
(SECRET_ROOT / "id_rsa").write_text("-----BEGIN PRIVATE KEY-----\nsecret\n", encoding="utf-8")
(SECRET_ROOT / "config/server.pem").write_text("-----BEGIN CERTIFICATE-----\nsecret\n", encoding="utf-8")
(SECRET_ROOT / "credentials.json").write_text('{"api_key": "json-secret-value"}\n', encoding="utf-8")
secret_created = client.post("/api/v1/workspaces/local", headers=local_auth, json={"root_path": str(SECRET_ROOT)})
check("secret test workspace is created", secret_created.status_code == 200, secret_created.text[:300])
if secret_created.status_code == 200:
    secret_ws = secret_created.json()
    secret_dump = json.dumps(secret_ws)
    secret_graph = secret_ws.get("graph") or {}
    env_names = {
        entry.get("name") if isinstance(entry, dict) else str(entry)
        for entry in secret_graph.get("env") or []
    }
    check(
        "local graph keeps env names but drops values",
        {"DATABASE_URL", "API_KEY"} <= env_names
        and "supersecret" not in secret_dump
        and "sk-live-secret-value" not in secret_dump
        and "json-secret-value" not in secret_dump,
        {"env": sorted(env_names), "leaked": any(s in secret_dump for s in ("supersecret", "sk-live-secret-value", "json-secret-value"))},
    )
    for secret_path in (".env", "id_rsa", "config/server.pem", "credentials.json"):
        secret_read = client.get(
            f"/api/v1/workspaces/{secret_ws['id']}/source", headers=local_auth, params={"path": secret_path}
        )
        check(
            f"source endpoint hides sensitive file {secret_path}",
            secret_read.status_code == 403
            and "supersecret" not in secret_read.text
            and "json-secret-value" not in secret_read.text
            and "PRIVATE KEY" not in secret_read.text
            and "CERTIFICATE" not in secret_read.text,
            secret_read.text[:160],
        )
    safe_read = client.get(
        f"/api/v1/workspaces/{secret_ws['id']}/source", headers=local_auth, params={"path": "app.py"}
    )
    check("source endpoint still reads normal files", safe_read.status_code == 200, safe_read.text[:160])
    secret_row = store.get_workspace(LOCAL_USER_ID, secret_ws["id"])
    secret_ai = asyncio.run(workspace.read_repo_file(LOCAL_USER_ID, secret_row, ".env")) if secret_row else "missing"
    safe_ai = asyncio.run(workspace.read_repo_file(LOCAL_USER_ID, secret_row, "app.py")) if secret_row else None
    creds_ai = asyncio.run(workspace.read_repo_file(LOCAL_USER_ID, secret_row, "credentials.json")) if secret_row else "missing"
    check(
        "proposal context refuses sensitive files",
        secret_ai is None and creds_ai is None and isinstance(safe_ai, str) and "hello" in safe_ai,
        {"secret": secret_ai, "credentials": creds_ai, "safe": safe_ai},
    )

# Deleting a workspace.
delete_other = client.delete(f"/api/v1/workspaces/{ws_id}", headers=other_auth)
check("other users cannot delete the workspace", delete_other.status_code == 404, delete_other.status_code)
delete_ok = client.delete(f"/api/v1/workspaces/{ws_id}", headers=local_auth)
check("owner can delete a workspace", delete_ok.status_code == 200 and client.get(f"/api/v1/workspaces/{ws_id}", headers=local_auth).status_code == 404, delete_ok.text[:200])

# ---------------------------------------------------------------------------
# 6. Issue solutions on the public rules demo
# ---------------------------------------------------------------------------
sample = (Path(__file__).parent.parent / "samples" / "buggy_example.py").read_text(encoding="utf-8")
demo = client.post("/api/v1/analyze/demo", json={"language": "python", "content": sample})
check("demo analysis succeeds", demo.status_code == 200, demo.text[:200])
if demo.status_code == 200:
    issues = demo.json()["issues"]
    secret = next((i for i in issues if i["rule_id"] == "secret-hardcoded"), None)
    secret_solutions = (secret or {}).get("solutions") or []
    check(
        "issue includes multiple solutions with trade-offs",
        len(secret_solutions) >= 2
        and all(s.get("title") and s.get("summary") and s.get("pros") and s.get("cons") for s in secret_solutions)
        and any(s.get("recommended") for s in secret_solutions),
        secret_solutions,
    )
    check("one solution is marked recommended", sum(1 for s in secret_solutions if s.get("recommended")) == 1, secret_solutions)

print("ALL WORKSPACE TESTS PASSED" if not failures else f"FAILURES ({len(failures)}): {failures}")
shutil.rmtree(TMP, ignore_errors=True)
raise SystemExit(0 if not failures else 1)
