# Codle Testing Strategy

## Principle

A feature is tested only when a real request or real code path was exercised.
Compilation alone does not prove a scan, an OAuth callback or an editor feature
works.

## Current automated checks

### Backend

```bash
cd backend
CODLE_DB_PATH=/tmp/codle-schema.db \
CODLE_ENV=development \
CODLE_SECRET_KEY=test-secret-for-codle-not-production \
.venv/bin/python test_schema_backend.py

CODLE_DB_PATH=/tmp/codle-github.db \
CODLE_ENV=development \
CODLE_SECRET_KEY=test-secret-for-codle-not-production \
.venv/bin/python test_github_backend.py
```

Covered:

- health;
- unauthenticated request rejection;
- expired-session rejection;
- profile update and account deletion;
- GitHub missing-connection 409;
- OAuth start URL and state;
- invalid OAuth state;
- browser callback redirect and JSON callback contract with a stubbed GitHub exchange;
- encrypted GitHub token at rest;
- GitHub disconnect;
- real public repository scan;
- scan history and owner isolation;
- SQL DDL scan with tables, primary keys, foreign keys and relationship;
- table finding, including a no-match case;
- schema scan history and owner isolation;
- SQLite persistence.

### Extension

```bash
cd extension
npm run compile
```

This proves TypeScript and API use. It does not prove Problems-panel rendering,
Quick Fix behavior or extension activation.

### Web

```bash
cd web
npm run lint
npm run build
```

A Chromium check opened `/login` and `/dashboard`, loaded live local API data,
posted real DDL to `/schema/scan`, and searched tables through `/schema/find`.
The temporary account was deleted. See [dashboard](screenshots/codle-dashboard.png).
This does not prove real GitHub consent or a hosted deployment.

### CI

`.github/workflows/ci.yml` defines backend, extension and web jobs. It has not
run on GitHub yet. The GitHub scan test requires outbound network access and can
use the archive fallback.

## Missing test layers

- No pytest test suite with fixtures; tests are executable scripts.
- No browser E2E suite.
- No VS Code extension-host test.
- No Supabase RLS tests.
- No Postgres integration tests.
- No queue, cancellation or interrupted-scan tests.
- No suggestion accept/reject tests.
- No load or performance tests.
- No security regression suite beyond auth and owner checks.

## Required test matrix

| Area | Unit | Integration | E2E |
| --- | --- | --- | --- |
| Rules | Yes | File/directory | Real repo |
| Repo scan | Fixture | GitHub/archive | Browser/extension |
| SQL parser | DDL fixtures | API + SQLite | Dashboard |
| Auth | JWT | OAuth callback mock | Real GitHub consent |
| Authorization | Store query | Two users | Hosted RLS |
| Extension | Provider | Backend | Extension host |
| Billing | Entitlements | Webhook | Checkout sandbox |

## Edge cases to add

- Empty repository.
- Repository with only unsupported files.
- File over the size cap.
- GitHub 401, 403, 404, 429 and interrupted download.
- Duplicate scan request.
- Concurrent scans by one user.
- Malformed or truncated SQL.
- Quoted identifiers and multiple schemas.
- Empty SQL file and huge SQL file.
- Analysis backend timeout.
- Deleted account with an active token.
- Extension with no backend and with an invalid backend URL.

## Release gate

1. Compile backend and extension.
2. Run both backend tests.
3. Run web lint and build.
4. Run extension-host smoke test.
5. Run browser E2E smoke test.
6. Run hosted two-user RLS test.
7. Record the exact commit and environment.
8. Mark external credentials as present, missing or blocked.
