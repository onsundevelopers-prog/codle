# Codle V2 PRD: Repo to editable flowchart

Status: draft for planning. Version: V2.0. Date: December 17, 2026.
Owner: Product. Related docs: `docs/PRD.md`,
`docs/CODLE_PRODUCT_ARCHITECTURE.md`, `docs/DESKTOP-ARCHITECTURE.md`,
`docs/CODLE_DATABASE_SCHEMA.md`, `docs/SUPABASE-ARCHITECTURE.md`.

## Implementation status (December 19, 2026)

First pass implemented: repository graph from real scans, workspace persistence
with optimistic versions, generated boards from real data, editable web canvas
at `/workspaces/:workspaceId`, source viewer, rescan diff that keeps user edits,
proposal flow with impact analysis, risks, plan and docs diff, patch download
for GitHub maps, and local apply with confirmation, backup, syntax checks
where supported, written-content check, rollback and permission/newline
preservation. The map opens in the browser from the dashboard and in the
desktop app after a folder scan ("Visual map" or "Map this folder"); the desktop
map window has an "Open in browser" button for local maps. Multiple fix options
with trade-offs are exposed in scan detail and the browser demo.

Not in this pass: AI code diffs without a configured provider (the API returns
`needs_ai` and never invents a diff), GitHub branch or pull request creation,
background job queue, hosted Supabase migration apply, inline ghost text in
the editor, and signed installers. See `docs/CODLE_VISION_ALIGNMENT_CHECKLIST.md`
for tests, limits and external configuration.

## 1. Summary

V2 turns a repository into a visual map: a full flowchart, close to Milanote,
that Codle fills in for you. You open a repo and get ready-made boards for its
structure, data, flows and findings. Every card is editable. You can move it,
rename it, add notes and connect or remove anything you want. The map is a
thinking board for the codebase, not a static diagram.

V2 builds on what V1 already has: a local rules engine, a repo and folder
scanner, a SQL schema parser (tables, columns, foreign keys), GitHub sign-in,
findings and safe-repair previews. V1 shows a single file and what Codle can
do. V2 shows the whole project as a canvas you can change.

## 2. Problem

- Vibe coders and small teams ship repos faster than they can understand them.
  They lose track of how parts connect, what is in the database, where the
  flows go and which findings are still open.
- Diagram tools are blank pages. You must draw everything by hand and update
  it again after each change. Most maps are stale in a week.
- Code graphs are hard to read. They show every symbol, or they are hidden
  inside an IDE view that a non-specialist cannot use.
- Planning boards (Milanote, Miro, FigJam) are good for thinking but know
  nothing about the repo, the database or the code checks.

## 3. Goals

1. Open a repo and get a useful, pre-made flowchart in under one minute.
2. Make every card, column, label and connector editable by the user.
3. Keep the map tied to the code: re-scanning shows what changed and keeps
   manual edits.
4. Show the database (tables, columns, relationships) as first-class cards.
5. Put Codle findings, TODOs and notes on the same board as the code.
6. Stay local-first. No code leaves the computer unless the user chooses to
   share or connect GitHub.

### Non-goals for V2.0

- Real-time multiplayer editing and presence.
- Billing, paid templates or a template marketplace.
- A mobile app.
- Becoming a full whiteboard tool for general use.
- Editing code from the canvas. The canvas links to files; repairs still run
  in the existing tour and confirmation flow.

## 4. Users

- **Vibe coder / solo builder**: has an app that works. Needs to see where
  features live and what is broken. Will drag sticky notes and rename things.
- **Small product team**: needs one shared picture of the app for planning and
  onboarding new people.
- **Freelancer / agency**: jumps into client repos. Needs a fast map of what
  exists before changing anything.
- **Non-coding founder**: wants a clear map of the product and database without
  reading code.

## 5. Product concept

One repo becomes one **Workspace** with several **Boards**. A board is a
column layout on an endless canvas (Milanote-like): columns hold cards; cards
can be connected with arrows; cards can be notes, code references, tables,
images, links or checklists.

Codle makes the first set of boards from real repo data:

| Pre-made board | What is on it | Data source |
| --- | --- | --- |
| **Blueprint** | Apps, packages, services and folders as cards. Arrows for imports and calls between them. | File tree, import graph, package manifests |
| **Data model** | One card per database table with columns and keys. Arrows for foreign keys. Groups by schema. | Existing SQL schema parser (`schema_scans`, `schema_tables`, `schema_relationships`) |
| **User flows** | Pages, routes and API endpoints in order. Arrows from route to handler to table. | Route and handler scan (files under `pages/`, `app/`, `routes/`, `api/`) |
| **Findings** | Codle findings as color-coded cards, grouped by severity and file. Links to the code line. | Existing rules engine and `findings` |
| **Work in progress** | TODO/FIXME notes, open questions and a launch checklist. | Rules engine TODO/FIXME findings, plus user notes |
| **Environment** | Env var names (never values), external services and integrations. | `.env.example`, config files, client SDK imports |

Each pre-made board is a starting point. Users can:

- move, resize or hide cards and columns;
- edit any text, color label, icon or column name;
- add their own notes, images, links, checklists and code snippets;
- draw arrows between any two cards and write a label on the arrow;
- add boards, duplicate a board, or start a blank board from a template;
- mark cards as "keep" or "protected" so a re-scan never changes them.

### The canvas UI

- Endless board with pan (space-drag or trackpad) and zoom (10%–200%).
- Columns with a title and an accent color. Cards stack inside a column.
- Card types: Note (markdown), Code ref (file:line and snippet), Table
  (columns and keys), Finding (severity), Link, Image, Checklist, Group.
- Arrows: solid for "calls / imports", dashed for "planned / idea", labeled.
- Selection toolbar: add card, add column, connect, change color, delete.
- Undo/redo, keyboard duplicate, multi-select, alignment guides.
- Search, filter by card type, and a mini-map for large boards.
- Export: PNG and JSON. Share: read-only link (hosted, opt-in).
- "Open in editor": opens the file and line in VS Code or the system editor.

## 6. How synchronization works

- A **scan** reads the repo and produces a graph: files, symbols, imports,
  routes, tables and their relations.
- Codle turns the graph into **generated cards** with stable keys (for example
  `file:src/lib/auth.ts`, `table:users`, `route:POST /api/login`,
  `finding:<rule>:<file>:<line>`).
- A re-scan rebuilds generated cards by key:
  - new keys become new cards in the right column;
  - removed keys are marked "missing" (grayed out), not deleted at once;
  - user cards, edits to generated cards and user arrows are left alone.
- Manual edits to a generated card set an "edited" flag. Codle keeps the user's
  text and shows a small "code changed" hint when the source changes.
- Every scan saves a version snapshot, so users can compare or restore.

## 7. Functional requirements

### 7.1 Create a workspace

- From the desktop app after onboarding, from a folder, or from a GitHub repo.
- Local folder scan first. GitHub repo import is opt-in and uses the existing
  GitHub account sign-in.
- First map is ready for a small repo (up to 200 files) in under 60 seconds.

### 7.2 Auto-generated boards

- All six boards in section 5 are generated when the data exists.
- Empty boards are skipped with a note (for example "No SQL schema found").
- A simple automatic layout: columns by area, left to right; more connected
  cards sit closer.

### 7.3 Edit the board

- Create, edit, move, resize, color, duplicate and delete columns and cards.
- Add and remove connectors; edit connector label and style.
- Add notes with markdown; add checklist items; attach images and links.
- Save is automatic. History supports at least 50 undo steps per session and
  snapshots on each scan.
- Protected cards are never changed by a scan.

### 7.4 Repo changes

- "Re-scan" compares the new graph with the workspace and lists what will
  change before applying.
- User edits win by default. A user can accept a generated update per card.

### 7.5 Database view

- Tables are cards with column name, type, primary key and nullable flags.
- Foreign keys are arrows. Clicking a table shows the SQL source.
- If there is no schema, the board explains how to add one (SQL file path).

### 7.6 Findings on the canvas

- Finding cards mirror the Tour: severity, title, file:line.
- Actions: "Open in tour" and "Preview fix" open the existing flow.
- Applied fixes move the finding card to "Done" and mark it with a check.

### 7.7 Share and export

- Export PNG or JSON (full data, readable schema).
- Optional read-only web share link through the hosted Codle app. Creating a
  link uploads only the board data, never the repo.
- Revoke links at any time.

### 7.8 Surfaces

- **Desktop** (implemented): "Visual map" in the capability bar after a folder
  scan, plus "Map this folder" in the tour and clean-folder views. It opens the
  map in an app window. Saved local maps are listed on the welcome screen so
  they can be reopened after a restart. The existing tour stays as the quick
  check.
- **VS Code extension** (later in V2.x): open the map at the current file's
  card.
- **Web** (implemented): dashboard entry points and `/workspaces/:workspaceId`
  for GitHub maps, and local maps opened from the desktop in the browser.
  Shared read-only links are still later work.

## 8. Data model

Stored locally in SQLite and, for cloud shares, in PostgreSQL.

```
workspaces       id, name, root_path, repo_url, created_at, updated_at
boards           id, workspace_id, title, template, position, created_at,
                 updated_at
columns          id, board_id, title, position, color
cards            id, board_id, column_id, type, position, title, body_json,
                 source_key, generated, edited, protected, missing, color
connectors       id, board_id, from_card_id, to_card_id, label, style
snapshots        id, workspace_id, created_at, graph_hash, board_json
shares           id, workspace_id, token_hash, read_only, expires_at
```

- `body_json` holds type-specific data: markdown, code ref, table columns,
  finding id, checklist, image reference.
- `source_key` links a generated card to the scan graph.
- Hosted tables follow the existing rules: UUID keys, owner columns, foreign
  keys with cascade delete, RLS on, access only through the owner.

## 9. Non-functional requirements

- Local-first: scanning, layout and storage work offline.
- Privacy: file contents are never sent for layout. Only an explicit share or
  a Grok request sends the chosen data.
- Performance: 60 fps pan/zoom with 500 cards and 300 connectors; first board
  under 60 s for 200 files; re-scan diff under 10 s for 200 files.
- Accessibility: full keyboard editing, visible focus, reduced-motion support,
  color not used as the only signal.
- Safety: the canvas never edits code directly. Repairs use the Tour flow with
  preview, confirmation and backup.
- Same visual system as V1: landing-page palette, Geist, dark ink surfaces,
  hairline borders.

## 10. Success metrics

- Activation: 40% of desktop users who finish onboarding open the Map within
  7 days.
- Time to first value: median under 60 s from "Map this folder" to a visible
  Blueprint board.
- Customization: 50% of workspaces edit at least one card in the first week.
- Retention: 25% of workspaces return and re-scan in week 4.
- Trust: zero code uploads without an explicit share; zero silent file changes.

## 11. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Auto-layout makes messy boards | Start with simple, predictable columns; let users drag freely; never auto-rearrange after first layout. |
| Re-scans overwrite user work | Stable keys, protected cards, "user edits win", change list before apply, snapshots. |
| Big repos are slow | Cap the first map to supported source files; lazy-load cards; compute the graph in the local engine. |
| Scope creep into a general whiteboard | Keep card types small and repo-focused; ship V2.0 with the six boards. |
| Database parsing gaps | Support PostgreSQL and SQLite DDL first; show a clear note for other dialects. |
| Sharing leaks data | Share is opt-in, read-only and board-only; revoke links; no code upload. |

## 12. Five-step plan

Each step ends with a usable build and a clear check.

### Step 1 — Repo graph foundation (week 1–2)

- Add a graph builder in `packages/codle-core` and the local engine: files,
  imports, exported symbols, routes, env names, SQL tables and foreign keys.
- Define the canvas document schema (boards, columns, cards, connectors) with
  JSON validation and stable source keys.
- Add SQLite tables in the local core and map hosted Postgres tables.
- **Done when**: three sample repos (Python, Next.js, SQL) produce a graph and
  a valid canvas JSON; tests cover keys and schema.

### Step 2 — Auto-generated flowchart (week 3–4)

- Build the canvas renderer in `desktop/src` (pan, zoom, columns, cards,
  connectors, mini-map) with the V1 visual system.
- Add layout and the six generators: Blueprint, Data model, User flows,
  Findings, Work in progress, Environment.
- Add the "Map this folder" entry from the Tour and Welcome.
- **Done when**: opening `samples/` and a real repo shows all boards in under
  60 s; 500-card board holds 60 fps.

### Step 3 — Editing like Milanote (week 5–7)

- Edit cards, columns, connectors; add notes, checklists, links and images.
- Undo/redo, multi-select, duplicate, colors, protect card, mark done.
- Auto-save to SQLite, snapshots, PNG and JSON export.
- **Done when**: a user can start from a generated board, restructure it,
  reload the app and see the same board; export re-imports without loss.

### Step 4 — Repo sync, GitHub and sharing (week 8–10)

- Re-scan with diff list: new, missing, changed; user edits win; protected
  cards stay.
- GitHub repo import through the account service; read-only web share on the
  hosted app behind sign-in with RLS.
- Optional Grok help: rename columns, suggest groups, explain a card. Off by
  default.
- **Done when**: a repo change updates the board without losing manual edits;
  a share link opens read-only on the web and can be revoked.

### Step 5 — Polish, beta and launch (week 11–12)

- Templates for common stacks, keyboard shortcuts, empty and error states,
  accessibility pass, performance tuning on large boards.
- Private beta with 20–50 users; fix the top issues; measure the metrics in
  section 10.
- Update onboarding, docs, pricing gate and the landing page; ship V2.0.
- **Done when**: beta feedback is addressed, metrics are recorded, Windows and
  macOS builds are signed, and V2.0 is available to users.

## 13. Open questions

- Should a workspace live inside one repo folder, or can one workspace cover
  several repos?
- How much of the map should be shared with the VS Code extension in V2.0?
- Do we charge for number of boards or for cloud shares?
- Which SQL dialects must work on day one? (Proposal: PostgreSQL and SQLite.)
