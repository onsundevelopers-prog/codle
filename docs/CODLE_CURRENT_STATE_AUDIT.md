# Codle Current State Audit

> Historical audit from 2026-12-09. For the current state, see
> [Project status, 2026-12-15](PROJECT_STATUS_2026-12-15.md).

**Date:** 2026-12-09
**Branch:** `freebuff/ed99a32e6ee58306d8129f1b`
**Method:** repository inspection and executable checks. This is not a claim that every screen was tested.

## Classification key

- **VERIFIED WORKING** — exercised in this workspace with real input.
- **PARTIALLY IMPLEMENTED** — real code exists, but a required path is untested or incomplete.
- **UI ONLY** — visible interface without working persistence or integration.
- **NOT IMPLEMENTED** — absent.
- **BROKEN** — present but fails a required behavior.
- **BLOCKED BY CREDENTIALS** — cannot be completed without a real external grant.

## Application surface

| Area | Exists | Classification | Evidence and limit |
| --- | --- | --- | --- |
| Web landing page | `web/src/pages/LandingPage.tsx` | UI ONLY | Marketing copy. No account or project actions. |
| Web scan page | `web/src/pages/ScanPage.tsx` | PARTIALLY IMPLEMENTED | Links to real sign-in and dashboard pages. It does not run a scan itself. |
| Web account dashboard | `web/src/pages/DashboardPage.tsx` | PARTIALLY IMPLEMENTED | Real `/login`, `/auth/callback` and `/dashboard` routes. Loads live profile, GitHub status, repositories, scans, findings, schema scans and table search. Build passes; live OAuth callback was not tested. |
| Google login endpoint | `backend/app/routers/auth.py` | PARTIALLY IMPLEMENTED | Token verification and JWT issuance exist. No browser Google client is configured. |
| GitHub login | `backend/app/github.py`, `routers/github.py` | PARTIALLY IMPLEMENTED | Start URL, state, callback JSON and browser redirect exist. No real consent callback was completed. |
| GitHub disconnect | `POST /api/v1/github/disconnect` | PARTIALLY IMPLEMENTED | Removes the encrypted grant; endpoint is added with the scan surface. |
| User profile | `PATCH /api/v1/auth/me` | VERIFIED WORKING | Name update and account deletion tested in `test_schema_backend.py`. No profile UI. |
| Account deletion | `DELETE /api/v1/auth/me` | VERIFIED WORKING | Cascades owned rows; old JWT is rejected after deletion. |
| SQLite persistence | `backend/app/store.py` | VERIFIED WORKING | Users, connections, scans, findings, schema scans and relationships persist across processes. |
| PostgreSQL/Supabase backend | none active | BLOCKED BY CREDENTIALS | The configured Supabase project is a stock/classroom project. It has no `scans`, `findings`, `projects` or Codle schema. |
| Row Level Security | none active | NOT IMPLEMENTED | SQLite owner queries are used locally. Supabase RLS cannot be applied without the correct project. |
| GitHub repo listing | `GET /api/v1/github/repos` | PARTIALLY IMPLEMENTED | Calls the GitHub API with an encrypted stored token. A real user token was not available. |
| GitHub repository scan | `POST /api/v1/github/scan` | VERIFIED WORKING | Real public `OWASP/NodeGoat`: 40 files, 79 findings, source archive, ref `HEAD`. |
| Private repository scan | same | BLOCKED BY CREDENTIALS | Needs an authorized private repository or GitHub App installation. |
| Scan history/detail | `/api/v1/github/scans` | VERIFIED WORKING | Owner-isolated history and detail tested. Second user gets 404. |
| Scan cancellation | none | NOT IMPLEMENTED | No job queue or cancel endpoint. |
| Incremental rescan | none | NOT IMPLEMENTED | Each scan fetches the repository again. |
| SQL migration schema scan | `POST /api/v1/schema/scan` | VERIFIED WORKING | Parses real `CREATE TABLE`, FK and index statements. Test: 2 tables, 1 relationship. |
| GitHub `.sql` schema scan | same with `owner`/`repo` | PARTIALLY IMPLEMENTED | Reads `.sql` files from GitHub's source archive. Not tested against a live public repo in this pass. |
| Live PostgreSQL/Supabase schema inspection | none | BLOCKED BY CREDENTIALS | No read-only database URL or correct project. No customer records are read. |
| Table finding | `POST /api/v1/schema/find` | VERIFIED WORKING | Returns exact table, matching columns and relationships. Returns no matches for unknown terms. |
| Schema history/detail | `/api/v1/schema/scans` | VERIFIED WORKING | Owner-isolated. |
| Deterministic code rules | `backend/app/analysis/rules.py` | PARTIALLY IMPLEMENTED | Existing rules power scans and diagnostics. Coverage is finite and must be stated per finding. |
| AI explanations | `backend/app/analysis/ai.py` | BLOCKED BY CREDENTIALS | No xAI key in the project settings. Deterministic analysis still runs. |
| VS Code diagnostics | `extension/src/diagnostics.ts` | PARTIALLY IMPLEMENTED | Real `DiagnosticCollection`; TypeScript compilation passed. Not run in a VS Code host. |
| VS Code Quick Fix | `extension/src/codeActions.ts` | PARTIALLY IMPLEMENTED | Provider compiles. Not observed in an extension host. |
| VS Code workspace scan | `codle.scanWorkspace` | PARTIALLY IMPLEMENTED | Reads workspace files and calls the backend. Not observed in VS Code. |
| VS Code GitHub sign-in/repo picker | none | NOT IMPLEMENTED | Fake login was removed. No real extension auth flow. |
| Inline AI suggestions | none | NOT IMPLEMENTED | No model-generated inline suggestion provider. Quick Fixes are deterministic. |
| Suggestion accept/reject metrics | none | NOT IMPLEMENTED | No telemetry or acceptance tracking. |
| Billing/subscriptions | none | NOT IMPLEMENTED | No Stripe integration or entitlements. |
| Team features | none | NOT IMPLEMENTED | No teams, invitations or shared projects. |
| Background jobs | none | NOT IMPLEMENTED | Scans run in the API request. |
| Audit events | none | NOT IMPLEMENTED | No audit log table or viewer. |
| CI | `.github/workflows/ci.yml` | PARTIALLY IMPLEMENTED | Backend, extension and web jobs are defined. Workflow has not run on GitHub. |

## Backend endpoints that exist

- `GET /health`
- `POST /api/v1/analyze`
- `POST /api/v1/analyze/verify`
- `POST /api/v1/analyze/repair`
- `POST /api/v1/auth/google`
- `GET /api/v1/auth/me`
- `PATCH /api/v1/auth/me`
- `DELETE /api/v1/auth/me`
- `GET /api/v1/github/start`
- `GET /api/v1/github/callback`
- `GET /api/v1/github/status`
- `POST /api/v1/github/disconnect`
- `GET /api/v1/github/repos`
- `POST /api/v1/github/scan`
- `GET /api/v1/github/scans`
- `GET /api/v1/github/scans/{id}`
- `POST /api/v1/schema/scan`
- `GET /api/v1/schema/scans`
- `GET /api/v1/schema/scans/{id}`
- `POST /api/v1/schema/find`

## Checks executed in this pass

```text
backend compile: 0
schema test: ALL SCHEMA TESTS PASSED
schema persistence: schema_scans=1, schema_tables=2, schema_relationships=1
profile update, account deletion and invalidated session: PASS
GitHub test: ALL GITHUB BACKEND TESTS PASSED
real scan: 40 files, 79 findings, source github_archive, ref HEAD
owner isolation: PASS
expired session: PASS
extension compile: 0
web lint: 0
web build: 0
```

## Browser check

The `/login` and `/dashboard` routes were opened in Chromium. A temporary local
account loaded live profile, GitHub status, scan history and schema history. The
browser posted real DDL to `/schema/scan` (2 tables, 1 relationship), then used
`/schema/find` for `user` and saw `public.users` and `public.orders` with the
`orders.user_id → users.id` relationship. The temporary account was deleted.

Screenshots: [login](screenshots/codle-login.png), [dashboard](screenshots/codle-dashboard.png).

## Main gaps

1. No completed external GitHub consent callback; the browser login and dashboard exist.
2. No real user token test for repository listing or private repositories.
3. No live PostgreSQL/Supabase schema connection.
4. No job queue, cancellation or incremental scan.
5. No extension-host test or inline AI suggestions.
6. No billing, teams or audit events.
7. The configured Supabase project is not a Codle project.
