# Codle VS Code extension

Status: **development build, not published.** The extension compiles, its
sign-in and fix-policy logic pass Node tests, and it contains real
Problems-panel diagnostics, Quick Fix actions, hover repair previews, safe
apply and a workspace scan command. It has not been run inside a real VS Code
window in this environment.

## Requirements

- Node.js 20 or newer.
- VS Code 1.85 or newer.
- A Codle backend. By default the extension uses the hosted API at
  `https://codle-snowy.vercel.app`. Set `codle.backendUrl` to
  `http://127.0.0.1:8000` to use a local backend.

## Build, test and launch

```bash
cd extension
npm install
npm test
npm run compile
code --extensionDevelopmentPath="$PWD"
```

`npm test` compiles the extension and runs Node tests for the device sign-in
flow and the fix policy (10 tests).

To build a VSIX package, use the official `@vscode/vsce` tool:
`npx @vscode/vsce package --no-dependencies`. No Marketplace publisher or
signing key is present in this repository.

## Sign in

1. Run **Codle: Connect GitHub** from the Command Palette.
2. Codle asks the backend for a GitHub device code, opens
   `github.com/login/device`, and shows the code.
3. Approve the code on GitHub.
4. Codle stores the Codle session in VS Code SecretStorage. The GitHub token
   never reaches the editor.

The status bar tooltip shows which account is signed in. **Codle: Sign out**
clears the stored session. Analysis requests send the session to the backend.

If the backend answers 401, run **Codle: Connect GitHub** again. If it cannot
be reached, check `codle.backendUrl` in Settings.

## Commands

- `Codle: Connect GitHub`
- `Codle: Sign out`
- `Codle: Analyze Current File`
- `Codle: Scan Workspace`
- `Codle: Next Issue`
- `Codle: Apply Suggested Fix`
- `Codle: Show Issue Details`
- `Codle: Dismiss Issue`

## Fix safety

- Quick Fix and the Accept link appear only when a finding carries a real,
  applicable replacement or deletion.
- Comment markers such as `# FIXME(codle): ...` are never offered or applied
  as a repair.
- An accepted fix goes through snapshot, backend syntax verification, the
  editor's own diagnostics, and automatic restore when the file breaks.
- If the fix breaks the file, Codle asks the backend for a verified repair.
  When none is verified, the original code is restored and Codle says so.
  It reports "auto-repaired" only after a verified repair is applied.

## Known limits

- No real VS Code extension-host test was run.
- GitHub repository listing and repository scanning exist in the hosted
  dashboard and backend API, not in an editor command.
- The workspace scan is capped by `codle.scanWorkspaceLimit` (default 100
  files).
- The extension is not published to the VS Code Marketplace.
