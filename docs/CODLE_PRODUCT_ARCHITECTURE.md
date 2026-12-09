# Codle Product Architecture

## Scope

Codle is a code-intelligence product. The current implementation is a local
vertical slice. It has real authentication primitives, GitHub access, repository
analysis, SQL schema analysis, a browser dashboard and editor diagnostics. It
does not yet have a completed GitHub consent callback, a hosted database or a
production deployment.

## Four systems

### 1. Codle web application

- React + Vite in `web/`.
- Routes: `/`, `/scan`, `/login`, `/auth/callback` and `/dashboard`.
- `/login` starts GitHub OAuth. `/auth/callback` stores the Codle session in
  `sessionStorage`. `/dashboard` loads live profile, repository, scan, finding,
  schema and table-search data.
- Project pages, billing pages and team pages do not exist yet.
- The browser check used the local Vite proxy. A real GitHub consent callback and
  a public deployment are not verified.

### 2. Codle analysis engine

- FastAPI in `backend/app/`.
- Deterministic rules in `backend/app/analysis/rules.py` produce findings with a
  file, line, severity, evidence and fix.
- The GitHub scanner reads repository blobs through GitHub REST. On a quota
  failure it reads GitHub's source archive.
- The SQL schema scanner parses real migration files. It finds tables, columns,
  data types, primary keys, foreign keys, indexes and relationships.
- Table search uses the stored schema metadata. It does not invent a table when
  the name is absent.
- AI explanation is optional. It uses the configured model only when a key is
  present. The scanner does not depend on AI for discovery.

### 3. VS Code integration

- TypeScript extension in `extension/`.
- Official `vscode` API: `DiagnosticCollection`, `CodeActionProvider`,
  commands, status bar, workspace file discovery and `SecretStorage`.
- Diagnostics are published to the Problems panel.
- Quick Fix actions call the existing safe-apply path. They never modify a file
  without the user accepting the action.
- The extension calls `/api/v1/analyze` with an optional bearer token.
- The extension has no GitHub sign-in or repository picker. Its login command
  reports that sign-in is not configured.

### 4. Intelligence layer

- Static rules produce findings.
- SQL parsing produces schema facts.
- GitHub provides repository facts and source content.
- AI may explain a deterministic finding. It does not replace the evidence.
- Inline AI suggestions and acceptance analytics are not implemented.

## Request flow: repository scan

1. Extension or API client sends a Codle JWT.
2. Client requests `POST /api/v1/github/scan` with `owner`, `repo` and optional
   `ref`.
3. Backend resolves the user, rate-limits the request and loads the encrypted
   GitHub token.
4. Backend lists repository files, filters supported source files and fetches
   blobs. On quota exhaustion it downloads the source archive.
5. Deterministic rules run on each supported file.
6. Backend stores the scan and findings in SQLite.
7. Client reads the scan detail or history.

The scan response includes coverage fields: `file_count`, `finding_count`,
`source`, `ref` and warnings. A scan is not reported as complete when no files
were read.

## Request flow: schema scan

1. Client sends SQL text or `owner`/`repo` to `POST /api/v1/schema/scan`.
2. If SQL text is supplied, the parser reads it directly.
3. If a repository is supplied, backend reads only `.sql` files from that
   repository's source archive. It does not execute SQL.
4. Parser extracts `CREATE TABLE`, inline foreign keys, `ALTER TABLE` foreign
   keys and indexes.
5. Tables, columns, primary keys, indexes and relationships are stored.
6. `POST /api/v1/schema/find` searches the stored metadata and returns exact
   table and column references with relationship context.

This is schema metadata from migrations. It is not a live database connection.
The response says `source: sql` or `source: github_sql`; it must not be presented
as a live PostgreSQL inspection.

## Data flow and trust boundaries

- Browser: no service-role key; no GitHub token.
- Extension: stores the Codle session in `SecretStorage`, not in a web page.
- Backend: holds the encrypted GitHub token and the signing key.
- GitHub: source and identity provider.
- SQLite: local durable store. It is not a hosted multi-tenant database.
- Supabase: intended hosted provider, but the configured project is not Codle.

## Deployment topology that exists

```text
web (Vite) ──HTTP──> FastAPI ──HTTPS──> GitHub
                         │
                         └── SQLite file

VS Code ──HTTP──> FastAPI
```

## Deployment topology that is still required

- Hosted web app with a real sign-in callback.
- Managed PostgreSQL/Supabase with RLS.
- Background worker and job queue.
- Object storage or source cache with retention rules.
- Billing and entitlement service.
- Monitoring, alerting and audit storage.

## Design constraints

- Do not run untrusted repository code.
- Do not read customer database rows.
- Do not make the client authoritative for access control.
- Keep scans deterministic and evidence-backed.
- Keep the extension useful without sending the whole repository on every edit.
- State the real coverage of every scan.
