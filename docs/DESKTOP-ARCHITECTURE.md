# Desktop architecture

> **Current implementation:** see [desktop/README.md](../desktop/README.md) and [DESKTOP-ACCEPTANCE.md](DESKTOP-ACCEPTANCE.md). This document describes an earlier design; some paths and module names differ from the shipped `desktop/` code.

## Framework decision

Selected: **Electron**.

Reasons:

- The renderer already uses React 19 and Vite.
- The shared Node core can run in the main process.
- Filesystem access, child tools, VS Code extension folders and OS secure storage are available without a second language runtime.
- Electron Builder supports Windows NSIS installers and macOS DMG targets.

Trade-off: Electron has a larger runtime than Tauri. The product already depends on Node for scanning, repair and the CLI, so one runtime model is simpler.

Tauri was not selected because it would add a Rust toolchain and a WebView2 dependency on Windows while duplicating the existing TypeScript core.

## Process model

- `desktop/electron/main.ts`: Electron main process. Owns the window, tray, IPC, updates and startup. The controller in `desktop/electron/app.ts` owns scans, changes, settings and the local core.
- `desktop/electron/preload.cjs`: narrow `contextBridge` API. No `ipcRenderer`, `fs` or `child_process` is exposed to the page.
- `desktop/src/App.tsx`: React renderer. No Node integration.
- `desktop/electron/main.bundle.cjs`: esbuild bundle of the main process plus `@codle/core`, built by `build-main.mjs`.

## Security controls

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- Renderer navigation is restricted to the dev URL or the local `file://` app.
- New windows are denied; HTTPS links go to the system browser.
- The preload API is an explicit allowlist. There is no generic `invoke` method exposed.
- Repair paths are resolved inside the selected project. A finding that points outside the root is rejected.
- The renderer never receives a stored xAI key.
- `safeStorage` must be available and must not be the Linux `basic_text` backend. Otherwise the key is not saved.
- The app does not auto-launch at login.
- No file or extension is changed without a user action. Repair application requires a confirmation and a verified preview.

## Features in the renderer

- First-run onboarding.
- Folder selection.
- Scan progress, cancellation and summary.
- Findings list with severity filter.
- Finding detail and optional Grok explanation.
- Repair diff preview, refusal reason and apply confirmation.
- Installed VS Code extension list with declared repository links only.
- Backend URL and model settings.
- Key add, test, replace and remove.
- Diagnostics: version, platform, user data path and project path.

## Build and packaging

```bash
cd desktop
npm install
npm run typecheck
npm run build
npm run dev        # needs Electron binary and a display
npm run pack       # unpacked app
npm run dist       # installer targets
```

The package config declares:

- Windows: NSIS x64, one-click per-user install.
- Linux: AppImage.
- macOS: DMG.

## Verification done

- `npm run typecheck`: pass.
- `npm run build`: pass; main bundle 37.4 kB; renderer 245 kB JS.
- Real Electron 33.4.11 launched under a private Xvfb display.
- Real renderer driven through its own UI and preload IPC over CDP:
  - onboarding rendered;
  - project path entered and selected;
  - real scan: 1 file, 6 findings, real progress event;
  - unsafe secret repair refused with `Apply patch` disabled;
  - safe console repair applied and verified;
  - changed file and backup read from disk; backup hash equals the original;
  - re-scan showed 5 findings and no console finding;
  - backend stopped on port 8000: clear error naming the URL;
  - backend restarted: next scan returned 5 findings;
  - path traversal blocked; invalid project rejected.
- Screenshots: `electron-e2e-findings.png`, `electron-e2e-refusal.png`, `electron-e2e-applied.png`, `electron-e2e-backend-stopped.png`, `electron-e2e-recovered.png`.

## Not verified

- No installer was produced or signed.
- No Windows host was available.
- No auto-update feed or signature verification was configured.
- The desktop key storage was not exercised against a real OS keyring.
- GitHub OAuth and repository inspection are absent.
- The headless container needed `--no-sandbox`; a normal desktop launch must not use it.
- The headless runtime used a private Xvfb and extracted GTK/X libraries; this is a test environment, not a production install.

Do not describe this as an installable, signed production desktop app until those items are completed.
