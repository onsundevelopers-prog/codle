# Codle Desktop — acceptance report

**Date:** 14 December 2026
**Build:** `desktop/` 1.0.0
**Environment:** Ubuntu 24.04, Node 24.22.1, Python 3.12.3, no display server, no GTK/NSS/X11, no VS Code, no Wine, no NSIS, no Windows host, no AI key, no local model.

The product is **not declared complete**. The code is implemented and the checks below pass, but the clean-Windows acceptance run cannot be performed in this VM.

## Automated checks that passed

| Check | Command | Result |
| --- | --- | --- |
| Renderer and main typecheck | `cd desktop && npm run typecheck` | Pass |
| Desktop tests | `cd desktop && npm test` | 26/26 pass |
| Production build | `cd desktop && npm run build` | Pass; renderer 311 kB JS, main 145 kB |
| Packaged core entry port | `cd backend && .venv/bin/python test_core_entry.py` | Pass |
| Local core token tests | `cd backend && .venv/bin/python test_local_mode.py` | Pass |
| Assistant and path validation | `cd backend && .venv/bin/python test_assistant.py` | Pass |
| Existing AI provider tests | `cd backend && .venv/bin/python test_ai_backend.py` | Pass |
| Electron launch | `node_modules/.bin/electron --version` | **Blocked**: missing `libglib-2.0`, `libgtk-3`, `libnss3`, X11 |

The desktop test suite includes a real Python core integration test: it starts uvicorn on a random loopback port with a local token, waits for `/health/live`, calls `/api/v1/analyze`, and confirms an unauthenticated request gets 401.

The React UI was also rendered at 1440×1000 in a browser with a test-only `window.codle` mock to check layout, empty states, the diagnostics detail panel, the diff view, the assistant and settings. This is a visual check only; it is not a real IPC or Electron run, and the mock is not shipped.

## Windows installer smoke test (CI)

The `Desktop Windows` workflow has a `smoke` job. It installs the NSIS artifact silently on a clean `windows-latest` runner, checks the packaged app and core, starts the core, calls `/health/live` and `/api/v1/analyze`, then uninstalls silently. It checks removal of the install folder, app data, shortcuts, the uninstall registry entry and the startup Run entry. The same test runs locally with `desktop/scripts/smoke-install.ps1` or `npm run smoke:win` after a Windows installer build.

This job has **not run yet** in this VM. It runs on a manual workflow dispatch, a `desktop-v*` tag, or a pull request that changes `desktop/`, `backend/` or the workflow file.

## Acceptance test mapping

| # | Test | Status | Evidence / blocker |
| --- | --- | --- | --- |
| 1 | Install Codle on a clean Windows computer | **BLOCKED** | The CI `smoke` job installs the NSIS package on `windows-latest`; it has not run yet. No Windows host, Wine or `makensis` in this VM. |
| 2 | Launch Codle without opening VS Code | **BLOCKED** | Electron cannot load its shared libraries here. The app does not require VS Code to start. |
| 3 | Detect an existing VS Code installation | **PARTIAL** | Detection and version parsing tested with a fake executable. No real VS Code installed. |
| 4 | Connect an actual React project | **PARTIAL** | Scanner test creates a React/TS project, detects React/TypeScript/Vite, scripts, entry points and a relative import. The real IPC path is not run without Electron. |
| 5 | Detect a deliberately introduced JSX error | **PASS** | `tests/typescript.test.ts` creates a TSX file with an unclosed `<div>` and finds TS17008. |
| 6 | Identify the exact file and line | **PASS** | The same test asserts `src/App.tsx` and the diagnostic line. |
| 7 | Explain the problem accurately | **PASS (code path)** | TS17008 maps to a specific explanation and recommendation; the test asserts both are non-empty. No human accuracy review was done. |
| 8 | Navigate to the relevant line in VS Code | **PARTIAL** | `buildGotoArgs` and `--status` parsing are tested. No VS Code to receive `--goto`. |
| 9 | Generate a valid correction | **PASS** | The JSX fixer inserts the missing closing tag; the TypeScript parser verifies the result. |
| 10 | Preview the correction | **PASS** | `createChange` produces a unified diff; the test asserts the added line. |
| 11 | Approve the correction | **PASS** | `applyChange` writes only after the stale-file check; the test approves a pending change. |
| 12 | Verify the actual file was modified | **PASS** | The apply test reads the file and asserts the new content. |
| 13 | Run the relevant project checks | **PASS** | `tests/checks.test.ts` runs a real `npm run check` script and captures pass/fail output. |
| 14 | Restart and verify settings/connections persist | **PARTIAL** | Change history reload is tested. Settings use an atomic JSON file, but `safeStorage` needs Electron/Windows; the full restart path is not run. |
| 15 | Close Codle and verify background behavior | **BLOCKED** | Tray, close-to-tray, watchers and startup toggle are implemented; no Electron runtime here. |
| 16 | Uninstall and verify services/integrations are removed | **BLOCKED** | The CI `smoke` job uninstalls and checks the app folder, app data, shortcuts, uninstall entry and Run key; it has not run yet. |

## What a Windows acceptance run must do

1. Build `codle-core.exe` with PyInstaller and copy it to `desktop/resources/backend/`.
2. Run `npm ci`, `npm test`, `npm run build`, `npm run dist:win` on Windows.
3. Install `Codle-Setup-1.0.0.exe` on a clean Windows VM.
4. Launch Codle with VS Code closed. Confirm the window opens and the core reaches `ready`.
5. Open a React project in VS Code. Confirm Codle detects VS Code, lists the workspace, and connects the folder.
6. Add a deliberate JSX error, rescan, and confirm file/line/column, explanation, confidence and fix.
7. Click Open at line and confirm VS Code opens the file at the line.
8. Prepare the fix, inspect the diff, approve it, and confirm the file changed.
9. Run the project's `lint` or `build` script from Changes.
10. Restart Codle and confirm the project, settings, change history and last diagnostics remain.
11. Close the window with background monitoring on; confirm the tray remains and a file change triggers a new scan. Turn it off and confirm the app quits.
12. Uninstall from Windows Settings; confirm the app folder, `%APPDATA%\Codle`, the Start Menu shortcut and the Run key are gone.

## Security checks already exercised

- Local token required for analyze and assistant; wrong token returns 401.
- Local mode refused when `CODLE_ENV=production`.
- Assistant rejects absolute paths, drive letters and `..`; only a safe relative path survives.
- Assistant returns 503 when no provider is configured and 502 for invalid model JSON.
- Change engine rejects paths outside the project, stale files, and restores backups when verification fails.
- Renderer has no Node integration, no backend token, and no direct filesystem access.

## Known limits

- No code signing certificate: Windows SmartScreen will warn, and auto-update is unsigned.
- No real AI key or local model: live model quality is unverified. The provider path is tested with a stub.
- VS Code's Problems panel, cursor, selection and unsaved buffer are not available without an extension. Codle shows its own diagnostics and opens files at lines.
- The installer is configured for x64 only.
- macOS and Linux targets are configured but not built or tested.
