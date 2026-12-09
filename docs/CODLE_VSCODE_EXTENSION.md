# Codle VS Code Extension

## Status

The extension is a real VS Code extension. It compiles with `npm run compile`.
It has not been run in a VS Code extension host in this workspace, because
VS Code and the `code` command are not installed here.

## Implemented features

- `DiagnosticCollection` named `codle`.
- Diagnostics are published to the Problems panel with file, range, severity,
  message, source and code.
- `CodeActionProvider` for Quick Fixes.
- Safe apply path with a preview and explicit acceptance.
- Commands:
  - `codle.analyzeFile`
  - `codle.nextIssue`
  - `codle.scanWorkspace`
  - `codle.showOutput`
  - sign-in command (currently reports that sign-in is not configured)
- Workspace scan:
  - Finds supported source files.
  - Skips `node_modules`, `.git`, `dist`, `out`, `build` and `coverage`.
  - Applies a configurable file limit.
  - Shows progress and supports cancellation.
  - Reports scanned, issue, skipped and failed counts.
- Backend calls use the configured `codle.backendUrl`.
- The session token is read from VS Code `SecretStorage`; it is never written to
  settings or local storage.

## Not implemented

- GitHub OAuth login inside the extension.
- Repository selection and GitHub scan commands.
- A repository picker UI.
- Inline AI completions or suggestions.
- Accept/reject analytics.
- Automatic opening of a repository when a user starts a scan.
- Extension-host integration tests.
- A published `.vsix` package.

## Build

```bash
cd extension
npm ci
npm run compile
```

Open the `extension/` folder in VS Code and press `F5` to launch an Extension
Development Host. The backend must be running on `http://127.0.0.1:8000`.

## Settings

| Setting | Default | Meaning |
| --- | --- | --- |
| `codle.backendUrl` | `http://127.0.0.1:8000` | Codle API base URL |
| `codle.debounceMs` | `400` | Delay before re-analysis |
| `codle.scanWorkspaceLimit` | `100` | Maximum files in a workspace scan |

## Authentication gap

The old fake `dev-mock-token` login was removed. A real GitHub OAuth flow must
complete before the extension can authenticate a customer. Today, a backend in
development mode permits analysis without a token as a local convenience. That
is not a production authentication path.

## Security behavior

- Source content is sent only to the configured backend endpoint.
- The extension does not execute repository code.
- A Quick Fix uses the existing safe-apply flow; it does not silently change a
  file.
- The extension does not receive GitHub tokens, Supabase keys or backend secrets.
- Backend errors are shown as messages; full source is not written to output.

## Required before release

1. Implement the GitHub OAuth callback into `SecretStorage`.
2. Add a repository picker and a `codle.scanRepository` command.
3. Run the extension-host test suite on Linux, macOS and Windows.
4. Add inline suggestion providers and acceptance tracking.
5. Package and sign the extension.
6. Remove the development analyze fallback.
