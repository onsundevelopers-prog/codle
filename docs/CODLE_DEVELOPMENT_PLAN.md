# Codle Development Plan

Status: active plan. Date: December 17, 2026. Owner: founder.
Companion plan: `docs/CODLE_MARKETING_PLAN.md`.
Related docs: `docs/DESKTOP-ARCHITECTURE.md`, `docs/CODLE_VSCODE_EXTENSION.md`,
`docs/CODLE_TESTING_STRATEGY.md`, `docs/VSCODE-EXTENSION-ROADMAP.md`.

## 1. Outcome

"Complete" for this round means:

1. A fast editor extension that works in VS Code and Cursor **without** the
   desktop app open.
2. A browser demo that runs the rules **in the browser**, instantly and
   privately.
3. One shared rules engine for the extension, the desktop app and the web
   demo, with Python still serving the hosted API and optional AI.
4. Signed Windows and notarized macOS builds with a clean install.
5. Activation measurement and feedback so the marketing plan can count real
   users.
6. A Pro-ready foundation after activation is proven (billing comes later).

Target: the marketing plan's 90-day goal, the first 100 activated users, with
the extension's first findings under 300 ms when warm and under 2–3 seconds
from cold.

## 2. What research found

Five agents (three web researchers and two local engineering reviewers)
reported on December 17, 2026. The engineering numbers were measured on Linux
with Python 3.12.3 and `backend/.venv`, using a loopback uvicorn/TestClient.
They were **not** measured inside a real editor or from a packaged PyInstaller
binary.

### 2.1 The rules engine is fast

| Measurement | Result |
| --- | --- |
| Engine cold start (spawn to first `/health/live` 200, dev venv) | 769–824 ms (three runs) |
| `POST /api/v1/analyze`, `samples/buggy_example.py` (6 issues) | 4.7–10.6 ms first call |
| Same file, changed content | median 1.2–1.8 ms |
| Cached content | 0.5–1.9 ms over HTTP |
| `run_rules` in process, sample | 0.36–0.39 ms |
| `run_rules`, 50 KB `DashboardPage.tsx` | 36 ms (17 issues) |
| `run_rules`, 5,001 lines / 198 KB | 142 ms |
| `run_rules`, worst case 20,001 lines / 6,000 issues | 946 ms, 4.7 MB response |
| `POST /api/v1/analyze/verify` | 0.8–1.0 ms |
| `POST /api/v1/analyze/repair` (no AI keys) | 47.9 ms first call |
| 8 files over HTTP: sequential vs parallel | 22 ms vs 12 ms (uncached) |
| Import `app.analysis.rules` + service | 278 ms |

Packaged `codle-core` startup was **not measured**. It is a PyInstaller
one-file executable with `console=False`; one-file extraction usually adds
time. Measure it on the signed-build runner before making cold-start promises.

### 2.2 The slowness is in the lifecycle and the client

The extension does not feel slow because the rules are slow. It feels slow
because of what happens around them:

| # | Cause | Evidence |
| --- | --- | --- |
| 1 | **Desktop dependency with no auto-start.** The extension only reads `desktop-engine.json`. When the desktop app is closed, it returns nothing. | `extension/src/localEngine.ts`, `extension/src/extension.ts` connect logic; desktop stops the engine on quit (`desktop/electron/main.cjs`) |
| 2 | **4-second reconnect poll.** After the desktop starts, the extension can wait up to 4 s to notice. | `extension/src/extension.ts` (`setInterval` reconnect timer, 4000 ms) |
| 3 | **400 ms debounce on file open.** Opening a file uses the same debounce as typing. | `extension/src/extension.ts` (~lines 294–310, 331–350), `extension/package.json` (`codle.debounceMs`, 400) |
| 4 | **Analyze-all storm on connect.** Every open text document is analyzed at once with no queue or priority. | `extension/src/extension.ts` (~lines 114–120) |
| 5 | **Apply Fix waits at least 900 ms.** Fixed sleep for diagnostics, plus a typewriter animation of up to ~480 ms, plus a full re-analysis. | `extension/src/safeApply.ts` (~lines 45–48, 95–126, 220); `extension/src/extension.ts` (~lines 87–99, 495–524) |
| 6 | **Sequential workspace scan.** Up to 100 files opened one by one with `openTextDocument` then HTTP. The desktop scanner already uses 4 workers and a cap of 500 files. | `extension/src/extension.ts` (~lines 219, 243–258); `packages/codle-core/src/scan.ts` (~lines 132–142) |
| 7 | **Long timeouts and no cancellation.** Analyze timeout 45 s; the client retries once on a network error, so a stuck engine can hang for up to 90 s. Old in-flight requests are not aborted. | `extension/src/api.ts` (~lines 29–32, 52, 110); `extension/src/diagnostics.ts` (~lines 304–327) |
| 8 | **Local mode shares the hosted rate limit.** Default 600 analyze requests per hour per IP/user; heavy edit sessions can get 429s. | `backend/app/routers/analyze.py` (`check_analyze_limits`), `backend/app/config.py` (~line 51) |
| 9 | **Decoration churn.** Every refresh clears and redraws many decoration types; timers tick every 110–160 ms during loading; each lookup scans and sorts all issues. | `extension/src/diagnostics.ts` (~lines 15–20, 92–144, 216–223, 238–242, 425–470) |
| 10 | **Reconnect clears results.** A 401 or network error clears the document's findings, so a desktop restart blanks underlines until the next connection. | `extension/src/extension.ts` (~lines 186–201) |

Note: the extension has since been updated in this repo to clear underlines
and store on disconnect, and to share the in-flight connect attempt. The
lifecycle causes above still stand.

### 2.3 Rules portability

- **30 regex rules** in `RULES` (`backend/app/analysis/rules.py`, ~line 27),
  all pure `re` patterns with string/regex fixes and metadata.
- **7 code heuristics** in `run_rules` (~lines 510–703): KPI clutter, button
  clutter, shadow overuse, radius overuse, gradient overuse, color zoo and
  deep nesting. Total **37 rule ids**.
- **No AST is used for detection.** Every rule runs on every language;
  language only changes fix text, comment syntax and CSS full-line handling
  (~lines 425–507).
- Supported extensions: `.py, .js, .jsx, .ts, .tsx, .css, .scss, .less, .html,
  .htm, .json`.
- Fix coverage: 3 regex replacements, 16 generators (`fixes.py`, ~line 213),
  2 special cases, 9 comment-only fallbacks. Heuristic fixes are mostly
  `FIXME(codle)` annotations, not semantic repairs.
- Decision engine: static action table + A* priority plan (`decision.py`,
  ~lines 36–157). Small and portable.
- **The only Python-only piece is syntax verification:** `ast.parse` for
  Python in `fix_verify.py` (~lines 38, 143). JS/TS/CSS verification is
  already bracket- and CSS-based and ports easily.

Porting estimate from the engineering review: **4–7 days** for one engineer
including golden tests against Python output; **1–2 days** for a browser-demo
subset.

### 2.4 Verdict on the engine question

The founder said yes to a faster engine if the research supports it. The
research says: **the Python engine is already fast; replacing it is worth it
for dependency removal and one rule source, not for per-file speed.**

Recommended architecture:

- **Shared TypeScript rules core** used in-process by the extension, the
  desktop app and the browser demo. This removes the Python process, the
  Electron app and HTTP from the editor loop. It makes the extension
  standalone, makes the demo instant and offline, and gives one rule table.
- **Keep the Python backend** for hosted repository scans, GitHub sign-in,
  SQL schema parsing, AI explanations and optional repair. Keep the local
  Python engine as an optional sidecar for advanced repair and logic that
  depends on it.
- **Do not start with a full rewrite.** Do Phase 1 quick wins first (high
  impact, low risk), then port the rules with a parity test suite.

### 2.5 Inline suggestions in VS Code and Cursor

Already present today: underlines, Problems entries, hover with Accept and
Decline, and Quick Fix (`CodeActionProvider`).

What can be added:

- **Reliable in both editors:** Quick Fix (mark `isPreferred`), hover preview,
  a "Fix all in file" code action, and optional inlay hints or CodeLens that
  show a fix affordance at the line.
- **Optional ghost text in VS Code:** `InlineCompletionItemProvider` with an
  `InlineCompletionItem` and a command that runs after insertion. Do **not**
  point that command at `codle.applyFix` (it would apply twice). Add
  `codle.confirmInlineFix` that verifies, rolls back on failure and dismisses
  the issue.
- **Cursor caution:** Cursor's own Tab model can override or conflict with
  third-party inline completions. There is no stable public API to plug into
  Cursor's native Tab flow. Ship Quick Fix and hover as the reliable path, put
  ghost text behind a setting, and test it in real Cursor before enabling it.

### 2.6 Browser demo decision

The landing page now sends demo checks to a new public endpoint,
`POST /api/v1/analyze/demo`, built in this change. It runs rules only (no AI,
no auth), caps a snippet at 500 lines or 20,000 characters, and limits each
visitor IP to 60 checks per hour with `check_device_limits`. Tests are in
`backend/test_demo_endpoint.py` and CI.

Why a server endpoint now: it is fast to ship (about half a day), uses the
existing rules and gives real results today. Its downsides: serverless cold
starts on the first request after idle, and the in-memory limiter is per
Vercel instance. The shared TypeScript core in Phase 2 fixes both: the demo
runs in the browser, uploads nothing, and needs no server.

## 3. Target architecture

```
                    ┌─────────────────────────────────────────┐
                    │        packages/codle-core (TS)         │
                    │  rules · fixes · verify · decision      │
                    │  scan · repair helpers · types          │
                    └────────────┬────────────┬───────────────┘
                                 │            │
             ┌───────────────────┘            └──────────────────┐
             ▼                                                   ▼
   ┌──────────────────┐   ┌──────────────────┐   ┌─────────────────────┐
   │ VS Code / Cursor │   │  Desktop app     │   │  Web landing demo   │
   │ extension        │   │  (Electron)      │   │  (in-browser)       │
   │ in-process rules │   │ in-process rules │   │ in-process rules    │
   └────────┬─────────┘   └────────┬─────────┘   └─────────────────────┘
            │ optional             │ optional
            ▼                      ▼
   ┌─────────────────────────────────────────┐
   │ Python backend (hosted + local engine)  │
   │ GitHub scans · SQL schema · AI · repair │
   │ optional deep verify for Python fixes   │
   └─────────────────────────────────────────┘
```

Rules:

- One canonical rule table. The Python backend keeps its own copy only while
  hosted scans need it; CI runs a parity test between Python and TypeScript
  output on a golden corpus.
- No unverified writes. JS/TS/CSS/HTML/JSON keep the bracket/CSS checks in
  TypeScript. For Python, add a syntax check that works without the desktop
  app: prefer `web-tree-sitter` + `tree-sitter-python` (WASM, lazy-loaded) in
  the extension and desktop; keep the Python `ast.parse` verify path when the
  local engine is available. A small spike must confirm the parser size and
  accuracy before Phase 3. Until it is ready, Python fixes in standalone mode
  use the available verification path or show "verify with the desktop app".
- Rollback stays: backup, atomic write, verify, restore on failure.
- The desktop engine discovery file (`desktop-engine.json`) stays for the
  optional Python engine features. The extension no longer requires it.
- Local token path keeps loopback-only access and per-run tokens. When the
  extension or desktop auto-starts an engine, it must bind to loopback with a
  fresh token and never enable `CODLE_ALLOW_DEV_ANALYZE`.

## 4. Roadmap

Estimates assume the founder works several days a week (about 20–28 hours).
The order matches the marketing plan's 13 weeks.

### Phase 0 — Landing conversion and browser demo (done, December 17, 2026)

Delivered in this change:

- Landing page rework with the same look: hero CTA to demo, live demo,
  three surfaces, limits, steps, plans, install steps, FAQ, OS-aware download
  menu, new metadata, `pricing.md` and `llms.txt`.
- New `LiveDemo` component: auto-runs the Python sample; TypeScript sample;
  edit or paste code; language picker; loading, error and stale states; results
  with severity, rule id, file:line, why it matters, what to do and fix
  preview; post-result CTA to install; privacy and limit notes.
- Public demo endpoint `POST /api/v1/analyze/demo`, rules only, rate-limited,
  with `DemoAnalyzeRequest`, tests in `backend/test_demo_endpoint.py`, and a CI
  step.
- Assets: `web/public/desktop-tour.png`, `web/public/dashboard-schema.png`.

Verified: backend demo tests (9 checks) pass; web lint and build pass; in the
browser the sample returned 6 findings, the TypeScript sample 6, a pasted
snippet 1 finding, fix preview opened, Download menu showed the OS label and
all 6 artifacts, and the hero CTA scrolled to the demo. A real production
deploy of these changes is still needed.

Remaining for this phase: deploy the web and backend changes together, then
check the live demo from a clean browser session and with the network throttled.

### Phase 1 — Extension fast path and activation loop (week 1, 3–5 days)

Goal: remove every fixed wait and make the extension usable even before the
shared core lands. This is mostly low-risk client work.

| Task | Files | Change | Acceptance |
| --- | --- | --- | --- |
| 1.1 Immediate first analysis | `extension/src/extension.ts` | Analyze the active visible document immediately on open/activation; use a 150 ms debounce only for typing; abort stale requests with `AbortController`. | Warm engine: open/activate → diagnostics under 300 ms; edit → underline p50 under 250 ms. |
| 1.2 Priority queue | `extension/src/extension.ts` | On connect, analyze the active editor first, then visible editors, then other open documents, with a small concurrency cap (2–3). Do not analyze all tabs at once. | Active file never queues behind hidden tabs. |
| 1.3 Apply Fix wait | `extension/src/safeApply.ts`, `extension/src/extension.ts` | Replace the fixed 900 ms wait with `onDidChangeDiagnostics` plus a ~150 ms settle and a ~500 ms cap. Remove or shorten the typewriter animation. Drop the redundant full re-analysis after apply if the edit event already schedules one. | Apply feedback under 400 ms; rollback still runs on a failed syntax check. |
| 1.4 Workspace scan | `extension/src/extension.ts` | Read files through `workspace.fs` instead of opening each document; run 4–6 workers; report progress as files finish; cancel cleanly. Consider a batch analyze endpoint later. | 100-file scan under 2 s when warm; no editor document flood. |
| 1.5 Timeouts and retry | `extension/src/api.ts`, `extension/src/extension.ts` | Shorten analyze timeout from 45 s to ~15 s; retry once only on 401 or a known restart/network error; do not retry a timeout. | No 90-second hangs. |
| 1.6 Local rate limit | `backend/app/routers/analyze.py`, `backend/app/config.py` | Skip the per-user request cap for the loopback local-token path; keep hosted limits. Add a test. | Local edit storms never get 429; hosted limits unchanged. |
| 1.7 Reconnect | `extension/src/extension.ts`, `extension/src/localEngine.ts` | Watch the config directory for `desktop-engine.json` (`fs.watch`) and retry every 500 ms–1 s while disconnected instead of 4 s. Optionally start the desktop app in a background engine-only mode with an explicit opt-in setting. | Reconnect under 500 ms after the engine file appears; works with no manual action. |
| 1.8 Render cost | `extension/src/diagnostics.ts` | Index issues by URI; update only changed decoration types; reduce shimmer/rainbow timer work; keep loading shimmer short-lived. | No visible change on sample; lower CPU on large files. |
| 1.9 Activation events and feedback | desktop and extension | Add opt-in events from the marketing plan (`first_scan_source`, `findings_shown`, `fix_applied`, `scan_feedback`) with no code or paths; add the post-scan "Found real issues / Nothing useful / Didn't work" button in the desktop app. | First 100 activations can be counted; user can turn events off. |
| 1.10 Tests | extension tests | Harness tests for debounce/cancel/priority, Apply Fix wait, scan concurrency; host test with timing assertions. | Budgets enforced in CI. |

Phase 1 target numbers (from the engineering review):

- warm engine, file open → diagnostics: **< 300 ms**;
- edit → underline p50: **< 250 ms**;
- reconnect after engine file appears: **< 500 ms**;
- Apply Fix feedback: **< 400 ms**;
- 100-file scan warm: **< 2 s**;
- no 90-second hang; local mode never hits the hosted rate limit.

### Phase 2 — Shared TypeScript rules core (weeks 2–3, 4–7 days)

Goal: one rule engine for the extension, the desktop renderer and the browser
demo. The extension stops needing the desktop app for rule findings.

| Task | Change | Acceptance |
| --- | --- | --- |
| 2.1 Rule package | Add `packages/codle-core/src/rules/` (or a new package): 30 regex rules, 7 heuristics, fix generators, A* decision, bracket/CSS verify. Export a typed `analyzeSnippet(text, language)` and `previewFix`. | Public API covered by unit tests. |
| 2.2 Golden parity suite | Fixtures per rule (positive, negative, fix), plus `samples/*`, `DashboardPage.tsx` and CSS/JSX cases. Compare Python `run_rules` output with the TypeScript engine after normalizing ids and timestamps. Run in CI. | 100% parity on the corpus before switching any surface. |
| 2.3 Extension integration | Bundle the core into the extension (esbuild). Keep hover, Quick Fix, Problems and decorations. Use the shared core directly; use the local HTTP engine only for optional verify/repair/AI when available. | Extension analyzes with the desktop app closed; first diagnostics under 100 ms after activation; VS Code host test passes with no desktop app running. |
| 2.4 Python syntax verify | Spike tree-sitter-python WASM (`web-tree-sitter`) lazy-loaded for Python fixes; keep Python `ast.parse` when local engine is present. Fallback: refuse auto-apply for Python if no verifier is loaded (never write unverified). | Fix apply still verifies and rolls back; bundle size measured (target < 1.5 MB lazy). |
| 2.5 Browser demo | Replace the demo's server call with the bundled core (worker or main thread if fast enough). Keep `/api/v1/analyze/demo` as a fallback and for older clients. Update demo privacy copy to "runs in your browser; nothing is uploaded" and remove the server wake-up copy. | Demo works offline; pasted code never leaves the browser; sample runs in < 50 ms. |
| 2.6 Desktop alignment | Desktop renderer or main uses the same core for rule findings; keep the Python engine for optional AI/repair. | Same findings in desktop and extension for the same file. |
| 2.7 Tests | Golden parity in CI; host test with desktop closed; web demo test with the core; bundle size check. | All pass. |

Risks: regex differences between Python and JavaScript (inline `(?i)` becomes
the `i` flag; `\U` and unicode ranges need the `u` flag; case folding differs);
UUID ids are non-deterministic (normalize before comparing). Keep a single
rule definition source or generate metadata from it so the two engines cannot
drift.

### Phase 3 — Standalone extension, listings and inline suggestions (week 4, 3–5 days)

| Task | Change | Acceptance |
| --- | --- | --- |
| 3.1 Remove desktop requirement | Extension no longer calls `LocalEngine` for rule analysis; it only uses the local HTTP engine when present for optional repair/verify/AI. Keep `desktop-engine.json` support for those extras. | Install VSIX on a clean machine with no desktop app: open a file, see findings, apply a safe fix. |
| 3.2 Inline fix UX | Make Quick Fix preferred; hover preview; "Fix all in file" action; optional `codle.inlineFix.ghostText` setting with `InlineCompletionItemProvider` and `codle.confirmInlineFix` (verify, rollback on failure, dismiss). | Works in VS Code host test; ghost text off by default until Cursor test passes. |
| 3.3 Marketplace listings | Claim VS Code Marketplace publisher and Open VSX namespace. Display name "Codle — Local Code Review & Safe Fixes"; description with code review, local, offline, VS Code, Cursor, safe fix; category Linters; icon, README, LICENSE, screenshots, changelog. Publish both. | Extension installs from both listings; links on the landing page point there. |
| 3.4 Cursor test | Manual checklist on real Cursor: install from Open VSX or VSIX; hover; Quick Fix; ghost text on/off; Tab does not conflict. | Checklist in `docs/CODLE_VSCODE_EXTENSION.md`; any Cursor-only bug fixed or documented. |
| 3.5 Packaging | Bump version; build VSIX; update `web/public/downloads` or Blob; update SHA-256 checksums. | Checksums match; landing link works. |

### Phase 4 — Signed, notarized installers (weeks 1–5, parallel; needs accounts)

Signing paperwork can take days, so start in week 1 even though the work lands
in week 5 or later. The workflow already exists:
`.github/workflows/release-signed-desktop.yml`.

| Task | Change | Acceptance |
| --- | --- | --- |
| 4.1 Credentials | Windows code-signing certificate (OV or Azure Trusted Signing) and Apple Developer account. Store secrets in GitHub only: `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`, `MAC_CSC_LINK`, `MAC_CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`. Never commit a key. | Workflow "Check signing secrets" steps pass. |
| 4.2 Local engine binary | Run the PyInstaller step on the signed-build runner; measure packaged cold start. If one-file extraction is too slow, switch `codle-core.spec` to onedir and update the path selected by `packagedCorePath()` in `desktop/electron/main.cjs`. | Packaged engine starts under 2 s on each OS (measure and record). |
| 4.3 Build and verify | Run `signed-desktop` via `workflow_dispatch` on the default branch. Verify Authenticode signature and timestamp on Windows; `codesign --verify`, `stapler validate`, `spctl --assess` on macOS; test install on clean Windows and macOS machines. | No SmartScreen "unknown publisher" block; no Gatekeeper block; engine file present in resources; app runs on both OSes. |
| 4.4 Publish downloads | Upload zips to Vercel Blob at the same `/downloads/*` names; update `SHA256SUMS.txt`; update download menu and install section copy ("signed and notarized"). | The landing download menu and install steps no longer show unsigned instructions; checksums match. |
| 4.5 Auto-update (after signing) | Add electron-updater or equivalent signed update feed; test one update from version A to B on Windows and macOS. | Update applies and restarts; signature verified. |

### Phase 5 — Activation, onboarding and analytics (weeks 1–4, parallel)

| Task | Change | Acceptance |
| --- | --- | --- |
| 5.1 Event pipeline | Add a small first-party events endpoint or a privacy-first analytics tool. Send event name, version, OS, language and rule ids only. Never send code, paths or file names. | Events appear in the weekly scorecard; opt-out works. |
| 5.2 Landing events | Wire the events in the marketing plan section 4.3: hero click, demo run, sample/paste, fix previewed, demo CTA, download menu, platform chosen. | Can compute demo run rate and demo → download rate. |
| 5.3 Desktop onboarding | Keep the one-click "Open a file" / "Scan a folder" welcome. Make the first scan on the user's own file the default path. After the first scan, ask "Did this find a real issue?" with three buttons. If the chosen file is the sample, label it as a sample. | A new user can see findings on their own file in under 60 seconds without reading docs. |
| 5.4 Editor onboarding | After install, add a setting or walkthrough to open a file, see the status bar, and run "Codle: Scan Workspace". No account prompt. | First finding in the editor within one action. |
| 5.5 Privacy note | Publish a plain "What Codle sends" section on the site and in settings. Mention the demo server behavior today and the in-browser demo after Phase 2. | Copy matches the actual behavior. |

### Phase 6 — Pro-ready and "complete" product foundation (weeks 6–12)

Only start this after activation is at least 25–30% and there are repeat users.
Do not let it delay the extension, signing or demo.

| Priority | Feature | Why |
| --- | --- | --- |
| P1 | GitHub App: pull-request annotations and a check run; scheduled rescans | Solo devs still expect review where they open PRs. Copilot and CodeRabbit are already there. |
| P1 | Scan history and unlimited hosted repositories (Pro) | Clear, honest reason to pay $9/month. |
| P1 | More rules: secrets, dependency checks, auth/rate-limit patterns for Next.js, Supabase RLS, FastAPI/Django | Matches what indie audits actually find. |
| P1 | Baseline, suppress, inline ignore and "this is wrong" feedback | Noise is the top objection to code review tools. |
| P2 | Billing provider, checkout, entitlements for Pro at $9/month flat | Only after users say they will pay. No credits or per-scan meters. |
| P2 | CLI + pre-commit + GitHub Actions + SARIF; MCP/CLI hook for coding agents | The agent loop is where review is moving (Semgrep Guardian, Codacy Guardrails). |
| P2 | Team plan with shared rules and history ($12–15/seat, later) | Existing commercial strategy; keep it after solo traction. |
| P3 | V2 repo-to-flowchart map (`docs/PRD-V2-FLOWCHART.md`) | Separate product bet. Do not mix it into this 90-day plan. |

## 5. Testing and quality gates

Run the smallest relevant check after each change, and all of these before a
release:

| Area | Command / check | Gate |
| --- | --- | --- |
| Backend | `backend/.venv/bin/python test_demo_endpoint.py` | Public demo works without auth, limits enforced, 429 after 60 checks. |
| Backend | existing `test_schema_backend.py`, `test_ai_backend.py`, `test_github_backend.py`, `test_status_backend.py`, `test_local_mode.py`; `python -m compileall -q backend/app` | All pass. |
| Extension | `cd extension && npm test` | Harness passes. |
| Extension | `cd extension && npm run test:host` (with VS Code host; now also with the desktop app **closed** from Phase 2) | Functional steps pass; timing budgets pass. |
| Extension | Manual Cursor checklist | Install, hover, Quick Fix, inline hint, ghost text off/on. |
| Rules parity | Python vs TypeScript golden corpus in CI | 100% parity before switching a surface. |
| Desktop | `cd desktop && npm run typecheck && npm run build` | Pass. |
| Web | `cd web && npm run lint && npm run build` | Pass; demo smoke test in a browser with a sample, a paste, a fix preview, a failed request (offline) and a narrow viewport. |
| Downloads | Signed-build workflow on Windows, macOS arm64 and macOS x64 | Signature, timestamp, notarization and shell tests pass; checksums updated. |

Performance budgets to enforce in a Node script and the host test:

- `run_rules` TypeScript, 19-line sample: under 5 ms p95.
- 50 KB file: under 150 ms p95.
- 100-file workspace scan warm: under 2 s.
- Extension file open → diagnostics warm: under 300 ms (Phase 1), under
  100 ms after Phase 2.
- Edit → underline p50: under 250 ms.
- Apply Fix feedback: under 400 ms.
- No request hangs past 15 s; no 90 s retry loop.

## 6. Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Rule drift between Python and TypeScript | Different findings in hosted vs local; user trust | One canonical rule table; golden parity suite in CI; switch surfaces only after parity passes. |
| Python syntax verify gap | Auto-apply could write broken Python | Keep Python verify when the engine is present; add tree-sitter-python WASM; never auto-apply without verification. |
| Packaged engine cold start is slow | Desktop startup feels slow on Windows/macOS | Measure on signed-build runners; switch PyInstaller one-file to onedir if needed; the TS core removes engine start from the editor path. |
| Cursor ghost text conflicts with Tab | Bad editing experience | Ship Quick Fix and hover first; put ghost text behind a setting; test in real Cursor before enabling. |
| Public demo endpoint abuse or cost | Free compute drain; 429s for real users | Rate limit per IP now; max body, lines and duration; switch to in-browser core in Phase 2; keep endpoint as fallback; move limits to a shared storeif needed. |
| Serverless cold start in the demo | First visitor waits seconds | Loading copy sets expectations; in-browser core removes the wait. |
| Signing account delay | Unsigned warnings cut conversion | Start applications in week 1; keep clear install steps until signed builds ship; do not promise dates before certificates exist. |
| Extension auto-launch security | Local token or engine exposed | Loopback only; random per-run token; `desktop-engine.json` mode 0600; never enable dev bypass in production; explicit opt-in for auto-start. |
| Scope creep (billing, teams, V2 map) | 90-day goal slips | Keep Phase 6 gated on activation proof; defer V2 to its own plan. |
| Solo founder time | Missed marketing calendar | Marketing plan owns a weekly cadence; pick the product path that ships in small steps; cut short video/PH extras first. |
| Name collision with codle.io/codle.kr | Lost search traffic; trademark issue | Job-first listing titles; check trademark before paid spend; consider a domain/brand review later. |

## 7. First seven days

1. **Deploy** the landing page, demo endpoint, `pricing.md` and `llms.txt` to
   the live site; run the live demo from a clean browser and a phone.
2. **Start the certificate and Apple Developer applications** for signed
   builds (this has the longest lead time).
3. **Ship Phase 1 quick wins**: active-file-first, 150 ms typing debounce,
   Apply Fix wait, parallel scan, short timeouts, local rate limit, fast
   reconnect, watch file.
4. **Add the activation events and the post-scan feedback button** so the
   first warm users can be counted.
5. **Ask 10 warm contacts** to run Codle on their own repo (marketing week 2
   starts early if possible).
6. **Start Phase 2 parity fixtures** for the TypeScript rules core while the
   quick wins are in review.
7. **Create the weekly scorecard** and the UTM links.

## 8. References

- Internal measurements and code review: extension-speed agent and
  rules-engine agent reports, December 17, 2026 (summarized in section 2).
- VS Code extension API (inline completions): https://code.visualstudio.com/api/references/vscode-api
- VS Code inline completion sample: https://github.com/microsoft/vscode-extension-samples/blob/main/inline-completions/src/extension.ts
- Cursor extension API and extensions: https://cursor.com/docs/extension-api and https://cursor.com/help/customization/extensions
- Cursor Tab behavior: https://cursor.com/help/ai-features/tab
- Open VSX publishing: https://github.com/eclipse/openvsx/wiki/Publishing-Extensions
- Electron code signing: https://www.electronjs.org/docs/latest/tutorial/code-signing
- Marketing plan sources: `docs/CODLE_MARKETING_PLAN.md` section 10.
