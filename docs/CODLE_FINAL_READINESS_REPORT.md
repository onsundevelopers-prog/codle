# Codle Final Readiness Report

> Historical report from 2026-12-09. For the current state, see
> [Project status, 2026-12-15](PROJECT_STATUS_2026-12-15.md).

**Date:** 2026-12-09
**Branch:** `freebuff/ed99a32e6ee58306d8129f1b`
**Verdict:** **NOT READY FOR PUBLIC CUSTOMERS.**

This report records the real state after the latest implementation pass. It does
not treat a compile as proof that a user flow works.

## Second pass: database scripts, local AI and own keys

Added since the first pass:

- Supabase-Auth migrations `001`–`008`, seed, two-user RLS test and a local
  PostgreSQL harness (retired; see `docs/legacy/supabase-auth-schema/README.md`).
  Applied to a throwaway PostgreSQL: 18 tables, RLS on all 18, 37 policies.
  **Superseded:** the product now uses `backend/app/schema_postgres.py`, one
  identity source (GitHub OAuth) and RLS deny-all. See
  `docs/VERCEL_DEPLOYMENT.md`.
- Local AI: an OpenAI-compatible loopback provider (Ollama by default), provider
  detection, model discovery and graceful fallback to rule findings.
- Bring your own key: encrypted per-user provider settings, test endpoint and a
  dashboard card. Settings are isolated per user.
- Fixed: the old trading-simulator tables are not used. The new SQL uses a
  separate `public` schema owned by `auth.users`; nothing old is dropped.

Verified in this pass:

```text
backend compile=0
local AI test: 16/16 checks pass (real loopback OpenAI-compatible server)
analyze with local model: AI finding returned with no API key
BYOK save/read/remove: PASS; settings isolated between two users
remote local-AI URL rejected: PASS
github backend test=0
schema backend test=0
web typecheck=0, lint=0, build=0
Supabase harness: 8 migrations, 18 tables, RLS on all, two-user test PASSED
```

Still blocked: no Codle Supabase project, no real OAuth consent, no VS Code
host, no Ollama install, no paid AI key, no Vercel deployment, no billing.

## 20 acceptance criteria

| # | Criterion | Status | Evidence or blocker |
| --- | --- | --- | --- |
| 1 | Real user can register | PARTIAL | Google token endpoint and GitHub callback create users. A `/login` page exists. No external consent callback was completed. |
| 2 | Real user can authenticate | PARTIAL | JWT issue/validation and expiry tested. Browser session callback and extension sign-in are not verified. |
| 3 | Connect authorized GitHub account | PARTIAL | Start URL/state, callback and browser redirect exist; real consent not completed. |
| 4 | Select a repository | PARTIAL | Dashboard repository picker and scan button use the live `/github/repos` endpoint. No real token test. |
| 5 | Genuinely inspect repository contents | VERIFIED | Public `OWASP/NodeGoat`: 40 files read, 79 findings, archive source and `HEAD` ref. |
| 6 | Evidence-backed findings | VERIFIED | Findings include rule, file, line, evidence and explanation in backend test. |
| 7 | Connect authorized database | PARTIAL | SQL text and GitHub `.sql` scanning work. No live database connection. |
| 8 | Inspect actual database schemas | PARTIAL | Real DDL is parsed into tables/columns/keys/relationships. Not a live catalog. |
| 9 | Table finding returns real schema references | VERIFIED | Test and browser return `users` and `orders` with FK context; unknown `subscriptions` returns no match. |
| 10 | VS Code opens relevant project | NOT IMPLEMENTED | No repository-open command; extension host not run. |
| 11 | Extension authenticates with Codle | NOT IMPLEMENTED | Login command reports not configured; no GitHub flow in editor. |
| 12 | Real code analysis in editor | PARTIAL | Real diagnostics code compiles and calls the backend. Not observed in an extension host. |
| 13 | Inline suggestions accepted/rejected | NOT IMPLEMENTED | Quick Fixes exist; inline AI suggestions and acceptance tracking do not. |
| 14 | Findings persist correctly | VERIFIED | SQLite scan/findings and schema rows persist across processes and are owner-scoped. |
| 15 | No cross-user private access | VERIFIED LOCALLY | Second user receives 404 for scan/schema IDs. Hosted RLS is not tested. |
| 16 | Useful failure messages | PARTIAL | Auth, missing connection, invalid state, GitHub rate-limit and parser errors are covered. Queue/network recovery is incomplete. |
| 17 | Handles interrupted scans | NOT IMPLEMENTED | No queue, retry, cancellation or resume. |
| 18 | Automated regression tests | PARTIAL | Two backend test scripts pass locally; CI workflow is defined but not run; no browser/extension-host tests. |
| 19 | Production config documented | VERIFIED | Deployment, credentials, API, database, security and testing docs added. |
| 20 | Deployment independently verified | NOT VERIFIED | Only local Uvicorn and local builds were checked. No public deployment. |

## Verified checks in this pass

```text
backend compile=0
schema test: ALL SCHEMA TESTS PASSED
schema scan: 2 tables, 1 relationship
table finding: real matches; no fabricated unknown table
profile update/account deletion: PASS
GitHub test: ALL GITHUB BACKEND TESTS PASSED
real repository scan: 40 files, 79 findings
GitHub disconnect: PASS
callback redirect/JSON contract: PASS (GitHub exchange stubbed)
browser: login, dashboard, SQL scan and table search PASS
owner isolation: PASS
extension compile=0
web lint=0
web build=0
```

## Browser check

A real Chromium tab opened the web `/login` page and the `/dashboard` page through
the Vite proxy. A temporary local account loaded the live `/auth/me`, GitHub status,
scan history and schema history. The browser posted real DDL to `/schema/scan`:
2 tables and 1 relationship. It then searched `user` through `/schema/find` and
saw `public.users` and `public.orders` with the `orders.user_id → users.id`
relationship. The temporary account was deleted after the check.

Screenshots: [login](screenshots/codle-login.png), [dashboard](screenshots/codle-dashboard.png).

This proves the web shell and SQL scan/search views work against the live local API.
It does not prove GitHub consent, repository listing with a real token or a hosted
database.

## What this means

Codle has a working local analysis core:

- real public repository ingestion;
- deterministic findings with file and line evidence;
- SQL schema discovery and table search;
- persistent, owner-scoped records;
- real editor diagnostics code.

It is not a commercial platform yet:

- no browser account/dashboard;
- no completed GitHub consent; the dashboard repository picker exists but was not tested with a real token;
- no live database connection;
- no queue or cancellation;
- no extension-host runtime proof;
- no inline AI suggestions;
- no billing or teams;
- no correct Supabase project and no tested RLS;
- no public deployment.

## Next actions, in dependency order

1. Complete GitHub OAuth consent with a real callback and test repository listing.
2. Add a web sign-in callback and dashboard with real account/project/scan data.
3. Connect the extension to the real session and add repository selection.
4. Add a read-only Postgres/Supabase schema connector and test against a disposable project.
5. Add a queue, cancellation and interrupted-scan recovery.
6. Run the extension in a real VS Code host.
7. Add browser E2E, extension-host and hosted RLS tests.
8. Apply the reviewed Supabase schema and run two-user RLS tests.
9. Add billing only after usage and value are measured.
10. Verify the deployment independently and record the result.

Do not label Codle production-ready until criteria 1–4, 7–8, 10–13, 17–18 and
20 are verified.
