# Codle API Documentation

Base URL: `http://127.0.0.1:8000/api/v1` in local development. FastAPI also
serves interactive OpenAPI at `/docs` and the schema at `/openapi.json`.

## Authentication

Send `Authorization: Bearer <Codle JWT>` on customer endpoints. The JWT is issued
by a successful GitHub OAuth callback or Google login. Tokens expire after 30
days. Missing, expired and deleted-user tokens return `401`.

### Google login

`POST /auth/google`

```json
{ "id_token": "google-id-token" }
```

Returns `{ "access_token": "...", "token_type": "bearer", "user": {...} }` after
Google token verification. No browser Google client is configured in this repo.

### Current user

- `GET /auth/me` returns the signed-in profile.
- `PATCH /auth/me` with `{ "name": "New name", "picture": null }` updates the
  profile.
- `DELETE /auth/me` deletes the account and owned rows. Returns `204`.

## GitHub

### Start OAuth

`GET /github/start`

No bearer token is required. Returns:

```json
{
  "authorize_url": "https://github.com/login/oauth/authorize?...",
  "state": "one-time-state"
}
```

### OAuth callback

`GET /github/callback?code=...&state=...`

Consumes the state, exchanges the code, encrypts and stores the token, and
returns a Codle session. Missing or reused state returns `400`. Browser requests
are redirected to `<CODLE_WEB_URL>/auth/callback` with the session in the URL
fragment; API clients that send `Accept: application/json` receive JSON. This
endpoint has not been exercised with a real GitHub consent callback in this
workspace.

### Connection state

`GET /github/status`

```json
{ "connected": true, "login": "octocat", "scopes": "read:user user:email repo" }
```

`POST /github/disconnect` removes the stored grant and returns `204`. Repeating
the request is safe.

### Authorized repositories

`GET /github/repos`

Returns repositories visible to the stored GitHub token. Requires a GitHub
connection; returns `409` when absent. This path was not tested with a real user
token or a private repository.

### Repository scan

`POST /github/scan`

```json
{ "owner": "OWASP", "repo": "NodeGoat", "ref": "main" }
```

`ref` is optional; `HEAD` is used when omitted. The response includes:

```json
{
  "id": "...",
  "status": "complete",
  "owner": "OWASP",
  "repo": "NodeGoat",
  "ref": "HEAD",
  "source": "github_archive",
  "file_count": 40,
  "finding_count": 79,
  "findings": [
    {
      "rule_id": "console-log",
      "severity": "suggestion",
      "file_path": "Gruntfile.js",
      "line": 97,
      "evidence": "...",
      "explanation": "...",
      "suggested_fix": "..."
    }
  ]
}
```

Errors:

- `401`: GitHub rejected the authorization.
- `404`: repository/branch not found.
- `409`: a private repository needs a connected GitHub token.
- `429`: GitHub or Codle scan limit reached.
- `502`: GitHub or archive failure.

### Scan history

- `GET /github/scans` returns the user's scans.
- `GET /github/scans/{id}` returns one owned scan with findings. Each finding includes `solutions`: a list of `{title, summary, pros, cons, effort, recommended}` options when trade-offs exist for that rule. `graph_available` is `true` when a repository graph is stored for the scan.
- Another user's ID returns `404`.

## Schema and tables

### Scan SQL

`POST /schema/scan`

Option A, real migration text:

```json
{
  "sql": "CREATE TABLE users (id uuid primary key, email text not null);"
}
```

Option B, `.sql` files in a GitHub repository:

```json
{ "owner": "acme", "repo": "billing", "ref": "main" }
```

The response includes `source` (`sql` or `github_sql`), `table_count`,
`relationship_count`, `tables` and `relationships`. Tables contain schema, name,
columns, primary key, foreign keys and indexes. This reads schema definitions,
not live database rows.

### Schema history

- `GET /schema/scans`
- `GET /schema/scans/{id}`

### Table finding

`POST /schema/find`

```json
{ "query": "user", "scan_id": "optional-scan-id" }
```

Without `scan_id`, the latest owned schema scan is used. The response contains
exact table names, matched columns, primary keys, relationships, score and
confidence. An unknown table returns an empty `matches` list; it is never
invented.

## AI providers

| Method | Path | Auth | Body | Returns |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/ai/providers` | none | – | Provider list, local reachability and model names. No secrets. |
| GET | `/api/v1/ai/settings` | Bearer | – | `{settings: {provider, model, base_url, has_key, updated_at} | null}` |
| PUT | `/api/v1/ai/settings` | Bearer | `{provider, model, base_url?, api_key?}` | Saved settings, key masked |
| DELETE | `/api/v1/ai/settings` | Bearer | – | `204` |
| POST | `/api/v1/ai/test` | Bearer | Optional provider form | `{ok, provider, model, error}` |

Rules: `provider` is `gemini`, `openai` or `local`. A cloud provider needs an
API key on first save; later saves may keep the stored key. `local` requires a
model and a loopback `base_url` unless the operator allows remote hosts.
Keys are encrypted with `CODLE_SECRET_KEY`, never returned, and never logged.

## Code analysis

### Analyze a file

`POST /analyze`

```json
{
  "file_path": "src/app.py",
  "language": "python",
  "content": "...",
  "project_root": ".",
  "focus_lines": [12, 13]
}
```

Returns deterministic findings. A caller without a token gets `401` unless the
operator explicitly sets `CODLE_ALLOW_DEV_ANALYZE=true` in development. That
flag is off by default and is not a customer authentication path.

### Verify an edit

`POST /analyze/verify`

```json
{ "language": "python", "content": "..." }
```

Returns `{ "valid": true|false, "error": "..." }`.

### Repair a failed edit

`POST /analyze/repair`

Accepts the failed fix context and returns a verified replacement when one is
available. It does not write files.

## Visual workspace

Workspace routes build an editable map from a scan graph. All routes need a signed-in user (Bearer JWT), the desktop local token in local mode, or the development bypass. Workspace updates use optimistic versioning.

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/api/v1/workspaces` | – | `{workspaces: [...]}` summaries with board, card, out-of-sync and open-proposal counts |
| POST | `/api/v1/workspaces` | `{scan_id, name?}` | Workspace with `document`, `version`, `proposals`, `snapshots`, `stats`, `frameworks` |
| POST | `/api/v1/workspaces/local` | `{root_path, name?}` | Local-folder workspace; desktop local token in local mode only |
| GET | `/api/v1/workspaces/{id}` | – | Workspace payload |
| PUT | `/api/v1/workspaces/{id}` | `{expected_version, title?, boards, removed?}` | Updated workspace; `409` on version conflict |
| DELETE | `/api/v1/workspaces/{id}` | – | `{deleted: true}` |
| POST | `/api/v1/workspaces/{id}/rescan` | optional `{ref?}` | `{workspace, rescan}` with added, updated, missing, restored, conflict, user-card and connector counts |
| POST | `/api/v1/workspaces/{id}/proposals` | `{intent, title?, description, card_ids?}` | `{proposal, workspace}`; status `ready`, `needs_ai` or `proposed` |
| GET | `/api/v1/workspaces/{id}/proposals` | – | `{proposals: [...]}` |
| GET | `/api/v1/workspaces/{id}/proposals/{proposal_id}` | – | `{proposal}` |
| POST | `/api/v1/workspaces/{id}/proposals/{proposal_id}/apply` | `{confirm: true}` | `{proposal, workspace, files, backups, syntax_checked, content_checked, graph_warning}`; local workspaces in local mode only |
| GET | `/api/v1/workspaces/{id}/proposals/{proposal_id}/patch` | – | `text/x-patch` download `codle-<id>.patch` |
| GET | `/api/v1/workspaces/{id}/source?path=...&line=...` | – | Confined source file text with metadata |

Notes:

- `intent` is `auto`, `documentation`, `architecture` or `implementation`.
- Proposals always include impact analysis, risks, steps and a `docs/ARCHITECTURE.md` diff between the markers. Implementation diffs need a configured AI provider; without one the proposal status is `needs_ai` and no code diff is invented.
- GitHub maps return `409` on apply with a patch hint. Local apply checks the confirmed flag and path safety, runs syntax checks where supported (Python, JS/TS, CSS/HTML, JSON), writes backups under the system temp folder (`codle-backups/<workspace>/<proposal>`) with owner-only permissions, checks written content, and rolls back on failure. It keeps the existing file mode and CRLF or LF newline style. Markdown and other unsupported files get a content check only. If the map refresh fails after files are written, `graph_warning` is set and the proposal summary includes the warning.
- Only the desktop local token can create local-folder workspaces while `CODLE_LOCAL_MODE=true`. Applied cards and links leave the pending change set; editing them again returns them to pending.
- Source reads reject paths outside the workspace, files above the size limit, and sensitive paths such as `.env*`, `.ssh`/`.git` folders and key files (`.pem`, `.key`, `id_rsa`). The local graph stores env variable names only, never values.
- Rescan uses the saved branch. A changed branch needs a new scan.

## Limits and errors

- Analyze and GitHub scans are rate-limited per IP and user.
- Request validation errors return FastAPI `422` details.
- Errors are JSON `{ "detail": "..." }`.
- No endpoint logs source content.
- No endpoint accepts a database password. Live database connections are not
  implemented.

## Compatibility

This is an early API. Paths and response fields can change until a versioned
public contract and client SDK exist.
