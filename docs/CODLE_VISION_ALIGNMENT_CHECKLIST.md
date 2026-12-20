# Codle Vision Alignment — Audit Matrix and Implementation Checklist

Date: December 19, 2026. Branch: `freebuff/ed99a32e6ee58306d8129f1b`.
Scope: align the existing Codle codebase with the five-system product vision.
This file is persistent. Update the status columns as work lands.

Classification key (from the brief):

1. Fully implemented and working
2. Implemented but unreliable
3. Partially implemented
4. UI exists but functionality is missing
5. Placeholder or simulated functionality
6. Completely missing
7. Architecturally inadequate

## 1. Audit summary

Codle today is a real multi-surface developer tool, not a mock-up:

- FastAPI backend with PostgreSQL/Supabase schema and SQLite local mode.
- Deterministic rules engine (37 rule ids in Python), optional AI explanations and an assistant endpoint.
- GitHub OAuth, device flow, repository listing, real repository scans, scan history.
- SQL migration schema parser and table search.
- Web landing page, browser demo, GitHub sign-in and dashboard.
- VS Code/Cursor extension with diagnostics, hover, Quick Fix and safe apply, using the desktop local engine.
- Electron desktop app with local folder scans, findings, safe repair and optional AI.
- Shared TypeScript core package, CLI, CI.

The largest vision gaps are:

1. **No repository graph.** Scans fetch files and find issues, but do not model files, imports, routes, env vars, tables or architecture as a connected graph.
2. **No visual workspace.** There is no board, canvas, card, connector, snapshot, sync-state or workspace persistence.
3. **No visual-to-code loop.** No proposal engine, no impact analysis, no diff from visual changes, no rescan diff that preserves user edits.
4. **No incremental sync.** A rescan fetches the repository again and there is no card-level change detection.
5. **Code intelligence is single-finding.** Findings have one best action and steps, not multiple solutions with trade-offs, and no cross-file impact context.
6. **Inline AI suggestions are absent.** Quick Fix is deterministic and safe; ghost-text suggestions are not built.
7. **Production scale is incomplete.** Background jobs, shared rate limiting, live Supabase/GitHub consent and billing are not available in this environment.

## 2. Implementation matrix

| # | Capability | Where | Classification before | Evidence | Target in this pass |
| --- | --- | --- | --- | --- | --- |
| 1 | Repository scan (rules) | `backend/app/github.py`, `analysis/rules.py` | 1 | Real scan test, 30 regex + 7 heuristics | Keep; add graph extraction |
| 2 | Repository graph (files, imports, routes, env, tables, issues) | missing | 6 | No graph module or table | Build `repo_graph.py`, store per scan |
| 3 | Auto-generated boards (Blueprint, Data, Flows, Findings, WIP, Environment) | missing | 6 | PRD only | Build deterministic board generator |
| 4 | Workspace persistence + owner isolation | missing | 6 | No workspaces table/endpoints | Add tables, store functions, API, tests |
| 5 | Editable visual canvas | missing | 6 | No canvas UI | Build web `WorkspacePage` with pan/zoom, columns, cards, connectors, inspector |
| 6 | Visual/code sync states | missing | 6 | No sync state model | Add 8 states, badges, transition on edit/proposal/apply/rescan |
| 7 | Proposal + impact analysis | missing | 6 | PRD only | Deterministic impact analysis, plan, docs diff; AI code diff when provider exists |
| 8 | Apply with authorization + backup + verify + rollback | desktop repair only | 2 | Desktop repair flow exists; no workspace apply | Add local apply endpoint for local workspaces + patch download for GitHub |
| 9 | Rescan diff preserving user edits | missing | 6 | Scans always full and stateless | Stable keys, user-edit wins, missing/out-of-sync flags, snapshots |
| 10 | Source navigation from a visual element | dashboard scan evidence only | 3 | No file endpoint or code viewer | Add confined source endpoint + code panel with GitHub link |
| 11 | Multi-solution code intelligence | `decision.py` | 3 | One A* best path only | Add `solutions` with trade-offs; expose in API and UI |
| 12 | Architecture findings | missing | 6 | None | Cycles, hotspots, large files, env drift, client secret risk |
| 13 | Continuous change-aware indexing | missing | 6 | Refresh fetches whole repo | Card-level incremental sync now; file-fetch caching later |
| 14 | Inline suggestions (ghost text) | extension hint only | 3 | Quick Fix + hover exist | Not in this pass; see dev plan |
| 15 | Standalone extension / shared TS rules core | extension uses local engine | 3 | Needs desktop engine | Not in this pass; see dev plan |
| 16 | GitHub write (branch/PR) | missing | 6 | Read-only OAuth token use | Not in this pass (user chose local apply first) |
| 17 | Background jobs / queue / cancellation | missing | 6 | Scans run in request | Not in this pass; document |
| 18 | Hosted Postgres/RLS wiring | schema exists, API uses it when URL set | 2 | Local Postgres tests only; no hosted project | Keep schema compatible; add tables to Postgres DDL |
| 19 | AI assistant with diff preview | desktop + `/assistant` | 3 | Provider needed for live test | Reuse provider resolution for implementation proposals; no key = no fake code |
| 20 | Billing / teams / audit events | missing | 6 | Out of scope | Not in this pass |
| 21 | Signed installers / auto-update | workflow exists | 2 | Certificates missing | Not in this pass |

### Status after this pass (December 19, 2026)

- #2, #3, #4, #5, #6, #10, #12: implemented and tested with a real repository scan and browser check. Boards generate from real facts; data model appears only when SQL tables exist.
- #7, #8, #9: implemented. GitHub maps get a patch download; desktop local folders in local mode get apply with backup, syntax checks where supported, written-content check, rollback, and permission/newline preservation (backend tests). Rescan does card-level sync and keeps user edits.
- Review pass (December 19, 2026): local workspace creation now requires the desktop local token; `.env` values and key files are kept out of source reads, proposal context and graph text; applied cards and links leave the pending set; post-apply map refresh errors return a warning; dead helpers and placeholder tests were removed.
- Desktop and browser access (December 19, 2026): the desktop app opens the visual map for a scanned folder in an app window (`map:open`, loopback web server, sandboxed map preload). The map window has an "Open in browser" action that starts a one-time local session. Browser dashboard maps for GitHub scans are unchanged.
- Map review and saved maps (December 20, 2026): the welcome screen lists saved local maps from the engine database, so users can reopen maps after a restart. The list refreshes on focus and when the map window closes. Deleting a map removes its entry. Opening a saved map starts the engine first, so the map window always gets its token. A rejected local browser token shows "The map session ended" instead of the hosted sign-in. The local delete prompt now names the folder.
- #11: implemented. Solutions with trade-offs are returned by the scan detail API and demo endpoint, and shown in the web dashboard and browser demo.
- #13: partially implemented. Rescan diffs cards and connectors without losing user edits, but still downloads repository source again.
- #1, #14, #15, #16, #17, #18, #19, #20, #21: unchanged or external. #18 passed on a throwaway local PostgreSQL server (schema v3 + workspace store); no hosted Supabase project is connected. #19 reuses AI provider resolution for implementation proposals and returns `needs_ai` when no key exists.

## 3. Decisions for this pass (founder answers)

- First milestone: repository graph + visual workspace first.
- Surface: web dashboard first.
- Design: Codle dark green identity plus the Resend spacing/radius/type discipline.
- Code changes from the canvas: proposal, then local apply only after approval.

## 4. Work checklist

### Phase A — Repository graph and visual workspace backend

- [x] A1. Write `backend/app/repo_graph.py`: files, imports, exports, routes, env names, services, SQL tables/FKs, findings, architecture issues, graph hash.
- [x] A2. Add persistent tables: `repo_graphs`, `workspaces`, `workspace_snapshots`, `workspace_proposals` to SQLite schema in `store.py` and PostgreSQL DDL in `schema_postgres.py` (SCHEMA_VERSION 3).
- [x] A3. Write `backend/app/workspace.py` and `backend/app/workspace_proposals.py`: workspace document builder (up to six generated boards; data model appears when SQL tables exist), edit validation, rescan diff, proposals, impact analysis, local apply with backup/check/rollback.
- [x] A4. Add `backend/app/routers/workspaces.py`: list, create from scan, create local, get, update with optimistic version, delete, rescan, proposals, patch, apply, source.
- [x] A5. Integrate graph build + store into GitHub scan (API and archive paths). Add `graph_available` to scan detail.
- [x] A6. Add models for workspace requests and solution options.
- [x] A7. Write `backend/test_workspace_backend.py` covering graph, boards, persistence, owner isolation, edit conflicts, rescan, proposals, pending clearing, local apply, permission/CRLF preservation, rollback, secret path hiding and source path safety.
- [x] A8. Add the test to CI.

### Phase B — Deep code intelligence

- [x] B1. Add `SolutionOption` / `solutions` to findings and trade-offs per top rule in `decision.py`.
- [x] B2. Show solutions and impact context in the dashboard scan detail and browser demo where space allows (demo endpoint returns solutions; UI renders the compare list when options exist).
- [x] B3. Add architecture issue tests (import cycle and env drift assertions in `test_workspace_backend.py`).

### Phase C — Web visual workspace

- [x] C1. Add `/workspaces/:workspaceId` route and API client.
- [x] C2. Build canvas: pan, zoom, board tabs, columns, cards, SVG connectors, drag and drop, add/edit/delete, protect, connect mode, undo/redo, search.
- [x] C3. Add inspector, code viewer and sync-state legend.
- [x] C4. Add proposal drawer: intent, description, impact, risks, plan, diffs, apply/download patch. Browser check covered docs diff, download patch and GitHub patch hint; local apply confirm/checkbox path is covered by backend tests.
- [x] C5. Add dashboard entry points: open map after scan, maps list, menu item.
- [x] C6. Style with Codle identity + Resend spacing rules (8px radius max, 4/8/16/24/32 spacing, hairline borders, no heavy blur in the canvas).
- [x] C7. Run lint/build and browser check with a seeded account and real workspace. Fix visible issues (tablet inspector covered the top bar; fixed by anchoring it inside the main area).

### Phase D — Continuous intelligence and docs

- [x] D1. Rescan diff summary and snapshot persistence.
- [x] D2. Update README, PRD status note, API docs, database schema doc and this checklist.
- [x] D3. Run backend test suite subset and report exact results.

### Deferred / needs external configuration

- [ ] Real GitHub consent and private repo listing (needs a GitHub account/token). Public archive scan and rescan were tested against OWASP/NodeGoat.
- [ ] AI-generated implementation diffs (needs a configured Gemini/OpenAI/local model). Without one, the API returns `needs_ai` and a plan; verified in browser.
- [ ] GitHub branch/PR creation (not chosen for this pass).
- [ ] Hosted Postgres/Supabase migration apply (needs `CODLE_DATABASE_URL` for a real project). Local PostgreSQL schema v3 upgrade and workspace store round-trip passed.
- [ ] Inline ghost-text suggestions, standalone extension, background queue, billing/teams.

Completed environment checks this pass:

- [x] Real public repository scan + rescan through the archive path (OWASP/NodeGoat, 76 files, 115 findings, graph stored).
- [x] Local PostgreSQL test server: schema version 3 upgrade, workspace/graph/snapshot/proposal round-trip, RLS deny-all, cascade delete.

## 5. Test log

| Check | Command | Result | Date |
| --- | --- | --- | --- |
| Backend compile | `cd backend && .venv/bin/python -m compileall -q app` | pass | 2026-12-19 |
| Workspace backend | `cd backend && .venv/bin/python test_workspace_backend.py` | pass: ALL WORKSPACE TESTS PASSED (includes review regression tests) | 2026-12-19 |
| Demo endpoint | `cd backend && .venv/bin/python test_demo_endpoint.py` | pass: ALL DEMO ENDPOINT TESTS PASSED | 2026-12-19 |
| Schema backend | `cd backend && .venv/bin/python test_schema_backend.py` | pass: ALL SCHEMA TESTS PASSED | 2026-12-19 |
| Local mode | `cd backend && .venv/bin/python test_local_mode.py` | pass: ALL LOCAL MODE TESTS PASSED | 2026-12-19 |
| GitHub backend | `cd backend && .venv/bin/python test_github_backend.py` | pass: ALL GITHUB BACKEND TESTS PASSED (real NodeGoat scan, 1 repo graph stored) | 2026-12-19 |
| Fix/verify | `cd backend && .venv/bin/python test_fix_verify.py` | pass | 2026-12-19 |
| Assistant | `cd backend && .venv/bin/python test_assistant.py` | pass: ALL ASSISTANT TESTS PASSED | 2026-12-19 |
| Postgres backend | `cd backend && .venv/bin/python test_postgres_backend.py` | pass: ALL POSTGRES TESTS PASSED (v3 upgrade + workspace round-trip) | 2026-12-19 |
| Production boot | `cd backend && .venv/bin/python test_production_boot.py` | pass: ALL PRODUCTION BOOT TESTS PASSED | 2026-12-19 |
| Web lint | `cd web && npm run lint` | pass: 0 errors, 0 warnings | 2026-12-19 |
| Web build | `cd web && npm run build` | pass: TypeScript and Vite build succeeded | 2026-12-19 |
| Desktop typecheck | `cd desktop && npm run typecheck` | pass | 2026-12-19 |
| Desktop build | `cd desktop && npm run build` | pass: main bundle and renderer built | 2026-12-19 |
| Desktop map main smoke | Ad hoc Node harness with a stubbed Electron window and fake local core | pass: workspace reuse/create call, SPA serving, traversal refusal, token-gated `/api` proxy, POST forwarding, one-time browser session, wrong-window refusal | 2026-12-19 |
| Desktop map window (real Electron) | Playwright launch of `desktop` with Electron 33.4.11 under Xvfb and `backend/.venv` | pass: folder scan, 4-card capability bar, map window (2 boards, 3 cards), add note + edit + autosave, rescan kept user card, Open in browser one-time key (token out of URL, 401 without token, traversal 403), close bridge, restart shows Saved maps, reopen keeps edits, delete closes the window and removes the entry, next restart stays deleted | 2026-12-20 |
| Browser check | Seeded real OWASP/NodeGoat scan map, Vite dev server + API | pass: 5 boards, canvas loaded, note add/edit, drag between columns, connect, undo/redo, autosave versions, source viewer with real lines, docs proposal + patch download, `needs_ai` implementation proposal, rescan kept user card, dashboard maps list, scan solutions, hash scroll; no console errors | 2026-12-19 |

## 6. Known limits to state honestly

- The canvas writes proposals and local changes only after approval. It never edits code on a node drag.
- GitHub-connected workspaces cannot be written from the web in this pass. They can download a unified patch; desktop local folders in local mode can apply with backup, syntax checks where supported, written-content check and rollback. Markdown files get a content check only.
- Sensitive paths (`.env*`, `.ssh`, key files such as `.pem`/`.key`/`id_rsa`) are blocked from source reads and proposal context. The local graph keeps only env variable names.
- Implementation code diffs require an AI provider. Without one, Codle returns the impact analysis, plan and a documentation diff.
- Rescan rebuilds the graph from the repository, then applies a card-level incremental diff. It does not yet avoid re-downloading unchanged repo files.
- The desktop map window was checked in a real Electron 33 session on Linux (Xvfb) with the local Python engine. Windows, macOS, packaged installers and the "Open in browser" handoff to a real system browser were not checked in this workspace; the session page link and API calls were checked with HTTP requests.
- Architecture heuristics are based on static import, route, env and SQL parsing. They can miss dynamic imports and runtime wiring.
