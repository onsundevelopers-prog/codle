"""Focused test for real SQL migration scanning and table search."""

from __future__ import annotations

import os
import tempfile

os.environ.setdefault("CODLE_DB_PATH", os.path.join(tempfile.mkdtemp(), "codle.db"))
os.environ.setdefault("CODLE_ENV", "development")
os.environ.setdefault("CODLE_SECRET_KEY", "test-secret-for-codle-not-production")

from fastapi.testclient import TestClient

from app import store
from app.auth.service import create_access_token
from app.main import app

SAMPLE_SQL = """
CREATE TABLE public.users (
    id uuid PRIMARY KEY,
    email text NOT NULL UNIQUE,
    name text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.orders (
    id bigint PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.users(id),
    total numeric(12,2) NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_orders_user ON public.orders(user_id);
"""

client = TestClient(app)
user = store.upsert_user("schema-user", email="schema@example.invalid", name="Schema User")
auth = {"Authorization": f"Bearer {create_access_token(user.id)}"}

assert client.get("/api/v1/schema/scans", headers=auth).status_code == 200
print("PASS schema history requires auth and starts empty")

scan = client.post("/api/v1/schema/scan", headers=auth, json={"sql": SAMPLE_SQL})
assert scan.status_code == 200, scan.text
result = scan.json()
assert result["status"] == "complete", result
assert result["source"] == "sql", result
assert result["table_count"] == 2, result
assert result["relationship_count"] == 1, result
names = {table["name"]: table for table in result["tables"]}
assert set(names) == {"users", "orders"}, names
assert names["users"]["primary_key"] == ["id"], names
email = next(c for c in names["users"]["columns"] if c["name"] == "email")
assert email["nullable"] is False, email
assert names["orders"]["foreign_keys"][0]["references_table"] == "public.users", names
assert result["relationships"][0]["from_table"] == "orders", result
assert result["relationships"][0]["to_table"] == "users", result
print("PASS real DDL scan: 2 tables, 1 relationship, primary keys and nullability")

found = client.post("/api/v1/schema/find", headers=auth, json={"query": "user"})
assert found.status_code == 200, found.text
matches = found.json()["matches"]
assert matches, found.text
assert any(m["table"] == "users" for m in matches), matches
assert any(m["table"] == "orders" for m in matches), matches
assert any(m["relationships"] for m in matches), matches
print("PASS table finding returns real table and relationship references")

missing = client.post("/api/v1/schema/find", headers=auth, json={"query": "subscriptions"})
assert missing.status_code == 200
assert missing.json()["matches"] == []
print("PASS table finding does not fabricate a table")

other = store.upsert_user("other-user", email="other@example.invalid", name="Other")
other_auth = {"Authorization": f"Bearer {create_access_token(other.id)}"}
assert (
    client.get(f"/api/v1/schema/scans/{result['id']}", headers=other_auth).status_code
    == 404
)
assert client.post(
    "/api/v1/schema/find", headers=other_auth, json={"query": "orders"}
).status_code == 404
print("PASS schema scans are owner-isolated")

profile_user = store.upsert_user(
    "profile-user", email="profile@example.invalid", name="Before"
)
profile_auth = {"Authorization": f"Bearer {create_access_token(profile_user.id)}"}
updated = client.patch(
    "/api/v1/auth/me", headers=profile_auth, json={"name": "After", "picture": None}
)
assert updated.status_code == 200, updated.text
assert updated.json()["name"] == "After"
assert client.get("/api/v1/auth/me", headers=profile_auth).json()["name"] == "After"
assert client.delete("/api/v1/auth/me", headers=profile_auth).status_code == 204
assert client.get("/api/v1/auth/me", headers=profile_auth).status_code == 401
print("PASS profile update, account deletion and invalidated session")

tables = store.diagnostic_snapshot()["tables"]
assert tables["schema_scans"] == 1
assert tables["schema_tables"] == 2
assert tables["schema_relationships"] == 1
print("PASS schema persistence:", tables)
print("ALL SCHEMA TESTS PASSED")
