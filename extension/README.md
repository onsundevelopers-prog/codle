# Codle VS Code extension

Codle underlines code problems in the editor, like a grammar checker for code.
It shows a solid colored underline, a Problems-panel entry, a hover card and a
Quick Fix for each real finding.

Status: **development build.** The extension compiles, its local-engine client
and underline logic pass a local harness, and it can be installed from a
`.vsix`. It also passes a real VS Code 1.151.0 extension-host test on Linux
(headless) against the running Codle desktop engine. Windows, macOS and Cursor
were not tested.

The extension uses the Codle desktop app's local engine. It does not call the
hosted API and does not need GitHub sign-in. Checks run on your computer.

## Install

Build the package:

```bash
cd extension
npm install
npm run compile
npx @vscode/vsce package --no-dependencies
```

Install the generated `codle-0.1.0.vsix`:

```bash
code --install-extension codle-0.1.0.vsix
```

Or open VS Code, open the Extensions view, click `...`, choose
**Install from VSIX…**, and select the file. Then reload the window.

VS Code-compatible editors such as Cursor can also install a VSIX file. That
path was not tested here.

## Connect

1. Start the Codle desktop app. It starts a local engine on a loopback port.
2. While the engine runs, the desktop app writes `desktop-engine.json` in the
   Codle config folder (`~/.config/codle` on Linux,
   `~/Library/Application Support/codle` on macOS, `%APPDATA%\codle` on
   Windows). The file holds the engine URL and a per-run token, readable only
   by your user.
3. Open a code file in the editor. The status bar shows **Codle: 0 issues** or
   the number of issues. If the desktop app is off, it shows
   **Codle: Desktop app off**. Start Codle and the extension reconnects within
   a few seconds.
4. Run **Codle: Connect to Desktop App** to check the connection by hand.

The desktop app removes `desktop-engine.json` when it quits. The extension
sends the token as a bearer credential. The token changes on each desktop
start, and the extension re-reads the file when a request fails.

## What each underline means

| Color | Severity | Meaning |
| --- | --- | --- |
| Red | critical | Security or crash risk, such as a hardcoded secret or SQL injection |
| Orange | warning | Likely bug, such as a blocking call or an unhandled promise |
| Yellow | suggestion | Cleaner or safer way to write the code |
| Green | opportunity | Improvement, not a defect |
| Rainbow | vibe | AI-generated design cliché |

Click an underlined line to open the hover card. Use **Accept** to apply the fix,
**Decline** to hide the issue, or **Explain** for more detail. Every accepted fix
is checked before and after it is applied. A fix that would break the file is
rolled back.

## Commands

- `Codle: Connect to Desktop App`
- `Codle: Analyze Current File`
- `Codle: Scan Workspace`
- `Codle: Next Issue`
- `Codle: Show Issue Details`
- `Codle: Apply Suggested Fix`
- `Codle: Dismiss Issue`

## Settings

- `codle.enabled`: turn live analysis on or off. Default on.
- `codle.debounceMs`: wait after a keystroke before analysis. Default 400 ms.
- `codle.scanWorkspaceLimit`: maximum files for **Scan Workspace**. Default 100.

## Test

```bash
npm test
```

The harness stubs the VS Code API and uses a loopback HTTP stand-in for the
desktop engine. It checks that the API finds `desktop-engine.json`, sends its
token, retries after token rotation, and turns an issue into a Problems entry
and a bottom-border decoration. `node test/live-api-harness.js` runs the real
desktop engine with the extension client when `desktop-engine.json` exists.

`npm run test:host` runs a real VS Code extension host (downloads VS Code with
`@vscode/test-electron` on first use). Start the Codle desktop app first. The
test opens a temporary copy of `samples/buggy_example.py` and checks:

- six diagnostics from the desktop engine;
- the hover card with Accept and Decline;
- a Quick Fix that removes the debug line and leaves five findings;
- workspace scan of a second file;
- debounced re-analysis after an edit;
- `nextIssue`.

On a headless Linux machine, add `--ozone-platform=headless` with
`CODLE_HOST_EXTRA_ARGS`. A separate full desktop stop, start and reconnect run
on Linux is recorded in `docs/CODLE_VSCODE_EXTENSION.md`.

## Known limits

- The extension-host test ran on Linux only (VS Code 1.151.0, headless).
  Windows, macOS and Cursor were not tested.
- The VSIX itself was not installed into VS Code or Cursor; the host test
  loaded the extension from source.
- The Codle desktop app must be running for analysis.
- The desktop local engine runs rule checks only. It does not spend AI tokens.
- Workspace scanning is capped by `codle.scanWorkspaceLimit`.
- The extension is not published on the Marketplace. Install it from the `.vsix`.
