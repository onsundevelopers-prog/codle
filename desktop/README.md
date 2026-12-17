# Codle desktop

Codle desktop is a small onboarding app. Open one source file from any project.
Codle checks it on your computer in seconds, then shows what it found, what a
safe fix looks like, how to open the finding in VS Code or Cursor, and what
else it can do: check the whole folder, inspect VS Code extensions and link a
GitHub account.

The old dashboard is gone. The app has three phases: Welcome, Scanning and
Tour. Extra tools open in sheets over the Tour.

## Build and run

Needs Node 20 or newer. For development, the local engine needs Python 3.12
and the packages in `backend/requirements.txt` in `backend/.venv`.

```bash
cd desktop
npm install
npm run typecheck
npm run build
npm run dev      # needs the Electron binary and a display
```

```bash
npm run pack     # unpacked application
npm run dist     # NSIS (Windows), AppImage (Linux) or DMG (macOS)
```

`packages/codle-core` must be built before `desktop` (`cd packages/codle-core &&
npm ci && npm run build`). `desktop/node_modules/@codle/core` points to it.

## Local engine

File checks run in a local copy of the Codle engine. No account is needed and
no source code leaves the computer.

- Development: the main process starts `backend/.venv/bin/python
  backend/codle_core.py` (or `backend/.venv/Scripts/python.exe` on Windows) on
  a free loopback port.
- Packaged app: the main process starts `resources/core/codle-core` (Windows:
  `codle-core.exe`). The `signed-desktop` workflow builds this binary from
  `backend/codle-core.spec` with PyInstaller and copies it to
  `desktop/resources/core/` before `electron-builder` runs. PyInstaller cannot
  cross-compile, so each OS and CPU type builds its own binary. The macOS job
  uses `macos-15` (arm64) and `macos-15-intel` (x64).
- Each start uses a new random `CODLE_LOCAL_TOKEN`, `CODLE_LOCAL_MODE=true`,
  AI off, and a SQLite file at `<userData>/core.db`. The engine stops when the
  app quits.
- When the engine is ready, the main process writes `desktop-engine.json` to
  the Codle config folder (`~/.config/codle` on Linux,
  `~/Library/Application Support/codle` on macOS, `%APPDATA%\codle` on
  Windows). The file holds the loopback URL and per-run token with mode 0600.
  The VS Code extension reads it to connect. The file is removed when the
  engine stops or the app quits.
- `CODLE_CORE_URL` and `CODLE_CORE_TOKEN` (development only) point the app at a
  core that is already running.
- GitHub sign-in still uses the hosted account service at
  `https://codle-snowy.vercel.app`. It needs OS secure storage.

## What the app does

1. **Welcome**: app icon, one main action (`Open a file…`, `Ctrl/⌘ O`) and a
   second action to scan a folder. A status line shows when the local engine is
   ready.
2. **Scanning**: file badge or folder tile, filename, path and a thin progress
   bar. Folder scans can be cancelled.
3. **Tour**: the opened file with flagged lines next to a finding panel.
   - Finding switcher (previous/next or a list with line numbers).
   - Severity badge, rule id, location, why it matters and what to do.
   - **Preview safe fix**: shows a diff. If the fix does not pass the checks,
     the panel says why and shows no Apply button. A verified fix shows
     **Apply fix**. Apply asks for confirmation in a native dialog, saves a
     backup, writes the fix, checks the syntax and re-scans the file.
   - **Explain with Grok**: optional. Without a saved xAI key it opens Settings.
   - **Open in VS Code / Cursor**: opens the file at the finding's line and
     column with the editor's `--goto` option. The button shows only for
     editors found on this computer, in a standard install path or on PATH.
   - Capability bar: **Whole folder** (scan, progress, cancel, open a file from
     the report sheet), **VS Code extensions** (list from local manifests) and
     **GitHub account** (sign in, cancel, sign out).
   - Sheets: Folder scan, VS Code extensions, GitHub account and Settings (Grok
     key, model, About). `Esc` or the backdrop closes a sheet.
   - Clean file, clean folder and error views. `Back` returns to Welcome.

## Design

- Colors and type come from the landing page (`web/src/codle/codle.css`):
  ink `#04100b`, paper `#f2f7f3`, signal `#5be3b0`, bright `#9af7d4`,
  muted `#a9beb2`, line `rgba(255,255,255,.11)`, code `#050f0b`, Geist and
  Geist Mono.
- Vercel-style restraint: hairline 1 px borders, quiet dark surfaces, mono
  uppercase labels, one primary action per view, color only for status and
  severity.
- macOS feel: centered window title, red/yellow/green traffic lights (drawn by
  the app on Windows and Linux, native `hiddenInset` on macOS), drag region,
  frosted sheets that slide down below the title bar, native file dialogs and
  native apply confirmation.
- The window opens at 1060 × 720 (minimum 940 × 660). The tour grid grows to
  fill the window; the layout holds at 940 × 640.
- The app icon is a white rounded tile with the black Codle mark:
  `build/icon.png`, `build/icon.ico`, `build/icon.icns` for installers,
  `electron/icon.png` for the window and `src/assets/app-icon.png` in the app.
  Electron's default icon is not used.

## Security model

- Renderer: React, no Node integration, sandboxed.
- Preload: explicit IPC allowlist only.
- Main process: filesystem, local engine, account service, xAI calls and OS
  secure storage.
- Repair paths must stay inside the selected project.
- No auto-start at login.
- No silent file changes. Repairs need a verified preview and explicit
  confirmation.
- xAI keys are stored with Electron `safeStorage`; Linux `basic_text` is
  rejected.

## QA hooks (development only)

These environment variables let an automated check drive the real app:

- `CODLE_QA_FILE=<path>`: `file:choose` returns this path.
- `CODLE_QA_FOLDER=<path>`: `folder:choose` returns this path.
- `CODLE_QA_AUTO_CONFIRM=1`: `repair:confirm` returns true without the native
  dialog.

## Verified

QA ran a real Electron 33.4.11 process, and a real unpacked Linux build from
`electron-builder --dir`, with `--ozone-platform=headless --no-sandbox` and the
local engine. Results:

- Welcome: fonts loaded, icon drawn, `Local engine ready`.
- Open file (`samples/buggy_example.py`): 6 findings in about 9 ms.
- Refused preview (hardcoded secret): "Not applied", reason shown, no Apply
  button.
- Verified preview (`console.log` line): diff, **Syntax verified**, Apply
  button visible without manual scrolling.
- Apply: backup written (contains the original `console.log` line), file
  changed, syntax checked, re-scan shows 5 findings.
- Finding switcher, finding list and line click.
- Clean file (`samples/normal_app.py`, opened with `Ctrl+O`): no findings.
- Clean folder: folder scanning view, then "No findings in …".
- Unsupported file (`.txt`): error view with a clear reason; `Back` returns to
  Welcome.
- Folder scan from the Tour: report sheet lists `buggy_example.py` with 5
  findings; a row opens the file in the Tour.
- VS Code extensions sheet (empty state on this machine).
- GitHub sheet and Settings sheet (secure storage is unavailable in the
  headless session, so key saving and GitHub sign-in are disabled with a
  clear note). `Explain with Grok` without a key opens Settings.
- Layout at 1060 × 720 and 940 × 640: no page scroll on the Tour, preview and
  Apply stay in view after a resize.
- Unpacked build: loads from `app.asar`, starts the engine from
  `resources/core/`, reaches the Tour, previews a fix, and stops the engine on
  exit.
- Open in editor (Dec 17, 2026): with stand-in `code` and `cursor` commands on
  PATH, both buttons appeared. **Open in VS Code** sent
  `--goto samples/buggy_example.py:3:1`; **Open in Cursor** sent the same target
  to `cursor`; after picking finding 2 of 6 (line 6) **Open in VS Code** sent
  `--goto samples/buggy_example.py:6:13`. The success note appeared and the
  layout fit at 1060 × 720.
- Engine file (Dec 17, 2026): `desktop-engine.json` was written with mode 0600
  while the app ran, and removed when the window closed (engine process also
  stopped). The extension's live harness read the file and got real findings
  and underlines from the running desktop engine. With the app closed, the
  extension reported "Start the Codle desktop app".
- Extension host (Dec 17, 2026): the extension ran in a real VS Code 1.151.0
  extension host on Linux (headless) against the running desktop engine. Six
  findings appeared in the Problems panel; the hover card showed the title,
  Accept and Decline; a Quick Fix applied and left five findings; workspace
  scan analyzed a second file; a debounced edit re-analyzed; `nextIssue` ran.
  A separate run stopped and restarted the desktop app on a new port and
  token: diagnostics cleared while it was off, then returned without a reload.
- Editor buttons after the final build: **Open in VS Code** sent
  `--goto samples/buggy_example.py:3:1`, then `:6:13` after switching findings.
  **Open in Cursor** sent `cursor --goto samples/buggy_example.py:3:1`.

Screenshots are in `qa/onboarding/` at the repository root.

Not verified here:

- The native confirmation dialog was auto-approved by the QA hook. Its layout
  and buttons were not clicked by a person.
- The real OS key store, live Grok calls and the GitHub device flow were not
  exercised. The headless session had no keyring.
- The PyInstaller binary was not built in this workspace: its Python has no
  shared `libpython3.12` library. The workflow installs PyInstaller on GitHub
  runners, which provide it.
- Windows and macOS builds, signing and notarization were not run here.
- AppImage, NSIS and DMG installers were not produced.
- Real VS Code and Cursor were not installed in this sandbox. The editor
  launch used stand-in commands on PATH, so the real applications and the
  Windows/macOS editor paths were not run.
- The extension-host test loaded the extension from source. The VSIX itself
  was not installed into VS Code or Cursor, and the extension was not run in
  Cursor or on Windows/macOS.

## Code signing

Local builds are unsigned. The `signed-desktop` GitHub Actions workflow
(`.github/workflows/release-signed-desktop.yml`) builds the release downloads
and the local engine, then signs the apps when these repository secrets are
set:

| Secret | Platform | Value |
| --- | --- | --- |
| `WIN_CSC_LINK` | Windows | Base64 of the code signing `.pfx` file, or an HTTPS URL to it. |
| `WIN_CSC_KEY_PASSWORD` | Windows | Password of the `.pfx` file. |
| `MAC_CSC_LINK` | macOS | Base64 of the Developer ID Application `.p12` file, or an HTTPS URL to it. |
| `MAC_CSC_KEY_PASSWORD` | macOS | Password of the `.p12` file. |
| `APPLE_ID` | macOS | Apple account email used for notarization. |
| `APPLE_APP_SPECIFIC_PASSWORD` | macOS | App-specific password from appleid.apple.com. |
| `APPLE_TEAM_ID` | macOS | 10-character Apple Developer team ID. |

Run the workflow from the default branch (`main`) in the Actions tab. The
Windows job needs a `.pfx` file. A certificate on a hardware token or a cloud
signing service needs a different sign step. Artifacts are
`signed-windows-x64`, `signed-macos-arm64` and `signed-macos-x64`.

The workflow stops if an app is not signed (`forceCodeSigning`). Windows
signing uses SHA-256 only. The workflow checks the Authenticode signature and
timestamp on Windows, and runs `codesign --verify --deep --strict`, `xcrun
stapler validate` and `spctl --assess` on macOS. It also checks that
`resources/core/codle-core(.exe)` is inside the built app. macOS builds use the
hardened runtime, are notarized and stapled (`mac.notarize` in `package.json`).
The zips keep the same file names as the public `/downloads/` links.

A standard (OV) Windows certificate builds SmartScreen reputation over time.
Only an EV certificate or Azure Trusted Signing removes the SmartScreen warning
at once. macOS only passes Gatekeeper without a warning when the app is signed
with a Developer ID Application certificate and notarized.

## Known limits

- Local builds are unsigned. Only the `signed-desktop` workflow signs macOS and
  Windows builds, and only when the secrets above are set. Those secrets are
  not set yet.
- No auto-update feed.
- GitHub sign-in needs OS secure storage. The account service does not inspect
  repositories yet.
- The VS Code extension is separate. It uses this app's local engine, but it
  is not on the Marketplace and has no editor-host test. Cursor accepts VS Code
  VSIX files, but that install path was not tested. The desktop reads local
  extension manifests only for its VS Code extensions sheet.
- **Open in VS Code / Cursor** needs the editor in a standard install path or
  on PATH. Only Linux was tested.
- Grok explanations need an xAI key saved in Settings. They were not called in
  QA.
- The headless QA needed `--no-sandbox`; a normal desktop launch must not use
  it.
