# Codle VS Code extension

Codle underlines code problems in the editor, like a grammar checker for code.
It shows a solid colored underline, a Problems-panel entry, a hover card and a
Quick Fix for each real finding.

Status: **development build.** The extension compiles, its sign-in and underline
logic pass a local harness, and it can be installed from a `.vsix`. It has not
been run in a VS Code extension host in this workspace.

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

## Sign in

1. Open a code file.
2. Run **Codle: Connect GitHub** from the Command Palette, or click
   **Codle: Sign in** in the status bar.
3. The browser opens `github.com/login/device`. The short code is already copied.
4. Paste the code, approve the request, and return to VS Code.
5. Codle saves the session and starts underlining problems.

The extension talks to `https://codle-snowy.vercel.app` by default. Set
`codle.backendUrl` to `http://127.0.0.1:8000` only when you run the backend
yourself.

The GitHub grant stays on the backend. The editor stores only the Codle session
token, in VS Code SecretStorage.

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

- `Codle: Connect GitHub`
- `Codle: Sign out`
- `Codle: Analyze Current File`
- `Codle: Scan Workspace`
- `Codle: Next Issue`
- `Codle: Show Issue Details`
- `Codle: Apply Suggested Fix`
- `Codle: Dismiss Issue`

## Settings

- `codle.backendUrl`: API address. Default `https://codle-snowy.vercel.app`.
- `codle.enabled`: turn live analysis on or off. Default on.
- `codle.debounceMs`: wait after a keystroke before analysis. Default 400 ms.
- `codle.scanWorkspaceLimit`: maximum files for **Scan Workspace**. Default 100.

## Test

```bash
npm test
```

The harness stubs the VS Code API and checks that a real API issue becomes a
Problems entry and a bottom-border decoration, and that the GitHub device flow
stores and clears a session. It does not replace an extension-host test.

## Known limits

- No VS Code extension-host test was run in this workspace.
- GitHub approval needs the user's own GitHub account.
- Workspace scanning is capped by `codle.scanWorkspaceLimit`.
- The extension is not published on the Marketplace. Install it from the `.vsix`.
