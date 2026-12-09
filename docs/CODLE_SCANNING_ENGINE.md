# Codle Scanning Engine

## What the scanner does

### Repository scan

`backend/app/github.py`:

1. Resolves the user's encrypted GitHub token, if any.
2. Reads repository metadata and the file tree through the GitHub REST API.
3. Filters supported source extensions and excluded directories.
4. Fetches file blobs with size limits.
5. On API quota exhaustion, downloads the GitHub source archive.
6. Runs deterministic rules from `backend/app/analysis/rules.py`.
7. Stores scan coverage and findings.

The live test on `OWASP/NodeGoat` produced 40 files and 79 findings from the
source archive at `HEAD`. The result did not claim API coverage; it recorded
`source: github_archive`.

### SQL schema scan

`backend/app/schema.py`:

- Parses `CREATE TABLE`, including quoted and schema-qualified names.
- Reads columns, types, nullability and defaults.
- Reads primary keys.
- Reads inline and `ALTER TABLE` foreign keys.
- Reads `CREATE INDEX` definitions.
- Reads `.sql` files from GitHub only when no SQL text is supplied.
- Caps input at 500,000 characters, 40 files and 300 KB per file.
- Never executes SQL and never reads rows.

The parser is deliberately conservative. It does not claim full SQL dialect
support. Unsupported statements are ignored; the response includes warnings when
no table is found.

## Deterministic vs AI

Deterministic:

- Rule matching and evidence.
- File and line locations.
- SQL schema facts.
- GitHub metadata and file coverage.

AI, when a key is configured:

- Explanations and prioritization of existing findings.
- It must not invent a finding.

Implemented AI inline suggestions: none.

## Coverage honesty

A scan records:

- `status`: complete only after the selected files were processed.
- `source`: `github_api`, `github_archive`, `sql` or `github_sql`.
- `ref`: commit/ref used.
- `file_count`: files actually read.
- `finding_count`: findings stored.
- warnings for partial or blocked paths.

The workspace scan reports skipped files when its configured limit is reached.
It does not label skipped files as inspected.

## Missing engine capabilities

- AST parsing is not implemented. Rules use source patterns.
- Dependency graph and lockfile vulnerability checks are not implemented.
- Duplicate and dead-code detection are not implemented.
- Incremental scanning is not implemented.
- Background queue, cancellation and retry are not implemented.
- Large monorepo streaming is not implemented.
- Git history analysis is not implemented.
- Live PostgreSQL/Supabase catalog inspection is not implemented.
- AI explanation was not exercised because no model key is present.

## Next engine work

1. Add tree-sitter AST adapters for Python, TypeScript and JavaScript.
2. Add a dependency parser and OSV vulnerability lookup.
3. Move scans to a queue with idempotency keys and cancellation.
4. Add a source cache keyed by commit SHA.
5. Add connector interfaces for read-only Postgres/Supabase catalogs.
6. Add benchmark fixtures and failure injection tests.
7. Measure latency and false-positive rates before adding more rules.
