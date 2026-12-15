# Codle project status — 2026-12-15

Codle is a working development build. It has a hosted web app and API, a
standalone Electron desktop app and a VS Code extension.

**The changes made on 2026-12-15 are local, uncommitted and not deployed.**
Production at `https://codle-snowy.vercel.app` still runs commit `878385c`.

## Production checks (read-only, 2026-12-15)

- `GET /health` → 200 `{"status":"ok","service":"codle","database":"ok"}`.
- `GET /api/v1/status` → 200, `sign_in_ready: true`, `kind: "postgresql"`,
  `github.configured: true`, `issues: []`, `ai.any_available: false`.
- `GET /api/v1/auth/me` without a session → 401. `GET /dashboard` → 200.
- `GET /api/v1/github/device/start` returned a real GitHub device code.
- The login page showed that device code and polled the device endpoint.
- The hosted dashboard scan by a signed-in user was **not** observed from this
  workspace. The account owner approved a code in their own browser; the agent's
  browser had no session. The same API and UI are covered by local tests below.

## Changes in the working tree

- **Backend:** findings now store `evidence`, `explanation`, `impact`,
  `suggested_fix` and `best_action`. Database schema version is 2, with an
  in-place upgrade from version 1 on PostgreSQL and SQLite. `/analyze/repair`
  now applies the analyze limits and gives free hosted users without their own
  key deterministic repairs only. `/github/start` has an IP rate limit.
- **VS Code extension 0.2.0:** real GitHub device sign-in stored in
  `SecretStorage`; note-only, empty and unchanged fixes are refused; 401, 429
  and other errors have specific messages; backend URL defaults to the hosted
  API.
- **Desktop:** AI assistant drafts are stored and can be applied after review.
- **Web:** removed the "Development build" chips from the login and scan pages;
  GitHub reconnect uses the device flow first; scan detail shows the evidence
  line, explanation, impact and fix advice; the overview loads the latest scan
  detail on first paint; account deletion is available in the Account panel;
  landing, pricing and `llms.txt` text now match the real product (no CLI
  claim, hosted dashboard, real scan limits); added frame and origin security
  headers in `vercel.json`.
- **CI:** backend job runs the new finding-detail test; PostgreSQL job tests the
  version 1 → 2 migration; new desktop job; extension job runs its tests.
- **Docs:** README, web README, extension README, desktop README and Vercel
  deployment guide updated. Reports dated 2026-12-09 are marked as historical.

## Checks run (all passed)

| Area | Check | Result |
| --- | --- | --- |
| Backend | `compileall` | pass |
| Backend | `test_findings_detail.py` | pass |
| Backend | `test_github_backend.py` (real scan of `OWASP/NodeGoat`: 76 files, 115 findings) | pass |
| Backend | `test_postgres_backend.py` (includes v1 → v2 upgrade, RLS, account deletion) | pass |
| Backend | `test_production_boot.py` | pass |
| Web | `npm run lint` | 0 errors, 0 warnings |
| Web | `npm run build` | pass |
| Desktop | `npm run typecheck` | pass |
| Desktop | `npm test` | 28 passed, 0 failed |
| Desktop | AppImage build | `desktop/release/Codle-1.0.0.AppImage` (112 MB) |
| Extension | `npm test` | 10 passed, 0 failed |
| Extension | `vsce package --no-dependencies` | `extension/codle-0.2.0.vsix` |

Browser checks were run in a 1440 px cloud browser against a local API and a
seeded scan with 6 findings:

- Login page: no "Development build" chip, GitHub button visible, clicking it
  showed a real device code from the local API with the device link and Cancel.
- Dashboard: account loaded, overview showed 6 findings with 2 critical and the
  evidence list, scan detail showed rule id, evidence line, explanation,
  "Why it matters" and "Fix" for all 6 findings, "Delete account" present, no
  console errors.
- Reconnect panel in the GitHub card: showed a real device code and link;
  Cancel restored the "Connect GitHub" button.
- Landing page: no CLI claim, new limits and plan text present, no horizontal
  overflow.

## Not verified

- Deploy of the current working tree. Production runs the previous commit.
- A GitHub sign-in approval inside the agent's browser and a hosted scan from
  the signed-in dashboard.
- A private-repository scan with a real GitHub token.
- A paid Gemini/OpenAI call. Tests use local stubs and local rule analysis.
- Desktop window launch for this build. The VM has no X display or Xvfb and
  cannot install system packages. A real Electron 33.4.11 window launch under
  Xvfb was recorded on 2026-12-09 in [BUILD-STATUS.md](BUILD-STATUS.md).
- Windows NSIS installer, macOS package, code signing and auto-update.
- Installing the VSIX into a real VS Code window.

## Known limits

- Sign-out clears the browser or extension token, but the JWT is stateless and
  valid until it expires (30 days). There is no server-side revocation list.
- Billing, team workspaces, shared rules and a CLI are not built. Pro and Team
  are not for sale.
- Hosted scans read at most 300 files, 12 MB of source and stop after 240
  seconds.
- The app uses the PostgreSQL database at `CODLE_DATABASE_URL`. It does not use
  Supabase. The Supabase project in the workspace belongs to another app.

## To finish the release

1. Review and commit the working tree, then deploy the web and API:

   ```bash
   VERCEL_TOKEN="$vercel_access_token" npx --yes vercel --prod --yes
   ```

2. After the deploy, run the signed-in check on `https://codle-snowy.vercel.app`:
   sign in with GitHub, scan a repository, open the scan and reload the page to
   confirm the evidence fields persist.
3. Set an AI key in the deployment environment if hosted AI explanations are
   wanted (`GEMINI_API_KEY`, `OPENAI_API_KEY` or `CODLE_XAI_API_KEY`), or use a
   per-user key in the dashboard.
4. Build the Windows installer on Windows (`.github/workflows/desktop-windows.yml`).
5. Publish `extension/codle-0.2.0.vsix` or a Marketplace package with a real
   publisher.
