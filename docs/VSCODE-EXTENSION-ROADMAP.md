# VS Code extension roadmap

Status: **editor integration compiled and tested in a real VS Code extension host on Linux (headless); Windows, macOS and Cursor not tested.**

## Available now

The VS Code extension publishes real findings to the Problems panel, provides Quick Fix code actions, hover repair previews, safe apply and a `Codle: Scan Workspace` command. The workspace command scans up to the configured file limit and reports real file and issue counts. The extension compiles, and a real VS Code 1.151.0 extension host test on Linux (headless) confirmed live diagnostics, hover cards, a Quick Fix, workspace scan, edit re-analysis and reconnect after a desktop restart. Windows, macOS and Cursor were not tested from an extension host.

The extension talks only to the Codle desktop app's local engine. It reads `desktop-engine.json` from the Codle config folder, sends the per-run bearer token, and retries once after a restart. It has no hosted API client and no GitHub sign-in. The desktop app's Tour also has **Open in VS Code** and **Open in Cursor** buttons that open the selected finding at its line and column.

The desktop and CLI inspect local VS Code-compatible extension folders:

- VS Code
- VS Code Insiders
- VS Code Server
- Cursor
- Windsurf
- VSCodium

They read `package.json` from each installed extension and show the identifier, publisher, version, engine range, path and a repository URL only when the manifest declares one.

They do not uninstall, disable, update or modify extensions. They do not claim GitHub advisory results because GitHub is not connected.

## Future extension scope

The official Codle extension should reuse:

- Authentication and session model.
- Backend analysis and verify endpoints.
- Finding and repair types from `@codle/core`.
- BYOK settings and storage rules.
- Project and repository identifiers.
- The same safety rules for previews and application.

## Milestones

1. Desktop release with local scan, repair preview and extension inspection.
2. GitHub App integration with authorized repository access and repository picker.
3. Hosted account and project persistence with tested RLS.
4. VS Code extension runtime test: Problems panel, code actions, workspace scan and GitHub repository scan.
5. Signed desktop updates and signed extension package.

## Advertising rule

Do not advertise the extension as available, installable or published until it exists in a marketplace and passes installation testing. The current build compiles and has no marketplace package. The website says the editor integrations compile; it does not say they are published or runtime-tested.
