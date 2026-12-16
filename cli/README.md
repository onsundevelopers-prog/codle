# Codle CLI

A local CLI for Codle scanning, findings, safe repair previews and VS Code extension inspection.

## Install from a built tarball

```bash
npm install
npm run build
npm pack
npm install -g ./codle-cli-0.1.0.tgz
codle version
```

The package name is `codle-cli` and the command is `codle`. It is **not published to npm** in this build. Publish only after package ownership and availability are verified.

## Requirements

- Node.js 20 or newer
- A running Codle backend at `http://127.0.0.1:8000` (or set another URL)
- No account is required for local scan and preview; the current backend may require a token in production

```bash
cd backend
.venv/bin/uvicorn app.main:app --port 8000
```

## Commands

```bash
codle scan .
codle scan ./project --json --severity critical,warning
codle findings .
codle repair <finding-id>
codle repair <finding-id> --apply
codle explain <finding-id>
codle extensions [--json]
codle status
codle config get
codle config set backend http://127.0.0.1:8000
codle config set model grok-4
codle version
```

`login` and `logout` return a clear "not configured" error until Supabase and GitHub OAuth are available.

## Repair safety

- A repair is shown as a diff first.
- `--apply` runs only after backend syntax verification.
- The original file is backed up under the Codle config directory.
- If post-write verification fails, the backup is restored.
- The CLI refuses:
  - a fix that uses a Python module the file does not import;
  - a fragment that would change a statement into a tuple assignment;
  - a TODO/FIXME note or annotation comment;
  - a finding without a precise edit range.
- A refusal leaves the file unchanged.
- A successful apply is reported only after the written file passes verification.

Run the regression test against a running backend:

```bash
npm test
```

It expects the six findings in `samples/buggy_example.py`. It asserts five refusals and one safe console deletion, including the backup.

## AI

AI is optional. Set `XAI_API_KEY` in the current shell for Grok. The CLI never writes the key to disk. `codle config set xai-key` refuses. The deterministic explanation is shown even when AI is not configured.

## Current limits

- Not published to npm.
- No authentication flow yet; `login` and `logout` are disabled.
- No update check.
- No hosted scan upload or history.
- The CLI is not a replacement for the original audit's unresolved backend and deployment work.
