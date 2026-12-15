# Deploy Codle to Vercel

This guide takes the repository from a local checkout to a hosted Codle on
Vercel with a managed PostgreSQL database. It assumes you did not write the
code. Follow the steps in order.

Status of this guide: it describes the configuration in the repository. A
hosted deployment is live at `https://codle-snowy.vercel.app`. The examples
below use `codle.vercel.app`; substitute your own domain. See
[Verified and not verified](#verified-and-not-verified) at the end.

---

## 1. What gets deployed

One Vercel project holds two services, declared in `vercel.json`:

| Service | Folder | Framework | Public paths |
| --- | --- | --- | --- |
| `backend` | `backend/` | `fastapi` | `/health`, `/api/*` |
| `web` | `web/` | `vite` | all other paths |

Requests flow like this:

1. `/api/*` and `/health` go to the FastAPI service.
2. Every other path goes to the Vite build. A service rewrite sends unknown
   paths to `index.html`, so `/login`, `/dashboard` and `/auth/callback` work
   on a page reload.
3. The browser calls the API on the same origin at `/api/v1`. There is no
   second host and no `localhost` value in the production bundle.

### No service bindings

Codle declares no `services[].bindings`, because no service calls another
service.

- The browser calls `/api/v1` on the public domain. Vercel routes that path to
  `backend` with the top-level rewrite. A browser cannot use an internal
  service URL, and a binding is injected only into a function at runtime.
- The `web` service is a static Vite build. It has no server code that could
  read a binding, and a binding is not available at build time.
- The API never calls the `web` service. After sign-in it sends the browser to
  `CODLE_WEB_URL`, which is the public domain.
- The CLI, extension and desktop app run on the user's machine and use the
  public API URL, so they cannot use an internal service URL either.

Add a binding only when server code later needs to call another service, and
declare it on the calling service:

```json
"bindings": [
  { "type": "service", "service": "backend", "format": "url", "env": "CODLE_BACKEND_URL" }
]
```

Vercel Services is in Beta on all plans. The Python runtime is generally
available. If Services is not available on your account, use two Vercel
projects instead: one for `backend/` (FastAPI) and one for `web/` (Vite), and
set `VITE_API_URL` on the web project to the API origin plus `/api/v1`.

Repository layout:

```
backend/            FastAPI app, entrypoint backend/app/main.py
backend/app/schema_postgres.py  Canonical PostgreSQL schema (applied by the API)
web/                Vite React app
vercel.json         services and rewrites
.env.example        every variable, with scope and description
```

---

## 2. Prerequisites

- A GitHub account that can create an OAuth app.
- A Vercel account and a project you can create.
- A PostgreSQL database. Supabase is the managed choice used below.
  Any PostgreSQL 14+ server works.
- `psql` locally, or the Supabase SQL editor.
- This repository pushed to a GitHub repository that Vercel can read.

Local tools for the checks: `curl`, Node.js 20+, Python 3.12.

---

## 3. Environment variables

Set these in **Vercel → Project → Settings → Environment Variables**. Add each
one to both **Production** and **Preview** unless the table says otherwise.

### Public (build-time, in the browser bundle)

| Name | Required | Value |
| --- | --- | --- |
| `VITE_API_URL` | No | Leave unset. The app calls the same origin. Set it only when the web and API use different hosts, for example `https://api.example.com/api/v1`. Do not set it to an empty string. |

Anything named `VITE_*` is public. Never put a secret there.

### Server only (required in production)

| Name | Required | Value |
| --- | --- | --- |
| `CODLE_ENV` | Yes | `production`. Turns on startup guards. |
| `CODLE_SECRET_KEY` | Yes | `openssl rand -hex 32`. Signs sessions and encrypts stored GitHub tokens and AI keys. |
| `CODLE_DATABASE_URL` | Yes | PostgreSQL URL. Supabase transaction pooler, port `6543`, `sslmode=require`. The app refuses to start in production without it. |
| `CODLE_CORS_ORIGINS` | Yes | Exact browser origin, comma-separated, no wildcard, no trailing slash: `https://codle.vercel.app`. |
| `CODLE_WEB_URL` | Yes | `https://codle.vercel.app`. Target of the redirect flow after GitHub. |
| `CODLE_GITHUB_CLIENT_ID` | Yes | GitHub OAuth app client ID. |
| `CODLE_GITHUB_CLIENT_SECRET` | Yes | GitHub OAuth app client secret. Server only. |
| `CODLE_GITHUB_REDIRECT_URI` | Yes | `https://codle.vercel.app/api/v1/github/callback`. Must match the OAuth app exactly. |
| `CODLE_TRUSTED_PROXY` | Yes on Vercel | `true`. Lets the API read the client IP from `X-Forwarded-For` for rate limits. |
| `CODLE_ALLOW_DEV_ANALYZE` | Yes | `false`. Production startup fails if it is `true`. |

### Server only (optional)

| Name | Default | Purpose |
| --- | --- | --- |
| `CODLE_GITHUB_SCOPES` | `read:user user:email repo` | OAuth scopes. `repo` is broad; a GitHub App with selected repositories is better for a wide rollout. |
| `CODLE_GEMINI_API_KEY` | empty | Shared Gemini key. Users can also bring their own key. |
| `CODLE_GEMINI_MODEL` | `gemini-flash-lite-latest` | Gemini model id. |
| `CODLE_OPENAI_API_KEY` | empty | Shared OpenAI key. |
| `CODLE_OPENAI_MODEL` | `gpt-4o-mini` | OpenAI model id. |
| `CODLE_RATE_LIMIT_REQUESTS_PER_HOUR` | `600` | Analyze requests per IP and per user, one-hour window. |
| `CODLE_RATE_LIMIT_AI_PER_HOUR` | `40` | AI-backed requests per IP and per user. When the budget is used, rule analysis still runs. |
| `CODLE_LOCAL_AI_ENABLED` | `true` locally | Set `false` on Vercel. A function cannot reach a model on the user's computer. |
| `CODLE_LOCAL_AI_BASE_URL` | `http://127.0.0.1:11434/v1` | Local Ollama endpoint. Local and desktop use only. |
| `CODLE_ALLOW_REMOTE_LOCAL_AI` | `false` | Keep `false`. The server fetches that URL, so a remote value is a request-forgery path. |
| `CODLE_ALLOW_DEV_ANALYZE` | `false` | Local-only escape hatch. Never `true` in production. |
| `CODLE_DB_PATH` | `data/codle.db` | SQLite file for local development. Ignored when `CODLE_DATABASE_URL` is set. Do not set it on Vercel. |
| `CODLE_GOOGLE_CLIENT_ID` / `_SECRET` | empty | Optional Google sign-in. The web app does not use it today. |

There is no Supabase key in this list. The browser never talks to Supabase, so
do not add `SUPABASE_SERVICE_ROLE_KEY` or an anon key to Vercel or to a `VITE_`
variable. The database password inside `CODLE_DATABASE_URL` is the only
database secret.

Production startup fails on purpose when `CODLE_SECRET_KEY` is missing or the
dev default, when `CODLE_CORS_ORIGINS` is empty or contains `*`, and when
`CODLE_ALLOW_DEV_ANALYZE` is true. Fix the variable; do not disable the guard.

---

## 4. Create the database

1. Create a Supabase project. Use a new project that holds no other app.
2. Open **Project Settings → Database → Connection string → Transaction
   pooler**. Copy the URI. It looks like:

   ```
   postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require
   ```

3. Use that value as `CODLE_DATABASE_URL`. Port `6543` is required on a
   serverless host, because it pools connections. The backend disables
   prepared statements to match the transaction pooler.
4. Apply the schema. Use the **SQL editor** for the simplest path, or `psql`
   with the **direct** or **session** connection (port `5432`, not `6543`) for
   migrations:

   ```bash
   backend/.venv/bin/python -m app.schema_postgres \
     | psql "$CODLE_DATABASE_URL_DIRECT" -v ON_ERROR_STOP=1
   ```

   Run it from `backend/` so the `app` package is importable. Every statement is
   idempotent, so a second run is safe. The API also applies the same schema on
   its first database use for each schema version, so this step is a
   convenience, not a requirement. Bump `SCHEMA_VERSION` in
   `backend/app/schema_postgres.py` when you change the DDL.

5. Verify that Row Level Security is on and that no policy exists. The backend
   connects as the table owner and bypasses RLS. The public API keys must not
   see these rows.

   ```sql
   -- Expect 0 rows: every table has RLS enabled.
   select c.relname
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relkind = 'r'
     and not c.relrowsecurity;

   -- Expect 0: Codle does not grant table access to client roles.
   select count(*) from pg_policies where schemaname = 'public';
   ```

   If the first query returns rows, run `alter table public.<name> enable row
   level security;` for each one. If the second returns a number above zero,
   read every policy before you deploy.

6. Keep a copy of the connection string in the Vercel secret store only. Do not
   write it in the repository, a doc or a chat.

Supabase free projects pause after inactivity. The first request after a pause
can fail; open the dashboard and resume the project.

---

## 5. Create the GitHub OAuth app

1. Open <https://github.com/settings/developers> → **New OAuth App**.
2. Set **Homepage URL** to `https://codle.vercel.app`.
3. Set **Authorization callback URL** to
   `https://codle.vercel.app/api/v1/github/callback`.
4. Create the app, then open its settings and enable **Device flow**. The
   primary sign-in path in the web app uses the device flow. It opens
   `github.com/login/device`, shows a code and polls the backend. GitHub never
   redirects to the app, so a private preview host cannot answer with a 403.
5. Copy the client ID and client secret into `CODLE_GITHUB_CLIENT_ID` and
   `CODLE_GITHUB_CLIENT_SECRET`.
6. If you add a custom domain, add its callback to the OAuth app or create a
   second OAuth app. GitHub allows one callback URL per OAuth app. The redirect
   fallback needs an exact match; the device flow does not.

The redirect fallback also needs the browser origin in `CODLE_CORS_ORIGINS` and
`CODLE_WEB_URL`. Preview hosts change on each deploy, so do not add every
preview URL. Use the device flow there.

---

## 6. Deploy

1. Push the repository to GitHub.
2. In Vercel, **Add New → Project** and import the repository.
3. Keep **Root Directory** at the repository root. `vercel.json` declares the
   two services and their roots. Do not set a framework preset or a build
   command in the dashboard; the service settings take precedence.
4. Add the environment variables from step 3 to **Production** and **Preview**.
5. Deploy. The first build installs `web/` with `npm ci` and builds
   `backend/` with its Python requirements.
6. Read the build log. A failure here is usually a missing variable or a
   `tsc` error in `web/`.

### First-run checks

Run each check against the deployed domain:

```bash
# 1. The API is alive.
curl -s https://codle.vercel.app/health
# expect: {"status":"ok","service":"codle","database":"ok"}

# 2. Public provider status answers. This proves the function reached the app.
curl -s -o /dev/null -w "%{http_code}\n" https://codle.vercel.app/api/v1/ai/providers
# expect: 200

# 3. The auth guard is on.
curl -s -o /dev/null -w "%{http_code}\n" https://codle.vercel.app/api/v1/auth/me
# expect: 401

# 4. A client route returns the app shell.
curl -s -o /dev/null -w "%{http_code}\n" https://codle.vercel.app/dashboard
# expect: 200
```

Then in a browser:

1. Open `/login` and choose **Continue with GitHub**.
2. Enter the code at `github.com/login/device` and approve.
3. The page moves to `/dashboard` by itself.
4. Connect GitHub, list repositories, open one scan.
5. Reload the page and confirm the session and the scan list survive.
6. Redeploy and confirm the scan list still exists. This proves the data is in
   PostgreSQL, not in a container.

If step 6 loses data, the API is still using SQLite. Check
`CODLE_DATABASE_URL` and the function log.

### Domain

1. Vercel → Project → Settings → Domains → add `codle.example.com`.
2. Update `CODLE_WEB_URL` and `CODLE_CORS_ORIGINS` to the new origin.
3. Update `CODLE_GITHUB_REDIRECT_URI` and the GitHub OAuth app callback.
4. Redeploy so the new values are read.

---

## 7. Limits and behavior on Vercel

- **Function time**: the limit is set by `maxDuration` in `vercel.json`. Vercel
  Hobby allows up to 300 seconds per request. A large repository scan can reach
  the limit and return a timeout. Keep scans to public or small repositories,
  or move long scans to a queue later.
- **Request body**: 4.5 MB by default. The analyze endpoint accepts up to
  2,000,000 characters of source, which is below the limit. A bigger file is
  rejected before it reaches the function.
- **Response body**: 4.5 MB. A scan with a very large number of findings can
  exceed it. Cap findings or paginate if that happens.
- **Filesystem**: read-only except `/tmp`, which is per instance and lost on a
  cold start. All real data belongs in PostgreSQL.
- **Rate limits**: stored in the function instance memory. With several
  concurrent instances the effective limit is higher than the configured value.
  This is a cost guard, not a hard quota.
- **Cold starts**: the first request after idle is slower. The database
  connection uses a short timeout, so a wrong URL fails fast instead of hanging.

---

## 8. Rollback

### Application

1. Vercel → Project → **Deployments**.
2. Find the last good deployment.
3. Open its menu → **Promote to Production** (or **Instant Rollback**).

The rollback keeps the current environment variables. If a variable caused the
failure, fix it and redeploy.

### Database

- The migrations are additive. A code rollback does not need a schema rollback.
- Never drop tables to roll back a deploy. Restore from a backup instead.
- Take a Supabase backup or an export before a destructive migration.
- If a migration fails, fix the statement and run the file again.

### Secrets

- Rotating `CODLE_SECRET_KEY` makes every stored GitHub token and AI key
  unreadable. Users must reconnect GitHub and re-enter their AI key.
- Rotating the database password requires a new `CODLE_DATABASE_URL` and a
  redeploy.
- Rotating the GitHub client secret requires a new
  `CODLE_GITHUB_CLIENT_SECRET` and a redeploy.

---

## 9. Troubleshooting

**Start here.** Open `https://<domain>/api/v1/status`. It returns booleans for
`database.configured`, `database.reachable`, `session.secret_key_ok`,
`github.configured` and each AI provider, plus an `issues` list that names the
missing variable. It never returns a value, so it is safe to open without a
session. The login page shows the same list and disables sign-in while the
list is not empty. The database check has a 3-second limit, so the endpoint
still answers when the database hangs and the page shows the real issue.

| Symptom | Cause | Fix |
| --- | --- | --- |
| 403 on a preview URL | The preview gate allows only the link from the Browser panel, or a header or CSP check rejects the request. It is not Codle. | Use the link from the Browser panel. Use the device flow: GitHub never redirects back, so the gate cannot answer 403. |
| `CORS policy` error in the browser | The origin is not in `CODLE_CORS_ORIGINS`, has a trailing slash, or uses `http`. | Add the exact `https://` origin, no trailing slash, comma-separated. Redeploy. |
| 401 on every API call | Missing, expired or signed-out session token; or a different `CODLE_SECRET_KEY` than the one that signed it. | Sign in again. Check that the key did not change between deployments. |
| 500 on the first request | `CODLE_DATABASE_URL` is wrong, the host is unreachable, or the project is paused. | Read the function log. Use the pooler host on port `6543` with `sslmode=require`. Resume a paused Supabase project. |
| `prepared statement ... already exists` | A pooled connection with prepared statements. | The backend disables preparing. If you changed the driver settings, set `prepare_threshold=None`. |
| Request hangs, then fails | A stale socket after the function freezes. | The connection uses a timeout and a retry. Retry the request; check the pooler host. |
| 504 `FUNCTION_INVOCATION_TIMEOUT` | The scan is too large for `maxDuration`. | Scan a smaller repository, raise `maxDuration` up to the plan limit, or queue the work. |
| 413 or a body error | Request above 4.5 MB. | Analyze a smaller file or split the request. |
| GitHub `rate limit exceeded` | The shared GitHub API quota is used. | Wait until the reset time in the response, or use a token with quota. The API returns a 429 with a retry hint. |
| GitHub `bad_verification_code` | The device code expired or was used twice. | Start the sign-in again. Codes expire after about 15 minutes. |
| Redirect flow returns `redirect_uri_mismatch` | The callback in the OAuth app differs from `CODLE_GITHUB_REDIRECT_URI` or the preview origin. | Make them identical, including scheme and path. Prefer the device flow on preview. |
| Build fails on `tsc` | A TypeScript error in `web/`. | Run `npm ci && npm run build` in `web/` locally and fix the error. |
| Build fails on Python install | A dependency is not available for the runtime. | Read the build log. Pin the version in `backend/requirements.txt`. |
| Data disappears after a deploy | SQLite in `/tmp`. | Set `CODLE_DATABASE_URL`. Production must not use SQLite. |
| AI returns "no provider" | No server key and no saved user key. | Save a key in AI settings, or set `CODLE_GEMINI_API_KEY` or `CODLE_OPENAI_API_KEY`. Rules still run without AI. |
| AI settings offer "local model" and it fails on Vercel | A function cannot reach a model on your computer. | Set `CODLE_LOCAL_AI_ENABLED=false`. Use BYOK on the hosted app; use local models from the desktop or CLI. |

---

## 10. Security rules for the operator

- Keep `CODLE_SECRET_KEY`, the GitHub secret and the database password in the
  Vercel secret store. Never in the repository, a screenshot or a chat.
- Never add a Supabase service-role key to the web app or to any `VITE_`
  variable. The web app does not need it.
- Keep `CODLE_ALLOW_DEV_ANALYZE=false` and `CODLE_ALLOW_REMOTE_LOCAL_AI=false`.
- Keep the CORS list exact. Do not use `*`.
- Rotate a key immediately if it appears in a log, a commit or a screenshot.
- Review the Vercel function log for repeated 401 and 429 responses. They show a
  broken client or an abuse attempt.

Known trade-offs:

- The browser session is a JWT in `localStorage` (key `codle.session.v1`), so it
  survives a tab close and a browser restart. Any XSS could read it. Codle
  renders no user HTML and loads no third-party scripts, but add a
  Content-Security-Policy before you accept untrusted content. An httpOnly
  cookie would remove this risk and needs its own CSRF design.
- Rate limits are per process. On Vercel several instances run, so the limit is
  approximate. Use Vercel Firewall or a Redis-backed counter for a hard limit.
- `CODLE_TRUSTED_PROXY` must be true only behind a proxy that sets
  `X-Forwarded-For`. Vercel does. A bare host keeps it false.

---

## Verified and not verified

Verified against the production deployment at `https://codle-snowy.vercel.app`
on 2026-12-15 (read-only checks):

- `GET /health` answers 200 `{"status":"ok","service":"codle","database":"ok"}`.
- `GET /api/v1/status` answers 200 with `database.configured=true`,
  `database.reachable=true`, `kind="postgresql"`, `session.secret_key_ok=true`,
  `github.configured=true`, `sign_in_ready=true` and `issues=[]`.
- `GET /api/v1/auth/me` answers 401 without a session; `GET /dashboard` answers
  200 HTML.
- `GET /api/v1/github/device/start` returns a real GitHub device code.
  `GET /api/v1/github/start` returns an authorize URL whose callback is
  `https://codle-snowy.vercel.app/api/v1/github/callback`, and the state is
  stored in the database.
- The production web bundle calls the API at same-origin `/api/v1`.
- The login page in a browser showed a device code and polled the device
  endpoints with 200 responses.

Verified in this repository (local checks):

- The production build, type check and lint of `web/` pass.
- The production-mode backend boots on PostgreSQL, refuses to boot without a
  database URL, rejects anonymous requests, and answers CORS only for the
  configured origin (`backend/test_production_boot.py`).
- The database layer, owner isolation, in-place schema upgrade from version 1 to
  version 2 and RLS deny-all pass on local PostgreSQL and on SQLite for
  development (`backend/test_postgres_backend.py`, `backend/test_findings_detail.py`).
- The device sign-in flow returns a code, polls GitHub and issues a session
  (`backend/test_github_backend.py`, `extension/test/deviceFlow.test.js`).
- Repository scans store evidence, explanation, impact and fix advice per
  finding. A real scan of `OWASP/NodeGoat` read 76 files and stored 115
  findings.
- Desktop tests, typecheck and bundle build pass. Extension compile and 10
  Node tests pass.

Not verified:

- **The current working tree is not deployed.** Finding detail storage (schema
  version 2), the device-flow GitHub reconnect in the dashboard, the extension
  sign-in and the web UI edits were made after the live deployment. Deploy
  before relying on them at `codle-snowy.vercel.app`.
- A repository scan started from the hosted signed-in dashboard was not
  completed inside the signed-in browser. The account owner approved a sign-in
  code in their own browser; the agent's browser had no session. The same
  authenticated API is covered by local tests.
- A private-repository scan with a real GitHub token.
- A paid AI provider call.
- A VS Code extension-host run.
- Services support on another Vercel account. Services is in Beta; if the import
  rejects it, use two projects.
