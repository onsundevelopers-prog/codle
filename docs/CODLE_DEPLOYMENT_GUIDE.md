# Codle Deployment Guide

## Current verified deployment

Local development only:

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
CODLE_DB_PATH="$PWD/data/codle.db" \
CODLE_ENV=development \
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Health check: `curl http://127.0.0.1:8000/health`.

Web:

```bash
cd web
npm ci
npm run dev
```

The Vite dev server proxies `/api` to `http://127.0.0.1:8000`. The production
build needs either the same reverse-proxy path or `VITE_API_URL` set to the
public API origin. SPA routes must fall back to `index.html`.

Extension:

```bash
cd extension
npm ci
npm run compile
```

## Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `CODLE_ENV` | Yes | `development` or `production` |
| `CODLE_SECRET_KEY` | Yes | JWT signing and GitHub-token encryption |
| `CODLE_DB_PATH` | Yes | SQLite path for the local backend |
| `CODLE_GITHUB_CLIENT_ID` | For GitHub | GitHub OAuth client ID |
| `CODLE_GITHUB_CLIENT_SECRET` | For GitHub | GitHub OAuth client secret |
| `CODLE_GITHUB_REDIRECT_URI` | For GitHub | Must match the GitHub app callback |
| `CODLE_WEB_URL` | Browser login | Web origin used after GitHub callback |
| `CODLE_CORS_ORIGINS` | Production | Comma-separated web origin allowlist |
| `CODLE_ALLOW_DEV_ANALYZE` | No | Local-only analyze bypass; never production |
| `CODLE_OPENAI_API_KEY` | No | Optional AI explanation |
| `CODLE_SUPABASE_URL` / service key | Hosted DB | Not configured correctly yet |

Never commit a real value. Use the hosting provider's secret store.

## Docker

`backend/Dockerfile` exists. The current image uses SQLite. A production image
must mount persistent storage or use PostgreSQL instead; a container-local SQLite
file is not durable across deploys.

## Railway / container hosting

1. Build the backend image.
2. Set `CODLE_ENV=production`, a strong `CODLE_SECRET_KEY`, and
   `CODLE_CORS_ORIGINS`.
3. Attach persistent storage for SQLite only for a single-instance preview.
4. For real multi-user hosting, replace SQLite with managed Postgres/Supabase.
5. Configure the GitHub callback URL to the public HTTPS API host.
6. Add a health check on `/health`.
7. Add log retention and an error monitor.

The repository does not contain a verified public deployment. Do not claim one.

## Supabase

The configured Supabase project is not a Codle project. Before applying the
target schema in `CODLE_DATABASE_SCHEMA.md`:

1. Obtain the correct project URL and publishable key.
2. Put the service-role key only on the server, never in `web/`.
3. Apply migrations in order.
4. Enable RLS on every customer table.
5. Run two-user RLS tests.
6. Verify storage buckets and retention.
7. Configure auth redirect URLs.

Do not modify the stock/classroom project.

## Production checklist

- [ ] Strong secret key; no default.
- [ ] HTTPS only.
- [ ] CORS allowlist, not `*`.
- [ ] Real sign-in callback tested.
- [ ] GitHub App selected-repository scope.
- [ ] Managed PostgreSQL and RLS tests.
- [ ] Queue and worker for scans.
- [ ] Cancellation and retry.
- [ ] Backups and restore drill.
- [ ] Error reporting without source.
- [ ] Audit events and retention.
- [ ] Rate limits with shared state.
- [ ] Billing webhooks verified.
- [ ] Load test and cost test.
- [ ] Two-user isolation test.
- [ ] Incident runbook.

## Rollback

- Keep the previous image tag.
- Run database migrations that are backward compatible.
- Do not delete user data on rollback.
- Rotate `CODLE_SECRET_KEY` only with a token migration plan; rotating it makes
  stored GitHub tokens unreadable.

## Current verification state

The local backend, web build and extension compile were verified. No public
deployment, hosted database, OAuth callback or extension-host run was verified.
