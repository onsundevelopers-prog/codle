# Desktop architecture

## Framework decision

Selected: **Electron**.

- The renderer uses React 19 and Vite.
- The shared Node core (`@codle/core`) runs in the main process.
- Filesystem access, dialogs, child processes, extension folders and OS secure
  storage are available without a second language runtime.
- Electron Builder produces NSIS installers (Windows), AppImage (Linux) and DMG
  (macOS).

Trade-off: Electron has a larger runtime than Tauri. The product already
depends on Node for scanning and repair, so one runtime model is simpler.

## Process model

- `desktop/electron/main.cjs`: Electron main process. Owns the window, local
  engine, engine share file, editor launch, dialogs, scans, repairs, extension
  discovery, settings, secrets and the GitHub device flow.
- `desktop/electron/preload.cjs`: narrow `contextBridge` API (`window.codle`).
  No `ipcRenderer`, `fs` or `child_process` reaches the page.
- `desktop/src/App.tsx`: React renderer with the onboarding state machine. No
  Node integration.
- `desktop/src/onboarding/`: `Welcome`, `Scanning`, `Tour` (with
  `CapabilityBar`, `CleanFolder`) and `Sheets` (Folder scan, VS Code
  extensions, GitHub account, Settings).
- `desktop/src/styles.css`: design system for the onboarding.
- `desktop/electron/main.bundle.cjs`: esbuild bundle of the main process plus
  `@codle/core`, built by `build-main.mjs`.

## Local engine

The hosted `/api/v1/analyze` endpoint needs a bearer token. Onboarding must
work before any sign-in, so file checks run on a local engine instead.

- `launchCore()` picks a free loopback port and a random 32-byte token.
- Development runs `backend/.venv` Python with `backend/codle_core.py`.
  Packaged builds run `process.resourcesPath/core/codle-core(.exe)`.
- Environment: `CODLE_ENV=development`, `CODLE_LOCAL_MODE=true`,
  `CODLE_LOCAL_TOKEN`, fresh `CODLE_SECRET_KEY`, `CODLE_PORT`,
  `CODLE_DB_PATH=<userData>/core.db`, `CODLE_LOCAL_AI_ENABLED=false`,
  `CODLE_ALLOW_DEV_ANALYZE=false`, empty hosted/provider keys.
- Readiness polls `/health/live` for up to 20 s. The child is killed on
  `before-quit`, on `exit`, and before a relaunch.
- `engine:health` reports whether the engine can start; Welcome shows the
  status.
- `CODLE_CORE_URL` / `CODLE_CORE_TOKEN` (development only) reuse a running core.
- The engine binary is built from `backend/codle-core.spec` by PyInstaller in
  the `signed-desktop` workflow and copied to `desktop/resources/core/`
  (`extraResources` maps it to `resources/core`). PyInstaller cannot
  cross-compile, so the macOS job runs on `macos-15` (arm64) and
  `macos-15-intel` (x64).
- GitHub sign-in still uses the hosted account service from `AppConfig`.
  There is no local GitHub OAuth.

## Desktop engine share file

- After readiness, the main process writes `desktop-engine.json` to
  `configDir()` from `@codle/core` (`~/.config/codle` on Linux,
  `~/Library/Application Support/codle` on macOS, `%APPDATA%/codle` on
  Windows; `CODLE_CONFIG_DIR` overrides it). The file has `url`, `token`, `pid`
  and `startedAt`, is written through a temp file and rename, and has mode
  0600.
- The VS Code extension reads that file to find the engine. It accepts only a
  loopback HTTP URL and sends the token as a bearer credential. It retries
  once after a 401 or network error with a fresh file read, so a desktop
  restart is picked up.
- The file is removed when the child exits, when the engine relaunches, and on
  `before-quit` / process exit. A stale file from a crashed run is removed at
  the next launch.
- The file is only written when a token exists (`CODLE_CORE_URL` reuse needs
  `CODLE_CORE_TOKEN`).

## Visual map window

- The map screen is the built web app (`web/dist` in development,
  `resources/web` in packaged builds). `extraResources` copies `../web/dist`
  to `resources/web`; the signed-desktop workflow builds the web app first.
  `npm run check:web` fails fast when `web/dist/index.html` is missing.
- `map:open` resolves the folder path, reuses a local workspace whose
  `root_path` matches, or calls `POST /api/v1/workspaces/local` with the local
  token. It then opens or reuses a `BrowserWindow` at
  `/workspaces/<workspace-id>`.
- `startMapServer()` listens on a random `127.0.0.1` port. It serves static
  files from the web build with path traversal checks and SPA fallback. It
  proxies only `/api/` paths to the local engine, and only when the request
  carries the desktop local token. Other local processes cannot use it as an
  open proxy.
- `desktop/electron/map-preload.cjs` is a narrow sandboxed bridge. It reads the
  local token once with `ipcRenderer.sendSync("web:session")` (only the map
  window can get a value), and exposes `openInBrowser` and `close`. The web
  client keeps the injected token in memory. Navigation in the map window is
  limited to the map server origin; new https windows open in the system
  browser.
- "Open in browser" creates a one-time key that expires after two minutes. The
  loopback page stores the per-run local token in `localStorage` under
  `codle.local.v1` and redirects to the map. The token never appears in the
  browser URL. Local maps hide the dashboard link because the dashboard uses
  hosted sign-in endpoints.
- Map buttons appear in the capability bar after a folder scan, in the tour
  header, and in the clean-folder actions. A single-file scan has no folder
  map until the folder is scanned.
- Saved maps come from the local engine database (`core.db` inside
  `userData`), so they persist across restarts. `maps:saved` returns local
  workspaces as `{ id, name, root, updatedAt, boards, cards }`.
- `map:open-saved` opens a saved map by workspace id. It starts the local
  engine before it loads the page, so the map window always gets a session
  token from its preload.
- The welcome screen shows a "Saved maps" list when it is not empty. The list
  refreshes on app start, when the window regains focus, and when the map
  window closes (`maps:changed`). Deleting a map closes the map window and
  removes the entry from the list.
- A rejected local browser token does not redirect to the hosted sign-in. The
  map page shows "The map session ended" and asks the user to open the map from
  the desktop app.

## Open in editor

- `editors:list` returns VS Code and/or Cursor when found in a standard install
  path or on PATH. macOS: `/Applications/<app>/Contents/Resources/app/bin/…`
  and `~/Applications/…`. Windows: `%LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe`,
  Program Files paths, `%LOCALAPPDATA%\Programs\cursor\Cursor.exe`; a `.cmd`
  shim on PATH is resolved to its parent `.exe` so no shell is needed. Linux:
  PATH plus `/usr/share/code/bin/code`, `/usr/bin`, `/usr/local/bin`,
  `/snap/bin`, `/opt`.
- `editor:open` checks that the file still exists, then spawns
  `<editor> --goto <file>:<line>:<column>` detached with `stdio: "ignore"`.
  Line and column are 1-based; the finding column is 0-based, so 1 is added.
- The Tour shows one button per available editor (or a hint when none is
  found) and a status note with the result. Spawn failures become a readable
  error in the finding card.

## Scan contract

- `@codle/core` adds `scanFile(filePath, options): Promise<FileScanResult>` in
  `packages/codle-core/src/scan.ts`. It rejects a path that is not a file, an
  unsupported extension, or a file over the size limit. It returns the file
  details, the full source and the findings.
- IPC `file:scan` maps to `scanFile` through the engine client.
- IPC `project:scan` maps to `scanProject` and streams `scan:progress`.
- `repair:preview`, `repair:confirm` and `repair:apply` keep the existing
  safety rules: path inside the selected root, verified preview, matching
  original hash, backup, syntax check.

## Onboarding state machine

```
welcome ──choose file──▶ scanning(file) ──ok──▶ tour
   │                         │                   │
   │                         └──error──▶ error ◀┘ (file opened from folder scan)
   └──choose folder──▶ scanning(folder) ──ok──▶ tour | clean-folder
```

- Sheets (`project`, `extensions`, `github`, `settings`) render over any phase
  that has findings; `Esc` or the backdrop closes them.
- `Cmd/Ctrl+O` opens the file picker unless a sheet is open.
- A file scan has a 900 ms minimum so the scanning view is readable; folder
  scans show real progress and can be cancelled.
- After apply, the renderer re-scans the file. If that fails, a `Re-check file`
  action appears.
- The Tour picks the file with the most findings when a folder scan completes.

## Design system

- Tokens come from `web/src/codle/codle.css`: ink `#04100b`, paper `#f2f7f3`,
  signal `#5be3b0`, signal-bright `#9af7d4`, muted `#a9beb2`, muted-2
  `#7f9a8c`, warn `#f3c27a`, line `rgba(255,255,255,.11)`, code `#050f0b`.
- Type: Geist and Geist Mono, bundled in `desktop/src/assets/fonts/`.
- Vercel-style layout: mono uppercase labels, 1 px alpha borders, 8–18 px
  radii, one primary action per view, status color only for state and severity.
- macOS cues: 44 px draggable title bar, custom traffic lights on Windows and
  Linux, native `hiddenInset` on macOS, frosted sheets below the title bar,
  native open dialogs and native apply confirmation.
- The Tour grid uses `flex: 1 1 0` with a 300–520 px range, so the finding card
  has room for the preview at 720 px and 640 px window heights.
- Preview and explanation blocks scroll into view when they appear and stay in
  view on window resize.
- Reduced-motion support and visible focus rings are included.

## App icon

`desktop/build/icon.png` (1024 px), `icon.ico` and `icon.icns` are generated
from the landing-page mark: a white rounded tile with the black Codle mark.
`electron/icon.png` is the window icon, and `src/assets/app-icon.png` is shown
in the app. `desktop/.gitignore` keeps these PNG files tracked.

## Build and packaging

```bash
cd desktop
npm install
npm run typecheck
npm run build
npm run dev        # needs Electron binary, display and backend/.venv
npm run pack       # unpacked app
npm run dist       # installer targets
```

The package config declares:

- Windows: NSIS x64, per-user install, selectable install directory.
- Linux: AppImage, executable name `codle`.
- macOS: DMG, hardened runtime, notarized.
- `extraResources`: `resources/core` → `resources/core`.

## Verification done (Dec 17, 2026)

- `npm run typecheck`: pass. `npm run build`: pass.
- Real Electron 33.4.11, and a real `electron-builder --dir` Linux build, ran
  with `--ozone-platform=headless --no-sandbox` and the local engine:
  - Welcome with Geist fonts, app icon and `Local engine ready`;
  - `buggy_example.py`: 6 findings; refused secret preview; verified
    `console.log` preview; apply with native-dialog QA hook; backup contains
    the original line; re-scan shows 5 findings;
  - clean file via `Ctrl+O`; clean folder; unsupported `.txt` error and `Back`;
  - folder scan sheet and opening a file from it;
  - extensions sheet (empty), GitHub sheet and Settings sheet with secure
    storage unavailable;
  - `Explain with Grok` without a key opens Settings;
  - layout checks at 1060 × 720 and 940 × 640;
  - packaged app loads from `app.asar`, starts `resources/core/codle-core`
    (QA shim in place of the PyInstaller binary), scans, previews, and stops
    the engine on exit.
- Screenshots: `qa/onboarding/` at the repository root.

### Second pass (Dec 17, 2026): editors and extension engine

- Desktop `npm run typecheck` and `npm run build`: pass. Extension `npm test`:
  pass (Problems entry, underline, engine file discovery, bearer token, retry
  after token rotation).
- Real Electron headless with stand-in `code` and `cursor` commands on PATH:
  - `editors:list` showed both editors; the finding card showed **Open in
    VS Code** and **Open in Cursor**.
  - Finding 1 (line 3): `--goto samples/buggy_example.py:3:1`; finding 2
    (line 6): `--goto samples/buggy_example.py:6:13`.
  - The success note appeared; layout held at 1060 × 720.
- `desktop-engine.json`: mode 0600 while the app ran; removed on window close;
  child engine and Electron exited with no leftovers.
- `extension/test/live-api-harness.js` with the real desktop engine: returned
  real findings and painted Problems entries and solid underlines. With the app
  closed, `CodleApi` reported status 0 and "Start the Codle desktop app".
- Real VS Code 1.151.0 extension host (Linux, headless) with the desktop app
  running, via `extension/test/run-host.js` and `extension/test/host/index.js`:
  six diagnostics for `buggy_example.py`, hover card, Quick Fix removing the
  debug line (five findings left), workspace scan, debounced edit re-analysis
  and `codle.nextIssue` all passed. A separate reconnect run stopped the
  desktop app (engine file removed), saw diagnostics clear, restarted it on a
  new port and token, and saw diagnostics return without a reload.
- Editor buttons checked again on the rebuilt app with stand-in commands:
  `code --goto …:3:1`, `cursor --goto …:3:1`, then `code --goto …:6:13`.

## Not verified

- The native confirmation dialog was not clicked; `CODLE_QA_AUTO_CONFIRM=1`
  approved it.
- No OS keyring was available, so key storage, live Grok calls and GitHub
  sign-in were not exercised end to end.
- The PyInstaller spec was not built in this workspace (the sandbox Python has
  no shared `libpython3.12`). The workflow builds it on GitHub runners.
- No Windows or macOS build, signature or notarization was run.
- No AppImage, NSIS or DMG installer was produced.
- No real VS Code or Cursor was installed in the sandbox; editor launch used
  stand-in commands. Windows/macOS editor detection and launch were not run.
- The extension-host test loaded the extension from source. The VSIX itself
  was not installed into VS Code or Cursor; Cursor, Windows and macOS were not
  tested from an extension host.
- The headless container needed `--no-sandbox`; a normal desktop launch must
  not use it.

Do not describe this as signed until the workflow runs with real secrets.
