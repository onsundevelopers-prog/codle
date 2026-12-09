"""Read-only schema scan and table search endpoints."""

from __future__ import annotations

import re

from fastapi import APIRouter, Depends, HTTPException, Request

from app import github, schema, store
from app.models import SchemaFindRequest, SchemaScanRequest, UserProfile
from app.rate_limit import check_github_scan_limits
from app.routers.auth import get_current_user

router = APIRouter(prefix="/schema", tags=["schema"])
_NAME = re.compile(r"^[A-Za-z0-9_.-]+$")


@router.post("/scan")
async def scan_schema(
    body: SchemaScanRequest,
    request: Request,
    user: UserProfile = Depends(get_current_user),
) -> dict:
    check_github_scan_limits(request, user.id)
    if body.sql is not None:
        try:
            tables, relationships, warnings = schema.scan_sql(body.sql)
        except ValueError as exc:
            raise HTTPException(status_code=413, detail=str(exc)) from exc
        if not tables:
            raise HTTPException(status_code=422, detail="No CREATE TABLE statement was found.")
        result = store.save_schema_scan(
            user.id,
            owner="local",
            repo="sql-input",
            ref=None,
            source="sql",
            tables=tables,
            relationships=relationships,
            warnings=warnings,
        )
        return result
    if not body.owner or not body.repo:
        raise HTTPException(status_code=400, detail="Provide owner and repo, or SQL text.")
    if not _NAME.match(body.owner) or not _NAME.match(body.repo):
        raise HTTPException(status_code=400, detail="Owner or repository name is invalid.")
    try:
        sources = await schema.fetch_sql_sources(user.id, body.owner, body.repo, body.ref)
    except github.GitHubError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    if not sources:
        raise HTTPException(status_code=422, detail="No .sql migration files were found.")
    sql_text = "\n\n".join(f"-- {s['path']}\n{s['content']}" for s in sources)
    try:
        tables, relationships, warnings = schema.scan_sql(sql_text)
    except ValueError as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    if not tables:
        raise HTTPException(status_code=422, detail="No CREATE TABLE statement was found in the SQL files.")
    warnings = warnings + [f"Scanned {len(sources)} SQL file(s)."]
    return store.save_schema_scan(
        user.id,
        owner=body.owner,
        repo=body.repo,
        ref=body.ref,
        source="github_sql",
        tables=tables,
        relationships=relationships,
        warnings=warnings,
    )


@router.get("/scans")
async def schema_scans(user: UserProfile = Depends(get_current_user)) -> dict:
    return {"scans": store.list_schema_scans(user.id)}


@router.get("/scans/{scan_id}")
async def schema_scan_detail(
    scan_id: str, user: UserProfile = Depends(get_current_user)
) -> dict:
    result = store.get_schema_scan(user.id, scan_id)
    if not result:
        raise HTTPException(status_code=404, detail="Schema scan not found.")
    return result


@router.post("/find")
async def find_schema(
    body: SchemaFindRequest, user: UserProfile = Depends(get_current_user)
) -> dict:
    scan_id = body.scan_id or store.latest_schema_scan_id(user.id)
    if not scan_id:
        raise HTTPException(status_code=404, detail="No schema scan exists. Run a schema scan first.")
    result = store.get_schema_scan(user.id, scan_id)
    if not result:
        raise HTTPException(status_code=404, detail="Schema scan not found.")
    matches = schema.find_tables(result["tables"], result["relationships"], body.query)
    return {
        "scan_id": scan_id,
        "query": body.query,
        "matches": matches,
        "table_count": result["table_count"],
        "source": result["source"],
        "owner": result["owner"],
        "repo": result["repo"],
    }
