# Codle desktop

Electron desktop development build for local project scans, findings, safe repair previews, VS Code extension inspection and optional Grok BYOK.

## Build

```bash
npm install
npm run typecheck
npm run build
npm run dev
```

`npm run dev` needs the Electron binary and a display. This workspace used a private Xvfb display for the headless test. A normal desktop uses its own display.

```bash
npm run pack   # unpacked application
npm run dist   # NSIS (Windows), AppImage (Linux) or DMG (macOS)
```

## Security model

- Renderer: React, no Node integration, sandboxed.
- Preload: explicit IPC allowlist only.
- Main process: filesystem, backend calls, xAI calls and OS secure storage.
- Repair paths must stay inside the selected project.
- No auto-start at login.
- No silent file changes.
- Repairs require a verified preview and explicit confirmation.
- xAI keys are stored with Electron `safeStorage`; `basic_text` on Linux is rejected.

## Verified end to end

A real Electron 33.4.11 process was launched under Xvfb and driven through its own UI and preload IPC. It completed:

- a real scan of `/tmp/codle-electron-project` against the running backend: 1 file, 6 findings;
- a real progress event;
- refusal of the unsafe secret patch (Apply disabled);
- application of the safe console deletion, with backup and verification;
- a disk check: changed file has no `console.log`; backup hash equals the original;
- a re-scan with 5 findings;
- a real stop of port 8000, a clear error in the app, backend restart and a successful recovery scan;
- path traversal rejection and invalid-project rejection.

Screenshots: `electron-e2e-findings.png`, `electron-e2e-refusal.png`, `electron-e2e-applied.png`, `electron-e2e-backend-stopped.png`, `electron-e2e-recovered.png`.

## Known limits

- No signed installer or auto-update feed.
- No Windows or macOS package was built here.
- GitHub OAuth and repository inspection are not implemented.
- The VS Code extension itself is not built; the desktop only inspects local extension manifests.
- The headless test needed a private Xvfb runtime and `--no-sandbox`; a normal desktop launch must not use `--no-sandbox`.
- The real OS key store was not exercised.

## UI review images

`ui-01-welcome.png` through `ui-06-extensions.png` are screenshots of the development renderer with sample data. The `electron-e2e-*.png` files are screenshots from the real Electron process. They are not live customer data.
