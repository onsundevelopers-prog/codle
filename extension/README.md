# Codle VS Code extension

Status: **development build, not published.** The extension compiles and contains real Problems-panel diagnostics, Quick Fix actions, hover repair previews, safe apply and a workspace scan command. It has not been run in a VS Code extension host in this environment.

## Requirements

- Node.js 20 or newer.
- VS Code 1.85 or newer.
- A running Codle backend at `codle.backendUrl` (default `http://127.0.0.1:8000`).

## Build and launch

```bash
cd extension
npm install
npm run compile
code --extensionDevelopmentPath="$PWD"
```

If `code` is not installed, install VS Code from <https://code.visualstudio.com/> and enable the `code` command in the Command Palette.

For a packaged build later, use the official `@vscode/vsce` tool. No marketplace package or signing key is present in this repository.

## Commands

- `Codle: Analyze Current File`
- `Codle: Scan Workspace`
- `Codle: Next Issue`
- `Codle: Apply Suggested Fix`
- `Codle: Show Issue Details`
- `Codle: Dismiss Issue`
- `Codle: Connect GitHub` (currently reports that the account callback is not wired into the editor)

## Known limits

- No real VS Code extension-host test was run.
- GitHub OAuth, repository selection and GitHub repository scanning are backend API features, but the editor UI for them is not built.
- The workspace scan is capped by `codle.scanWorkspaceLimit` (default 100 files).
- A VS Code extension package is not published.
