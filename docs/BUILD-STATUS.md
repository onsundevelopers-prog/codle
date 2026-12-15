# Codle build status

> Historical build log from 2026-12-09. For the current state, see
> [Project status, 2026-12-15](PROJECT_STATUS_2026-12-15.md).

Date: 2026-12-09
Branch: `freebuff/ed99a32e6ee58306d8129f1b`

## Verdict

**NOT READY** for production or real customers.

The local-first foundation is real and tested. A local SQLite backend and a real GitHub public-repository scan path now exist. The hosted product is not ready: full GitHub account consent, Supabase, live xAI, two-user hosted isolation, a signed desktop installer and npm publication are still blocked.

This status is separate from the original audit. The audit evidence remains in `AUDIT_REPORT.md` and `docs/AUDIT-2026-12-08.md`.

## 2026-12-09 backend and editor pass

| Area | What was built | Evidence |
| --- | --- | --- |
| Persistence | SQLite users, encrypted GitHub connections, OAuth states, scans and findings | `test_github_backend.py`: 2 users, 1 scan, 79 findings |
| Auth | Database-backed Google sessions; GitHub OAuth start/callback; one-time state; encrypted tokens | `test_github_backend.py`: 401 without token, 200 with token, invalid state 400, token not stored in plaintext |
| GitHub repos | Authorized repository endpoint and scan endpoint with real GitHub API or source-archive fallback | Live Uvicorn scan of `OWASP/NodeGoat`: 40 files, 79 findings |
| Owner isolation | Scan history and scan detail scoped by user | A second user received 404 for another user's scan |
| SQL schema | Tables, columns, primary keys, foreign keys, indexes, relationships and table search | `test_schema_backend.py`: 2 tables, 1 relationship; unknown table returns no match |
| Profiles | `PATCH /auth/me` and `DELETE /auth/me` | Profile update and account deletion tested; deleted session returns 401 |
| Web shell | `/login`, `/auth/callback`, `/dashboard`; live profile, repository, scan, finding, schema and table-search calls | Typecheck and build exit 0; no real GitHub consent callback |
| VS Code | Problems-panel diagnostics, Quick Fix code actions, hover repair preview, safe apply, workspace scan | `extension/npm run compile` exit 0; no extension-host runtime test |

**Still not verified:** a complete GitHub OAuth callback with user consent, a real authorized repository listing with a user token, a private repository scan, GitHub App installation, Supabase/RLS, a VS Code extension-host run, and a web dashboard.

## Built in this pass

| Area | What exists | Evidence |
| --- | --- | --- |
| Shared core | Types, config, backend client, scan, repair, extension discovery, BYOK client, diff | `npm run build` exit 0 |
| CLI | `codle-cli@0.1.0`, bin `codle`, commands for scan, findings, repair, explain, extensions, status, config, version | Build exit 0; local tarball installed cleanly; `codle version` prints `0.1.0` |
| Repair safety | Precise span/line patches, diff, syntax verify, backup, atomic write, restore, history | `npm test`: 5 unsafe sample patches refused; 1 safe patch applied and verified |
| Desktop | Electron main, sandboxed preload, React renderer, onboarding, scan, findings, repair preview, extensions, settings, BYOK storage | Typecheck and production build exit 0; real Electron 33.4.11 run under Xvfb completed a real scan, refusal, apply, backend-stop error and recovery |
| Website | Honest development-status landing page and web-scan status page | Lint and build exit 0; pages render with no app console errors |
| Documentation | Supabase plan, BYOK, desktop, GitHub, VS Code roadmap, this status | Files under `docs/` |

## Repair regression results

The sample has six findings. The test refuses five and applies one:

| Rule | Result | Reason |
| --- | --- | --- |
| `secret-hardcoded` | Refused | The suggested fix uses `os` but the file does not import it |
| `sql-injection` | Refused | The fragment would create a tuple assignment, not a valid parameterized call |
| `sync-in-async` | Refused | The fix uses `asyncio` but the file does not import it |
| `todo-fixme` | Refused | The finding is a review note, not a repair |
| `nested-loop` | Refused | The suggested fix is an annotation comment |
| `console-log` | Applied and verified | Deletion passed syntax verification; backup retained |

This is intentionally conservative. A refused patch is better than damaged source code. It also means the product does not yet have a complete, semantically correct repair for the SQL injection sample.

## Desktop end-to-end execution

A real Electron 33.4.11 process was launched on 2026-12-09 under a private Xvfb display. The renderer was not mocked. It was driven through its own DOM and preload IPC with CDP.

Observed:

- CDP page: `file:///workspace/chats/ed99a32e6ee58306d8129f1b/desktop/dist-renderer/index.html`
- User agent identified Electron/33.4.11.
- Project path entered through the app UI: `/tmp/codle-electron-project`.
- Real scan: 1 file, 6 findings.
- Real progress event: `{"scanned":1,"total":1,"file":"buggy_example.py","findings":6}`.
- Unsafe secret repair: `does not import os`; `Apply patch` disabled.
- Safe console repair: applied and verified.
- Backup: `/tmp/codle-electron-config/backups/2026-12-09T00-52-57-606Z-buggy_example.py`.
- Backup SHA-256 equals the original sample; the changed file has a different hash and no `console.log`.
- Re-scan after repair: 5 findings; the console finding is gone.
- Backend stopped: health returned `000`; the app showed `Analysis failed for 1 file(s). buggy_example.py: fetch failed. Backend: http://127.0.0.1:8000. Check the backend URL in Settings.`
- Backend restarted: health 200; the next scan returned 5 findings.
- Path guard: `previewRepair` with `../outside.py` returned `Finding path is outside the selected project.`
- Invalid project: `scan` returned `Not a directory: /tmp/codle-does-not-exist`.
- Settings were written to `config.json` with mode `0600` and read back by the app.

Screenshots: [findings](../desktop/electron-e2e-findings.png), [refusal](../desktop/electron-e2e-refusal.png), [applied](../desktop/electron-e2e-applied.png), [backend down](../desktop/electron-e2e-backend-stopped.png), [recovered](../desktop/electron-e2e-recovered.png).

Environment limits: no system X server, no root and no system GTK libraries. The test used a private extracted Xvfb runtime and Electron `--no-sandbox` because the container has no usable Chromium sandbox. The production app keeps `contextIsolation`, `sandbox: true` and no Node integration. A normal desktop launch must not use `--no-sandbox`.

## Checks run

```text
packages/codle-core: npm run build            exit 0
cli: npm run build                            exit 0
cli: npm test                                 exit 0 (5 refused, 1 applied)
cli: npm pack + clean prefix install          exit 0
desktop: npm run typecheck                    exit 0
desktop: npm run build                        exit 0
desktop: real Electron E2E under Xvfb         pass (6 findings, refusal, apply, backend stop, recovery)
backend: test_github_backend.py               exit 0 (OAuth start/state, encrypted token, disconnect, 40 files, 79 findings, owner isolation)
backend: test_schema_backend.py               exit 0 (DDL scan, table search, profile update, account deletion, owner isolation)
backend: live Uvicorn scan on port 8010       HTTP 200 (40 files, 79 findings, source archive fallback)
extension: npm run compile                    exit 0
web: npm run lint                             exit 0
web: npm run build                            exit 0
```

The earlier browser preview with a mocked `window.codle` bridge was superseded by the real Electron run. The Cloudflare analytics script injected by the browser preview host was blocked by the desktop CSP; that is a host artifact, not app code.

## Not verified

- No Windows installer, Linux AppImage or macOS DMG was built or signed.
- No auto-update feed or signature verification was tested.
- The OS key store was not exercised with a real key.
- No live xAI request was made.
- GitHub OAuth start and invalid-state handling were tested. A complete OAuth callback with a real user was not.
- The live Supabase project in settings is a stock/classroom app, not Codle. It was read-only inspected. Its tables, auth providers and zero buckets do not match Codle. No Codle RLS test was run.
- The web login/dashboard routes exist, but a complete GitHub consent callback, repository listing with a real user token, live database inspection, payment and email flows were not verified.
- The CLI is not published to npm.
- The VS Code extension compiles, but no extension-host runtime test was run.
- The source-archive scan analyzes at most 40 code files.

## Blockers

| Work | Missing input or environment |
| --- | --- |
| Correct Codle Supabase project | A Codle project URL and service key; the current key opens a stock/classroom project |
| Full GitHub OAuth callback | A real user authorization and callback URL; client ID and secret are present |
| Private GitHub repositories | GitHub App ID, private key, installation callback and an authorized private test repository |
| Live Grok test | `XAI_API_KEY` in the shell |
| Installer and signing | Windows/macOS build host and code-signing certificate |
| npm publication | Verified ownership and publish token for `codle-cli` |
| VS Code runtime test | A VS Code installation or extension host on the test machine |
| Production deployment | Hosting account, environment configuration and a deployment target |

## Next pass, in order

1. Finish the GitHub OAuth callback with a real user and a callback URI; test session expiry and revocation.
2. Add a GitHub App for least-privilege private repository access; test an authorized private repository and a denied repository.
3. Verify the web GitHub consent callback and repository picker with a real account; then run two-user RLS and scan-isolation tests on the correct Supabase project.
4. Run the VS Code extension in a real extension host; test Problems, Quick Fix, workspace scan and GitHub repository scan.
5. Replace refused fragment repairs with complete, tested patches, starting with SQL injection.
6. Run a live xAI key test; add retry, usage display and provider error tests.
7. Test the real OS key store on a normal desktop host.
8. Build and sign the Windows NSIS installer; configure a verified update feed.
9. Publish `codle-cli` only after package ownership is confirmed.
10. Re-run the full audit and update the verdict.

## Secret handling

No credential values are recorded in this document or in the new code. The pasted values from earlier turns were not used. Any key that was exposed in chat should be rotated before use.
