# Codle VS Code Extension

## Status

The extension is a real VS Code extension. It compiles with `npm run compile`.
It uses the Codle desktop app's local engine. It does not call the hosted API
and does not need GitHub sign-in.

It was tested in a real VS Code 1.151.0 extension host on Linux (headless)
against the engine started by the Codle desktop app. The test opened
`samples/buggy_example.py` and checked six diagnostics, the hover card, a Quick
Fix that removed the debug line and left five findings, a workspace scan,
debounced re-analysis after an edit, and `nextIssue`. A separate run stopped
the desktop app, confirmed diagnostics cleared while it was off, restarted the
desktop app on a new port with a new token, and confirmed the extension
reconnected and re-analyzed the open file without a reload. Windows, macOS and
Cursor were not tested.

## Desktop engine connection

- The desktop app starts the engine on a free loopback port with a per-run
  token. When the engine is ready, the desktop main process writes
  `desktop-engine.json` to the Codle config folder:
  - Linux: `$XDG_CONFIG_HOME/codle` or `~/.config/codle`
  - macOS: `~/Library/Application Support/codle`
  - Windows: `%APPDATA%\codle`
- The file holds `url`, `token`, `pid` and `startedAt`, with mode 0600.
  `CODLE_CONFIG_DIR` overrides the folder for development and tests.
- `src/localEngine.ts` reads the file and accepts only a loopback HTTP URL
  with a token of at least 16 characters.
- `src/api.ts` sends `Authorization: Bearer <token>`. After a network error
  or a 401 it reads the file again and retries once, so a desktop restart with
  a new port and token is picked up without a reload.
- On a new connection the extension analyzes open files. While the desktop
  app is off, the status bar shows **Codle: Desktop app off** and the
  extension checks again every 4 seconds.
- The desktop app removes the file when the engine stops or the app quits.
- There is no `codle.backendUrl` setting. The extension has no hosted API
  client and no GitHub sign-in.

## Implemented features

- `DiagnosticCollection` named `codle`.
- Diagnostics are published to the Problems panel with file, range, severity,
  message, source and code.
- `CodeActionProvider` for Quick Fixes.
- Safe apply path with a preview and explicit acceptance.
- Commands:
  - `codle.connect`
  - `codle.analyzeFile`
  - `codle.nextIssue`
  - `codle.showIssue`
  - `codle.scanWorkspace`
  - `codle.applyFix`
  - `codle.dismiss`
- Workspace scan:
  - Finds supported source files.
  - Skips `node_modules`, `.git`, `dist`, `out`, `build` and `coverage`.
  - Applies a configurable file limit.
  - Shows progress and supports cancellation.
  - Reports scanned, issue, skipped and failed counts.
- Live analysis after edits uses `/api/v1/analyze` on the desktop engine.

## Not implemented

- Extension-host tests on Windows, macOS and in Cursor.
- A published `.vsix` package (a local package can be built from `extension/`).
- Repository selection and GitHub scan commands.
- Inline AI completions or suggestions. The desktop engine runs rule checks
  only.
- Accept/reject analytics.

## Tests

- `npm test`: VS Code API stub and a loopback HTTP stand-in for the engine.
  Checks Problems entries, bottom-border underlines, `desktop-engine.json`
  discovery, the bearer token and retry after token rotation.
- `node test/live-api-harness.js`: real desktop engine with the extension API
  client and diagnostics manager (needs `desktop-engine.json`).
- `npm run test:host`: real VS Code extension host. Start the Codle desktop app
  first. VS Code is downloaded with `@vscode/test-electron` into
  `.vscode-test/` on first use. The test uses a temporary workspace with
  fixture files. On a headless Linux machine, set
  `CODLE_HOST_EXTRA_ARGS="--ozone-platform=headless"`.

The VSIX package was not installed into VS Code for these tests. The host test
loads the extension from `extension/` through `--extensionDevelopmentPath`.

## Build

```bash
cd extension
npm ci
npm run compile
npx @vscode/vsce package --no-dependencies
```

The package is `codle-0.1.0.vsix`. Install it with
`code --install-extension codle-0.1.0.vsix`, or use **Install from VSIX…** in
the Extensions view. Start the Codle desktop app before you open a code file.

## Settings

| Setting | Default | Meaning |
| --- | --- | --- |
| `codle.debounceMs` | `400` | Delay before re-analysis |
| `codle.enabled` | `true` | Turn live analysis on or off |
| `codle.scanWorkspaceLimit` | `100` | Maximum files in a workspace scan |

## Limits

- The desktop engine file is the only connection path. If the desktop app is
  not running, the extension shows a status-bar message and waits for it.
- The token is per run and stays on this computer. It is never sent to a
  hosted service.

## Security behavior

- The extension sends source content only to the loopback engine named in
  `desktop-engine.json`, with that engine's token.
- The extension does not execute repository code.
- A Quick Fix uses the existing safe-apply flow; it does not silently change a
  file.
- The extension does not receive GitHub tokens, Supabase keys or backend secrets.
- Backend errors are shown as messages; full source is not written to output.

## Required before release

1. Run the extension-host test on Windows and macOS.
2. Test the VSIX in VS Code and Cursor, including **Install from VSIX…**.
3. Add repository selection and a `codle.scanRepository` command.
4. Add inline suggestion providers and acceptance tracking.
5. Package and sign the extension.
