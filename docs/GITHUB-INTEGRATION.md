# GitHub integration

Status: **backend foundation implemented; account UI and full OAuth callback unverified.**

## Current behavior

- The backend exposes real GitHub OAuth start and callback endpoints. The start URL is generated from the configured client ID and carries a one-time state.
- The callback exchanges the GitHub code, reads the GitHub user, encrypts the token with `CODLE_SECRET_KEY`, and creates a persistent Codle session.
- `/api/v1/github/repos` lists authorized repositories for a connected user. It is not exercised with a real user token yet.
- `/api/v1/github/scan` scans a real public repository. It uses the GitHub REST tree and blobs first, then GitHub's source archive when the REST quota is exhausted.
- Scans, file counts and findings are stored in SQLite and isolated by user ID.
- The desktop still lists local VS Code extension manifests only. It does not resolve repositories or query advisories.
- No full GitHub OAuth callback, private repository scan, GitHub App installation or account UI was tested.

## API surface

All customer endpoints require `Authorization: Bearer <Codle JWT>` except OAuth start and callback.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/github/start` | Returns a GitHub authorize URL and one-time state |
| `GET` | `/api/v1/github/callback?code=...&state=...` | Exchanges the code, stores the encrypted GitHub token and returns a Codle session |
| `GET` | `/api/v1/github/status` | Returns connection state and GitHub login |
| `GET` | `/api/v1/github/repos` | Returns authorized repositories from GitHub |
| `POST` | `/api/v1/github/scan` | Scans `{owner, repo, ref?}` and stores files/findings |
| `GET` | `/api/v1/github/scans` | Returns the signed-in user's scan history |
| `GET` | `/api/v1/github/scans/{id}` | Returns one owned scan and its findings |

The callback returns JSON to API clients and redirects browser requests to `<CODLE_WEB_URL>/auth/callback` with the session in the URL fragment. The web callback UI is built. The editor callback UI is not built.

## Required architecture

Prefer a **GitHub App** over a broad personal token.

Minimum permissions:

- Metadata: read.
- Contents: read, only for repositories the user installs the app on.
- Pull requests: read only if pull-request context is added later.
- No write permission for the first release.
- No organization-wide access by default.

OAuth identity:

- GitHub OAuth is for sign-in and identity.
- Repository access comes from the GitHub App installation, not from a broad OAuth `repo` scope.
- Consent must name the repositories selected by the user.

## Token handling

- App private key and installation tokens stay on the server.
- Installation tokens are short-lived and never sent to the browser, Electron renderer or CLI config.
- Never put a GitHub token in Supabase row data, a URL, a log line or a crash report.
- The desktop asks the backend to perform GitHub operations; it does not hold a GitHub token.
- The CLI uses a device flow or short-lived user token, stored in the OS keychain, never in a plaintext config.

## Rate limits

- Read `x-ratelimit-remaining` and `x-ratelimit-reset`.
- Use conditional requests with ETag where possible.
- Back off on 403 with a rate-limit reason and on 429.
- Cache repository metadata and advisory results with a short TTL.
- Show a clear "GitHub rate limit" state; do not silently return empty results.

## Repository inspection rules

- Public repository: allowed after normal public-data access.
- Private repository: require explicit user authorization for that repository.
- Do not scan a fork or organization repository without authorization.
- Do not infer a repository from an extension name. Use declared metadata or a verified lookup, and label confidence.
- Separate "verified advisory", "outdated version", "maintenance signal" and "no known issue".
- Do not call an extension malicious because it is old.

## Tests required before release

- OAuth callback state and PKCE validation.
- Access token never appears in renderer, CLI config or logs.
- Private repository without installation returns a clear authorization error.
- Rate-limit response is handled with retry and a visible message.
- Repository lookup is not invented when no match exists.
- A user cannot inspect another user's private repository installation.

## Blockers

- A real user must authorize the OAuth app; the callback could not be completed in this headless environment.
- GitHub App ID, private key and installation callback are still missing. The OAuth app uses the broad `repo` scope for private repositories; a GitHub App is the required production replacement.
- An authorized private test repository and a second test user are missing.
- The web repository picker and scan UI are built. The desktop and VS Code pickers and scan UI are not built.
- The source-archive scan covers the first 40 code files, not an unlimited repository.
