# Codle Desktop

Codle Desktop is a Windows-first Electron application that scans a project folder you authorize, runs real compiler and rule checks, shows diagnostics with file/line/column, opens files in VS Code at the exact line, and prepares code changes that require a diff and your approval.

**No VS Code extension is required.** Codle uses the supported VS Code CLI (`--status`, `--goto`, opening a folder) and its own local analysis. It does not claim access to editor internals that VS Code does not expose.

## What is real

- Project scanning: file walk, language and framework detection, package.json/tsconfig/README reading, relative import graph, Git branch.
- Diagnostics: TypeScript compiler API for TS/TSX/JS/JSX, Python `compile()` syntax checks, HTML tag balance and duplicate IDs, CSS brace balance, JSON parse errors, and the existing Codle rules through the local Python core.
- VS Code detection: PATH lookup plus standard install folders, validated with `--version`; open workspaces parsed from `code --status`.
- Navigation: `code --goto <file>:<line>:<column> --reuse-window`.
- Change engine: unified diff, path confinement, stale-file check, backup, atomic write, syntax/TypeScript verification, automatic restore on failure, and rollback.
- AI assistant: Gemini, OpenAI, or a local OpenAI-compatible model. The backend returns complete-file proposals; the desktop never writes them without approval.
- Background: tray, close-to-tray when enabled, file watchers, startup toggle, auto-update configuration.
- Installer: one-click per-user NSIS setup with Start Menu/desktop shortcuts, app-data removal, and a Run-key cleanup macro.

## What is not verified here

The following are implemented but **not run** in this workspace:

- The Electron window with normal OS libraries. A real Electron 33.4.11 run was completed on 2026-12-09 under a private Xvfb display with `--no-sandbox`; see [build status](../docs/BUILD-STATUS.md). A normal desktop launch was not tested here.
- The Windows installer and uninstaller. The GitHub Actions workflow builds and smoke-tests them on Windows; no result from that workflow is recorded here.
- Real VS Code detection, `--status` output, and `--goto` navigation. Detection is tested with a fake executable and the parser with sample output.
- A real Gemini/OpenAI request or a real local model. The assistant is tested with a local OpenAI-compatible stub.
- Windows secure storage (`safeStorage`) for API keys on a real OS keychain.
- Tray, autostart, and auto-update behavior.
- Launching the Linux AppImage. The AppImage and unpacked directory built on 2026-12-15 (`npm run dist:linux`), but there is no X display here to start the window.
- macOS DMG builds.

See [the acceptance report](../docs/DESKTOP-ACCEPTANCE.md) for the exact test status.

## Requirements

- Node.js 22 or newer.
- Python 3.11+ for the local core in development.
- Windows 10/11 for the installer and the full acceptance run.
- VS Code is optional for scanning; it is required for "Open at line".

## Development

```bash
# From the repository root
cd backend
python -m venv .venv
.venv/bin/pip install -r requirements.txt

cd ../desktop
npm install
npm test
npm run typecheck
npm run build
npm run dev
```

On Windows, use `.venv\Scripts\python.exe`. The desktop looks for `python3`/`python` by default; set `CODLE_PYTHON` to the venv interpreter if needed.

`npm run dev` starts Vite on `127.0.0.1:5173` and Electron with `VITE_DEV_SERVER_URL`. The main process starts the Python backend on a random loopback port with a per-run token.

## Build

```bash
npm run build          # typecheck, renderer, main/preload bundles
npm run dist:win       # Windows NSIS installer; run on Windows
npm run dist:linux     # AppImage; not the release target
```

The Windows installer expects the packaged Python core at `resources/backend/codle-core.exe`. Build it on Windows:

```powershell
cd backend
pip install -r requirements-dev.txt
pyinstaller codle-core.spec
New-Item -ItemType Directory -Force ..\desktop\resources\backend
Copy-Item dist\codle-core.exe ..\desktop\resources\backend\codle-core.exe
cd ..\desktop
npm run dist:win
```

The GitHub Actions workflow `.github/workflows/desktop-windows.yml` does these steps and uploads the installer artifact. A second Windows job installs the artifact silently, checks that the packaged core answers `/health/live` and `/api/v1/analyze`, then uninstalls it and checks app, data, shortcut and Run-key cleanup. It does not sign the installer.

After building the installer on Windows, the same smoke test runs locally with:

```powershell
npm run smoke:win
```

## First run

1. Codle detects VS Code and shows its path and version.
2. Choose a project folder. Codle rejects the home folder and drive roots.
3. Codle scans and analyzes the folder.
4. Review diagnostics, open a line in VS Code, or prepare a fix.
5. Review the diff in Changes, then approve or reject it.

No port, token, or API path needs manual configuration. The local core is started by the app.

## Security model

- Renderer: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, no webviews.
- The renderer gets a narrow preload API. It never gets the backend token, filesystem handles, or API keys.
- IPC validates the sender and every path against an authorized project root.
- The local core binds `127.0.0.1` on a random port and requires a 64-character per-run token.
- Local mode is refused in production by the backend.
- API keys use Electron `safeStorage`; if secure storage is unavailable, Codle refuses to save the key.
- AI requests send only the selected file, project summary, and selected diagnostics. The UI states this before Send.
- Generated code is never executed. Verification compiles/parses files; project checks run only when the user presses Run check.
- Uninstall removes the app data folder and the Windows Run entry.

## VS Code limits

VS Code does not expose a general local API for a separate process to read the editor buffer, cursor, selection, or Problems panel, or to add in-editor decorations. Without an extension, Codle can:

- detect the installation and version;
- list open workspaces from `code --status`;
- open a folder;
- open a file at a line and column.

Codle shows its own diagnostics and never simulates editor activity. If you need in-editor underlines, Quick Fixes, or hover cards, that requires a VS Code extension; Codle's default experience deliberately does not.

## File map

```
desktop/
├── electron/
│   ├── main.ts              app lifecycle, tray, IPC, updates
│   ├── preload.ts           narrow contextBridge API
│   ├── app.ts               controller: projects, scans, changes, settings
│   └── core/
│       ├── backend.ts       local core supervisor
│       ├── scanner.ts       project index and import graph
│       ├── vscode.ts        detection, --status parser, --goto
│       ├── typescript.ts    compiler diagnostics and JSX fix
│       ├── python.ts        syntax checks
│       ├── markup.ts        HTML/CSS/JSON checks
│       ├── rules.ts         Codle rules client
│       ├── changes.ts       diff, backup, apply, verify, rollback
│       ├── assistant.ts     assistant request and change proposal
│       ├── checks.ts        package.json script runner
│       ├── settings.ts      atomic settings and safeStorage
│       └── watcher.ts       file watchers
├── src/                     React UI
├── tests/                   Node tests and a test-only browser mock
├── build/                   icon and NSIS include
├── resources/               tray icon and packaged core location
└── electron-builder.yml     Windows NSIS, macOS/Linux targets
```

## Tests

```bash
npm test
```

The suite covers:

- VS Code status parsing and detection with a fake executable.
- JSX closing fix and TypeScript 17008 diagnostics.
- Project scan and relative import graph.
- Diff/apply/rollback, stale-file refusal, path escape refusal, verification rollback, and change-history persistence.
- Real Python core startup with a local token, health, analyze, and unauthenticated rejection.
- Package script checks.
- Rule fixes: a fragment fix changes only its exact range, and a comment-only fallback is not offered as a fix.

The backend entry point is checked separately with `cd backend && .venv/bin/python test_core_entry.py`. It starts `codle_core.py` on a free port from `CODLE_PORT` and waits for `/health/live`.

The test-only `tests/mock-browser.js` is used for visual layout checks in a browser. It is not included in the packaged app.
