# Codle Security Model

## Assets

1. Customer source code.
2. GitHub access tokens.
3. Codle session tokens.
4. Database schema metadata.
5. User identity and account records.
6. Future billing and subscription records.

## Trust boundaries

| Boundary | Control |
| --- | --- |
| Browser to API | Bearer JWT in `sessionStorage`; CORS allowlist in production; Vite dev proxy |
| Extension to API | Bearer JWT in VS Code `SecretStorage` |
| API to GitHub | Encrypted OAuth token, server-side only |
| API to database | Parameterized SQL; owner predicates; SQLite foreign keys |
| API to source archive | HTTPS; no repository code execution |
| Future database connection | Read-only role, encrypted credential, schema-only queries |

## Authentication

- Codle issues an HS256 JWT after GitHub OAuth or Google token verification.
- `CODLE_SECRET_KEY` signs tokens and encrypts GitHub tokens.
- Tokens expire after 30 days.
- Expired tokens and deleted users return 401.
- `DELETE /api/v1/auth/me` removes the user and cascades owned rows.
- The default development secret is not suitable for production. Production must
  set a high-entropy `CODLE_SECRET_KEY`.
- The analyze router has an explicit `CODLE_ALLOW_DEV_ANALYZE=true` escape hatch
  for local extension development. It is off by default and rejected in
  production code paths. It is not a customer authentication path. Remove it
  before any public deployment.

## GitHub OAuth

- State is random, stored server-side and consumed once.
- The callback rejects missing, reused or unknown state.
- The GitHub token is encrypted at rest with Fernet.
- The token is never returned to the browser or extension.
- `POST /api/v1/github/disconnect` deletes the stored grant.
- The current scope is `repo` because private repository support is a product
  requirement. Production should use a GitHub App with selected repositories and
  short-lived installation tokens.
- Webhook signatures are not implemented because no webhook receiver exists.

## Authorization

- Scans and schema scans store `user_id`.
- Detail and search queries include `user_id` in the SQL predicate.
- A second user receives 404 for another user's scan ID.
- The local backend has no team roles. Team authorization is not implemented.
- A hosted Supabase deployment must enforce the same rules with RLS. Frontend
  filtering is not accepted as an authorization control.

## Source-code handling

- Source content is sent to the analysis endpoint for rule evaluation.
- The backend does not write source content to logs.
- Findings store file path, line, rule evidence and a suggested fix, not the
  complete file.
- Repository scans use a supported extension allowlist and exclusion list.
- The backend never executes repository code, build scripts or SQL.
- The SQL parser reads migration text only.
- No customer database rows are read.

## Secrets

- Secrets belong in project settings or a managed secret store.
- Never commit `.env`, service-role keys or OAuth client secrets.
- The frontend must not receive `CODLE_SECRET_KEY`, GitHub client secret,
  Supabase service-role key or database passwords.
- CI uses a test-only secret and a temporary SQLite database.

## Input and resource controls

- Pydantic validates request shapes and lengths.
- Owner/repository names are restricted to safe characters.
- SQL input is capped at 500,000 characters.
- Archive SQL files are capped at 40 files and 300 KB each.
- Analyze and scan endpoints have sliding-window rate limits.
- HTTP timeouts are set on GitHub and AI calls.
- SQL uses parameter binding.

## Threat model

| Threat | Impact | Current control | Remaining work |
| --- | --- | --- | --- |
| Stolen Codle JWT | Account access | 30-day expiry, HTTPS required | Rotation, revocation list, shorter lifetime |
| Stolen GitHub token | Repository access | Encrypted at rest, never sent to client | GitHub App selected repositories |
| Malicious repository file | Code execution | No repository execution; parser only | Sandbox any future execution |
| SQL injection | Data loss/access | Parameterized queries | Add migration review and DB tests |
| Cross-user scan ID | Data exposure | Owner predicate, 404 | Add RLS and automated two-user tests on hosted DB |
| OAuth login CSRF | Account confusion | One-time state | Add PKCE, callback allowlist and replay metrics |
| Rate-limit abuse | Cost/outage | Per-IP and per-user windows | Distributed limiter for multiple API instances |
| Log leak | Source leak | No source logging | Redaction tests and log access controls |
| Supply-chain package | Backend compromise | Lockfiles in clients | Pin backend dependencies and run audits |
| Unbounded scan | Memory/CPU | File caps, timeouts | Queue, per-job quotas, cancellation |
| Session token in callback fragment | Token in browser history | Fragment is not sent to the server; stored in sessionStorage | Use a one-time code exchange before launch |
| Public development bypass | Unauthorized analyze | Opt-in flag, development check | Remove bypass and require a real session |

## Incident response that exists

- Structured HTTP errors are returned for GitHub auth, rate limit, missing
  connection and invalid input.
- The scan response records source and coverage.
- There is no alerting, central log store or incident runbook yet.

## Required before public launch

1. Remove the development analyze fallback.
2. Use a managed PostgreSQL database with RLS and two-user tests.
3. Replace broad GitHub scope with a GitHub App.
4. Add CSRF/PKCE checks and a verified callback URL.
5. Add audit events and retention/deletion jobs.
6. Add a queue with cancellation and resource limits.
7. Add secret scanning and dependency audits to CI.
8. Add centralized error reporting without source content.
