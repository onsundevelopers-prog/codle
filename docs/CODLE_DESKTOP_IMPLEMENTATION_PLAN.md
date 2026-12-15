# Codle Desktop — implementation plan

**Date:** 14 December 2026
**Scope:** a standalone Windows-first desktop app that works with VS Code without an extension
**Status:** implemented; this document is the pre-implementation audit. See [DESKTOP-ACCEPTANCE.md](DESKTOP-ACCEPTANCE.md) for the checks that passed and the Windows/VS Code checks that remain blocked.

## 1. What this plan is based on

> **Implementation note (14 December 2026):** `desktop/` now exists and is implemented. The table below records the state at planning time; `cli/` and `packages/codle-core/` are still absent.

I inspected the repository on this branch. The README describes `desktop/`, `cli/` and `packages/codle-core/`, but **those directories did not exist at planning time**. The working code was:

| Area | State | Reuse |
| --- | --- | --- |
| `backend/` | FastAPI analysis API, rules, repair, verification, AI provider, SQLite/Postgres | Reuse as the local core |
| `extension/` | Real VS Code diagnostics, Quick Fix, safe apply, repair client | Reuse the logic and safety rules, not the extension runtime |
| `web/` | Landing page and web dashboard | Reuse brand tokens and some UI patterns |
| `docs/` | Architecture, audit and status documents | Source of truth for limits |
| `desktop/` | **Missing** | Build from scratch |
| `cli/` | **Missing** | Not required for this plan |
| `packages/codle-core/` | **Missing** | Replaced by desktop core modules |

The README overstates what is present. The first documentation change after this plan is to correct it.

## 2. Environment limits in this workspace

These limits shape what can be verified here. They do not change the product design.

| Limit | Effect |
| --- | --- |
| Linux, not Windows | No clean-Windows install test, no registry, no Start Menu, no NSIS run |
| No VS Code installed | Detection and `--status` parsing must be tested with fixtures and a fake `code` executable |
| No display server or GTK libraries | Electron can be built, but a real window may not launch here |
| No Wine or `makensis` | A Windows installer cannot be produced in this VM |
| No AI API key and no Ollama | AI requests are tested with a local OpenAI-compatible stub server |
| No code-signing certificate | The installer and auto-update cannot be signed here |

The Windows acceptance tests are therefore a release gate, not a claim I can make from this machine.

## 3. Extension-free reality

VS Code has no general public local API for a separate process to read the editor buffer, cursor, selection or language-server diagnostics, or to write to the Problems panel. A desktop app cannot pretend otherwise. The supported mechanisms are:

| Capability | Supported approach | What it cannot do |
| --- | --- | --- |
| Detect VS Code | `where code`, common install paths, `code --version` | Detect a portable build with no PATH entry unless the user locates it |
| Find open workspaces | `code --status` output, parsed conservatively | Know which window has focus with certainty |
| Open a file at a line | `code --goto <file>:<line>:<column> --reuse-window` | Add an underline or Problems entry in the editor |
| Open a project | `code <folder>` | Read the editor buffer or selection |
| Watch changes | File-system watcher on authorized roots | Know unsaved editor text |
| Get JS/TS diagnostics | TypeScript compiler API in the desktop process | Get VS Code's own language-server state |
| Get Python/HTML/CSS checks | Python compile, markup checks, Codle rules | Match every VS Code extension's diagnostics |
| Show fixes | Codle's own diagnostics list, diff and approval flow | Put a Quick Fix inside VS Code |

The app will say this in Settings and in the onboarding screen. It will not draw fake editor underlines or claim to control VS Code.

## 4. Architecture

```text
┌──────────────────────────────────────────────────────────────┐
│ Codle Desktop (Electron)                                     │
│                                                              │
│  Renderer (React, sandboxed)                                │
│    Overview · Projects · Code Intelligence · Diagnostics     │
│    AI Assistant · Changes · Settings                         │
│                    │ narrow IPC                              │
│  Main process                                                │
│    Settings · Project store · Watchers · Change engine       │
│    VS Code bridge (CLI) · TypeScript diagnostics             │
│    Backend supervisor (random port + local token)            │
└──────────────────────┬───────────────────────────────────────┘
                       │ authenticated loopback HTTP
┌──────────────────────▼───────────────────────────────────────┐
│ Codle Local Core (FastAPI, existing backend)                 │
│  Rules · repair · verify · AI provider · SQLite              │
└──────────────────────────────────────────────────────────────┘
                       │ child process / supported CLI
┌──────────────────────▼───────────────────────────────────────┐
│ VS Code (no extension)                                       │
│  `code --status`, `code --goto`, `code <folder>`             │
└──────────────────────────────────────────────────────────────┘
```

The renderer never gets a filesystem handle, a backend token or an API key. It calls explicit IPC methods. The main process validates every path against an authorized project root.

## 5. Modules

| Module | Responsibility |
| --- | --- |
| `electron/main.ts` | App lifecycle, window, tray, single instance, auto-update, startup |
| `electron/preload.ts` | Narrow typed API over `contextBridge` |
| `electron/core/settings.ts` | Atomic JSON settings, safeStorage key handling |
| `electron/core/projects.ts` | Authorized roots, project records, scan orchestration |
| `electron/core/scanner.ts` | File walk, framework/language detection, dependency and import graph |
| `electron/core/vscode.ts` | Detection, `--status` parse, open at line, project open |
| `electron/core/typescript.ts` | Compiler diagnostics, line mapping, explanations, TS code fixes |
| `electron/core/jsxFix.ts` | Conservative unclosed-JSX-tag fixer, verified before use |
| `electron/core/rules.ts` | Backend rules client and diagnostic mapping |
| `electron/core/changes.ts` | Diff, backup, approval, atomic write, verify, rollback |
| `electron/core/assistant.ts` | Backend assistant client and change-proposal conversion |
| `electron/core/backend.ts` | Spawn, token, health wait, restart, stop |
| `electron/core/ipc.ts` | Typed handlers with sender and path checks |
| `src/` | React UI and styles |
| `resources/` | Packaged `codle-core` binary, not source |

## 6. Local core changes

The existing API requires a user session. A desktop app must not create a web account. Add a local mode:

- `CODLE_LOCAL_MODE=true`
- `CODLE_LOCAL_TOKEN=<64 random hex characters>`, generated per app run
- The token is accepted only as `Authorization: Bearer <token>`.
- Local mode returns a fixed local user and never touches the user database for auth.
- Production startup refuses local mode or a local token.
- The backend binds `127.0.0.1` on a random free port.
- The desktop waits for `/health/live` and then calls `/api/v1`.

Add one endpoint for the assistant:

`POST /api/v1/assistant`

Request: task (`explain`, `fix`, `refactor`, `generate`, `architecture`), language, file path, file content, selection, diagnostics, project summary, instruction.

Response: `answer`, `changes[]` with `path`, `content`, `summary`, and provider/model labels.

Rules:

- Return proposals only. Never write a file.
- Reject absolute paths, `..`, and paths outside the project root.
- At most 5 changed files and 1 MB each.
- If no provider is configured, return 503 with a clear message.
- The desktop shows a disclosure before sending code to a provider.

## 7. Diagnostics strategy

| Language | Confirmed source | Rule source | Fix source |
| --- | --- | --- | --- |
| TS/TSX/JS/JSX | TypeScript compiler API | Codle rules | TS code fixes, JSX closer, AI |
| Python | `compile()` syntax check | Codle rules | Codle repair, AI |
| HTML | Tag balance and duplicate IDs | Codle rules | Codle rule fix, AI |
| CSS/SCSS/LESS | Brace balance | Codle rules | Codle rule fix, AI |
| JSON | `JSON.parse` | — | Formatting only |

Every diagnostic carries `confidence`:

- `confirmed`: compiler or parser error.
- `high`: deterministic rule match with a tested fix.
- `suggested`: heuristic or AI proposal.

The UI labels the source and the confidence. It never shows an AI guess as a compiler error.

## 8. Change engine

1. A proposal contains the full before and after content for each file.
2. Validate every path is inside the authorized project.
3. Show a unified diff and a plain-English summary.
4. On approve, check the current file hash equals the preview's before hash.
5. Write a backup under `userData/backups/<change-id>/`.
6. Write atomically: temp file in the same directory, then rename.
7. Verify:
   - TS/JS: run the compiler and compare the error count for the project.
   - Python: `compile()`.
   - JSON: parse.
   - CSS/HTML: brace/tag balance.
8. If verification fails, restore the backups and report the error.
9. Keep a rollback record. No generated code is executed.

## 9. VS Code bridge

- Detect with `where.exe code` on Windows, `which code` elsewhere, then common paths.
- Validate with `code --version`.
- Parse `code --status` into window/folder records. If parsing fails, fall back to user-authorized projects.
- `openAt(file, line, column)` runs `code --goto <file>:<line>:<column> --reuse-window`.
- `openProject(root)` runs `code <root>`.
- Use `execFile` with an argument array, `shell: false`, a 10-second timeout, and no user-supplied flags.
- Never claim the focused workspace when more than one is open. Show a picker.

## 10. Security and privacy

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.
- No `remote` module. External navigation is denied; HTTPS links open in the system browser.
- IPC handlers validate the sender, argument types and paths.
- Only user-authorized project roots can be read or written.
- AI keys use Electron `safeStorage`. If secure storage is unavailable, the key is not saved.
- The renderer sees `hasKey`, never the key.
- The local core token stays in the main process.
- Code is sent to an AI provider only after the user presses Send, with a visible provider name.
- Uninstall removes the startup entry and app data. A running app is stopped by the installer.

## 11. Build and packaging

- Electron + Vite + React + TypeScript.
- `electron-builder` NSIS x64, one-click per-user install, Start Menu and desktop shortcuts.
- `deleteAppDataOnUninstall: true`.
- `installer.nsh` deletes the Windows Run key on uninstall.
- `electron-updater` with the GitHub provider, enabled only in packaged builds.
- Windows CI on `windows-latest`: build the Python core with PyInstaller, build the app, run tests, upload the installer artifact.
- macOS and Linux targets are configured but not built in the first release.

## 12. Phases and acceptance mapping

| Phase | Work | Acceptance tests covered |
| --- | --- | --- |
| 0 | This plan; correct the README | — |
| 1 | Local core token, assistant endpoint, tests | Backend foundation for 4–13 |
| 2 | Electron shell, settings, tray, first run | 1, 2, 14, 15 |
| 3 | VS Code detection and bridge | 3, 8 |
| 4 | Project scan and intelligence | 4 |
| 5 | TypeScript/rules diagnostics | 5, 6, 7 |
| 6 | Change engine and diff UI | 9–13 |
| 7 | AI assistant and provider settings | 7, 9 |
| 8 | Installer, startup, uninstall, updates | 1, 2, 14–16 |
| 9 | Windows acceptance run | 1–16 |

Tests 1–16 can only be signed off on a real Windows machine with VS Code and a React project. This VM can verify the code paths, the core logic, the backend, the build, and the fake-CLI integration.

## 13. Test plan in this VM

- Backend: local-token auth, assistant path validation, stub provider, existing repair tests.
- Desktop core: VS Code status parser, detection with a fake `code` script, project scan, TS diagnostics on a fixture React project, JSX fix, diff/apply/rollback, stale-file refusal, path escape refusal.
- Build: renderer and main bundles.
- Electron: attempt a launch; if GTK/X is missing, record it as an environment blocker, not a pass.
- Installer: build the config and CI workflow; do not claim a Windows binary.

## 14. Open decisions

1. Whether to bundle Python or rewrite the core in TypeScript. This plan bundles the existing Python core with PyInstaller.
2. Whether to ship a signed installer in the first release. No certificate is available.
3. Whether to use a Windows service or a tray app for background work. This plan uses a tray app; it is lighter and easier to uninstall.
4. Whether AI is on by default. This plan keeps it off until a provider is configured.
5. Whether to support VS Code Insiders, Cursor and Windsurf. Detection includes them; navigation uses the same CLI contract.
