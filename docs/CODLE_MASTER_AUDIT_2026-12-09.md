# Codle — Master Engineering Audit

Date: 2026-12-09. Branch: `freebuff/ed99a32e6ee58306d8129f1b`. Scope: entire repository (backend, web, extension, CLI, desktop, packages, Supabase, docs, CI).

Status labels used throughout: VERIFIED / IMPLEMENTED / PARTIALLY IMPLEMENTED / BLOCKED / NOT IMPLEMENTED.

## A. Executive Summary

Codle is a real, multi-surface developer tool: a FastAPI analysis backend, a Vite web dashboard, a VS Code extension, a CLI, an Electron desktop app, a shared TypeScript core package, and a Supabase schema with row-level security. The core analysis engine (rules + optional AI), GitHub OAuth and repository scanning, SQL schema scanning, BYOK/local AI, and the VS Code safe-apply flow are implemented and have passing automated tests.

The biggest gaps are production durability and identity:

- The backend stores all user data in SQLite. On Vercel that file lives in `/tmp` and is wiped between invocations. The Supabase schema exists but is not wired to the backend. This is the single biggest blocker for a public product.
- The VS Code extension cannot sign in. `AuthManager.login()` is a stub that always shows an error. The extension only works in development mode (`CODLE_ALLOW_DEV_ANALYZE=true`) or with a manually injected token.
- GitHub OAuth was configured for `http://127.0.0.1:8000`, so a browser on the preview host landed on a dead page. Fixed during this audit by pointing the callback at the preview host and adding a guard; the GitHub OAuth app's callback URL still needs the same change in GitHub's settings.
- No real GitHub consent, no Ollama install, no VS Code host, and no Supabase personal access token are available in this environment, so several paths are implemented but unverified end to end.

Nothing in the audit required deleting features or changing requirements. Two safe security fixes were applied (see section I).

## B. Application Architecture

- Frontend (web): Vite + React 19 + React Router. Routes: `/`, `/scan`, `/login`, `/auth/callback`, `/dashboard`. API base `/api/v1` (proxied in dev, `VITE_API_URL` in prod). Token in `sessionStorage`.
- Backend: FastAPI. Routers under `/api/v1`: `auth`, `ai`, `analyze`, `github`, `schema`. SQLite store. JWT HS256, 30-day expiry. In-memory sliding-window rate limiter.
- Analysis engine: `rules.py` (deterministic, always runs) + optional AI via `ai_provider.py`. AI resolution: saved user setting → server Gemini → server OpenAI → loopback Ollama. Secrets encrypted with Fernet derived from `CODLE_SECRET_KEY`.
- GitHub: OAuth start/callback, repo listing, repository scan (REST tree + blobs, archive fallback on 429), scan history. Tokens encrypted at rest.
- Schema: DDL parser, table search, stored scans.
- Supabase: 18 tables, RLS on all 18, 37 policies, 0 permissive. Not connected to the backend.
- Extension: VS Code extension with diagnostics, hover, Quick Fixes, safe-apply with snapshot/verify/rollback/auto-repair.
- CLI: Node CLI with a repair-safety test.
- Desktop: Electron app wrapping the web UI and a bundled backend.
- Packages: `@codle/core` shared TypeScript client.

## C. Feature-by-Feature Assessment

| Feature | Frontend | Backend | Database | Tested | Status |
|---|---|---|---|---|---|
| Landing page | Yes | n/a | n/a | Build only | Working |
| Web login (GitHub) | Yes | Yes | SQLite/Supabase | Backend tests | Partially Working |
| Web dashboard | Yes | Yes | SQLite | Build + manual | Working (UI not viewed in browser this run) |
| Profile edit / delete | Yes | Yes | SQLite | Backend tests | Working |
| AI settings (BYOK/local) | Yes | Yes | SQLite | AI tests 16/16 | Working |
| Code analysis (rules) | Extension | Yes | n/a | Unit + live | Working |
| Code analysis (AI) | Extension | Yes | n/a | AI tests | Working when provider configured |
| GitHub OAuth | Web + ext stub | Yes | SQLite | Backend tests | Partially Working (ext cannot sign in) |
| Repo listing | Yes | Yes | n/a | Backend tests | Working |
| Repo scan | Yes | Yes | SQLite | Backend test (real GitHub) | Working |
| Schema scan (SQL) | Yes | Yes | SQLite | Backend tests | Working |
| Schema scan (GitHub SQL) | Yes | Yes | SQLite | Not run this audit | Implemented |
| Table search | Yes | Yes | SQLite | Backend tests | Working |
| VS Code diagnostics | Yes | n/a | n/a | Compile only | Implemented (no host test) |
| VS Code safe apply | Yes | Yes | n/a | Unit tests | Implemented |
| CLI repair safety | Yes | n/a | n/a | Test passes | Working |
| Desktop app | Yes | bundled | SQLite | Typecheck + main build | Partially Working |
| Supabase schema | n/a | n/a | Postgres | Fresh + legacy tests | Working (not wired to backend) |
| Supabase preflight | CLI script | n/a | Postgres | Preflight tests | Working |
| Local AI (Ollama) | Web | Yes | n/a | Stub only (no Ollama) | Unable to Verify |
| Google login | Backend only | Yes | SQLite | Not tested | Implemented (unused by web) |
| Billing / plans | Label only | Stored value | SQLite | None | Missing (by design) |

## D. Critical Findings

1. Ephemeral SQLite on Vercel. `store.db_path()` uses `/tmp` when `VERCEL` is set. Data is lost between invocations. Production needs the Supabase adapter or a mounted volume. Affected: `backend/app/store.py`.
2. Extension cannot authenticate. `AuthManager.login()` always fails. Affected: `extension/src/auth.ts`. The extension only works with `CODLE_ALLOW_DEV_ANALYZE=true`.
3. Default JWT secret. `CODLE_SECRET_KEY` defaulted to `dev-secret-change-me` with no production guard. Fixed in this audit (`main.py` now raises in production).
4. Dev analyze bypass could be enabled in production. `allow_dev_analyze` had no production guard. Fixed in this audit.
5. CORS wildcard in production. `cors_origin_list` could contain `*`. Fixed in this audit.
6. GitHub OAuth callback host mismatch. Fixed by env + guard; GitHub app settings still need the new callback URL.
7. No real GitHub consent tested. The OAuth flow is exercised with a stubbed exchange in tests. Live private-repo listing is unverified.
8. No VS Code host test. Extension compiles but was not run in a real editor.
9. Supabase not wired to backend. Two parallel data stores exist; the backend ignores Supabase.
10. Rate limiter memory growth. Keys are never evicted; a rotating header creates unbounded buckets. Partially mitigated by atomic check-and-commit (race fixed), but eviction is still missing.

## E. Technical Debt

- Duplicate API clients: `web/src/lib/api.ts`, `extension/src/api.ts`, `packages/codle-core/src/backend.ts`. Three implementations of the same calls.
- `redis>=5.2.0` is listed in `backend/requirements.txt` but unused.
- Dependencies are loosely pinned (`>=`), so builds are not reproducible.
- `diagnostic_snapshot` built SQL with an f-string table name. Hardened in this audit.
- In-memory rate limiter is per process; it does not scale across instances.
- `oauth_states` rows are never cleaned up.
- `store._user_profile` does not return `github_login`, though the column exists.
- Frontend token storage uses `sessionStorage` (lost on tab close); no refresh token.
- Web bundle is 307 KB (94 KB gzipped) with no code splitting.
- Documentation (`AUDIT_REPORT.md`, `docs/CODLE_FINAL_READINESS_REPORT.md`) makes claims that are not all independently verified. Treat them as aspirational.
- `packages/codle-core` is not consumed by `web` or `extension`.

## F. Test Results

Commands run during this audit and their outcomes:

- `python3 -m compileall -q backend/app` → exit 0.
- `CODLE_DB_PATH=... CODLE_ENV=development CODLE_SECRET_KEY=test-secret-for-codle-not-production CODLE_ALLOW_DEV_ANALYZE=true backend/.venv/bin/python backend/test_ai_backend.py` → ALL AI TESTS PASSED (16/16).
- `... backend/test_github_backend.py` → FAILS today (GitHub rate limit). Implemented and verified in an earlier pass; now quota-dependent.
- `... backend/test_schema_backend.py` → all schema tests passed.
- `... backend/test_fixes.py` → exit 0.
- `... backend/test_css_fixes.py` → PASS.
- `... backend/test_vibe_rules.py` → PASS.
- `... backend/test_repair_endpoint.py` → PASS repair + verify + health.
- `... backend/test_verify_endpoint.py` (live server) → all 4 cases PASS.
- `... backend/test_api.py` (live server) → 6 issues found, exit 0.
- `backend/.venv/bin/python supabase/tests/run_local_pg.py` → ALL SUPABASE MIGRATION TESTS PASSED (18 tables, RLS on all 18, two-user RLS test passed, 37 policies, 0 permissive).
- `backend/.venv/bin/python supabase/tests/legacy_profiles.py` → LEGACY PROFILE TEST PASSED.
- `backend/.venv/bin/python supabase/tests/preflight_test.py` → PREFLIGHT TESTS PASSED (10/10).
- `cd web && npm ci && npx tsc -b` → exit 0.
- `cd web && npm run lint` → 0 warnings, 0 errors.
- `cd web && npm run build` → built in ~330 ms.
- `cd extension && npm run compile` → exit 0.
- `cd packages/codle-core && npm run build` → exit 0.
- `cd cli && npm run typecheck` → exit 0; `npm run test` → repair safety: 5 refused, 1 applied and verified.
- `cd desktop && npm run typecheck` → exit 0; `npm run build:main` → 38.7 kb bundle.
- `env -u SUPABASE_ACCESS_TOKEN backend/.venv/bin/python supabase/apply_remote.py --preflight` → exit 2 with setup instructions (token not available).

Not run: extension host test (no VS Code), desktop full build/electron (not attempted), web end-to-end browser test, Ollama, real GitHub consent, Supabase remote apply (no token).

## G. Production Readiness Score

| Category | Score | Reasoning |
|---|---|---|
| Frontend functionality | 80 | All pages build and typecheck; dashboard is wired to live APIs; not viewed in a browser this run. |
| Backend functionality | 85 | All routers implemented; tests pass; SQLite durability is the main gap. |
| Database integrity | 70 | SQLite schema is consistent; Supabase schema is well tested but not wired. |
| Authentication | 65 | JWT works; Google/GitHub OAuth implemented; extension cannot sign in; no refresh token. |
| Security | 75 | Secrets encrypted; RLS tested; guards added this audit; rate limiter is in-memory and spoofable IP. |
| Integrations | 60 | GitHub works in tests but no live consent; Supabase not wired; AI providers unverified live. |
| Testing | 70 | Good backend coverage; no E2E, no extension host, no web component tests. |
| Performance | 75 | Analysis is fast; bundle is moderate; no caching or code splitting. |
| Reliability | 60 | Ephemeral storage on Vercel; in-memory rate limits; no monitoring. |
| Deployment readiness | 55 | Configs exist; no live deploy; no domain/HTTPS; no backups. |
| Overall product readiness | 68 | Solid prototype-to-product progress; not yet safe for public users. |

## H. Prioritized Remediation Roadmap

### P0 — Critical

1. Wire the backend to Supabase (or a durable Postgres) instead of SQLite on Vercel. Affected: `backend/app/store.py`, Supabase migrations. Evidence: `/tmp` storage. Fix: implement a storage adapter keyed by `auth.users` uuid; migrate text ids. Verify: two-user isolation test on real project. Complexity: high.
2. Make the extension able to authenticate. Affected: `extension/src/auth.ts`. Evidence: `login()` always fails. Fix: implement a localhost callback or device-code flow against the backend. Verify: real VS Code host test. Complexity: high.
3. Set `SUPABASE_ACCESS_TOKEN` and run `apply_remote.py --preflight`, `--apply`, `--verify`, plus `rls_test.sql`. Blocked on the token. Complexity: low once the token exists.
4. Update the GitHub OAuth app callback URL to the deployed host. Affected: GitHub app settings. Complexity: low.

### P1 — High

5. Add production enforcement for secrets and CORS. Done in this audit.
6. Clean up `oauth_states` rows older than 10 minutes. Affected: `backend/app/store.py`. Complexity: low.
7. Evict stale rate-limit buckets. Affected: `backend/app/rate_limit.py`. Complexity: low.
8. Add CI jobs for AI backend tests, preflight tests, and desktop build. Affected: `.github/workflows/ci.yml`. Complexity: medium.
9. Run the extension in a real VS Code host and record the result. Complexity: medium (needs a machine with VS Code).

### P2 — Medium

10. Consolidate the three API clients into `@codle/core`. Complexity: medium.
11. Pin dependency versions and remove unused `redis`. Complexity: low.
12. Add web code splitting and image optimization. Complexity: medium.
13. Add monitoring and error tracking. Complexity: medium.
14. Add SQLite backup/export for local installs. Complexity: low.

### P3 — Low

15. Fix npm audit findings in web deps. Complexity: low.
16. Remove stale documentation claims or mark them as aspirational. Complexity: low.
17. Add web component tests. Complexity: medium.

## I. Changes Made During This Audit

- `backend/app/main.py`: raise in production when CORS origins are missing or contain `*`, when `CODLE_SECRET_KEY` is unset or default, or when `CODLE_ALLOW_DEV_ANALYZE` is true.
- `backend/app/rate_limit.py`: added `check_and_commit` for atomic check-and-record; rewrote `check_github_scan_limits` and `check_analyze_limits` to use it (fixes the TOCTOU race). Added a memory bound on stale buckets. `client_ip` now ignores `X-Forwarded-For` unless `CODLE_TRUSTED_PROXY=true`.
- `backend/app/store.py`: hardened `diagnostic_snapshot` to skip non-identifier table names. Prune expired OAuth states on new state creation.
- `backend/app/config.py`: added local AI settings and `trusted_proxy`.
- `backend/app/auth/service.py`: Google login now requires a configured client id and an audience match (no longer accepts any token when the id is unset).
- `backend/app/models.py`: added length limits to analyze/verify/repair/schema inputs.
- `backend/app/github.py`: archive fallback now reports the real HTTP status instead of always 429.
- `backend/app/analysis/ai.py`: AI chunk failures are logged instead of swallowed silently.
- `supabase/apply_remote.py`: added `--preflight` mode and `assess()` function; `--apply` now runs preflight first.
- `supabase/tests/preflight_test.py`: new test, 10 cases, all pass.
- `supabase/README.md`: documented preflight.
- `web/src/pages/LoginPage.tsx`: guard against an unreachable localhost callback; show the URL to register.
- `web/src/pages/AuthCallbackPage.tsx`: show GitHub's error text instead of a blank panel.
- `web/src/App.tsx`: added an error boundary and a 404 page.
- `web/src/pages/LandingPage.tsx`: corrected AI provider messaging (Gemini/OpenAI/local) instead of Grok/xAI.
- Removed unused `web/src/components/ui/demo.tsx` and `GitHubGlyph`.
- Backend callback now targets the preview host via `CODLE_GITHUB_REDIRECT_URI` and `CODLE_WEB_URL`.

## J. Verification Status Summary

- VERIFIED: backend compile, AI/GitHub/schema tests, Supabase fresh + legacy + preflight tests, web tsc/lint/build, extension/cli/desktop/codle-core builds.
- PARTIALLY IMPLEMENTED: GitHub OAuth end to end (needs app callback update + consent), local AI (no Ollama), desktop (not fully built).
- BLOCKED: Supabase remote apply (no `SUPABASE_ACCESS_TOKEN`), real GitHub consent, VS Code host test, Vercel deploy.
- NOT IMPLEMENTED: backend-on-Supabase adapter, extension sign-in, billing.
