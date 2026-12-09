# Codle — Consolidated Production Readiness Audit

**Date:** 2026-12-09
**Repository:** `onsundevelopers-prog/codle`
**Branch:** `freebuff/ed99a32e6ee58306d8129f1b`
**App commit:** `1bef871` (report commit `72bb4b9`)
**Audit type:** read-only on application code. Only documentation was added or changed.
**Verdict:** **NOT READY** for real customers.

This is the consolidated report. The long-form evidence annex is `docs/AUDIT-2026-12-08.md` (E1–E59). This report adds current execution E42–E59 and does not replace the annex.

> **Later implementation note (2026-12-09):** after this audit, a local SQLite backend, GitHub OAuth/repository API, real repository scan and VS Code diagnostics/code actions were added. The hosted account UI, full GitHub consent flow, Supabase/RLS and extension-host test are still missing. The verdict remains **NOT READY**. The sections below describe the pre-pass state.

---

## 1. The answer

**No. If a real customer signed up and started using Codle today, they would not get a working product end to end.**

The backend prototype works for rules analysis and syntax checks. The customer path does not:

1. **Sign-up does not exist.** The website's sign-in links point to GitHub with a placeholder client ID. The backend has no GitHub OAuth route.
2. **Accounts do not persist.** Users live in a Python dictionary in one process (`backend/app/auth/service.py:16`). A restart clears them.
3. **The only scan page is disabled.** `/scan` says “coming soon”; the textarea and Analyze button are disabled.
4. **AI is unavailable.** No Gemini, OpenAI, xAI or local model is configured. The live suite fails its AI check, and the repair endpoint returns no code.
5. **The main Accept action is unreliable.** The annex reproduced 6 rule fixes: 1 was correct; 5 failed, mangled or only annotated the code (E14).
6. **The CLI command is fake.** `npx codle@latest` installs an unrelated npm package (“code for kindle”, 0.0.23). `codle-cli` returns 404.
7. **There is no database, RLS, storage, queue, notification or real-time channel.** Supabase live checks are BLOCKED because no Supabase credential reached the shell.

**Feature count:** 7 verified working, 20 partially working, 5 broken, 1 mocked, 11 not implemented, 13 blocked/unverifiable. Total 57.

---

## 2. Scope, environment and method

### 2.1 Repository and branch

- Branch: `freebuff/ed99a32e6ee58306d8129f1b`
- App commit: `72bb4b9` (the audit report was added in this commit; application code is the prior `1bef871`)
- Tracked files: 93 total; 70 under `backend/`, `extension/` and `web/`
- At the start of the current re-verification: `git status --short` was empty
- At the end: only documentation changed (`AUDIT_REPORT.md` and `docs/AUDIT-2026-12-08.md`)

### 2.2 Environment

- Node 24.22.1, npm 11.19.1, Python 3.12.3
- Existing dependency trees: `backend/.venv`, `web/node_modules`, `extension/node_modules`
- No Docker binary, no Railway credentials, no VS Code host (`code` is not installed)
- No `.env` and no `backend/.env`; only `backend/.env.example`
- `.gitignore:7-8` ignores `.env` and `backend/.env`
- No `.github/workflows`; there is no CI

### 2.3 Current execution evidence

These commands were run in this workspace. IDs E42–E59 extend the annex.

| ID | Action | Observed result |
|---|---|---|
| E42 | Backend unit tests: `pytest -q test_css_fixes.py test_vibe_rules.py test_fix_verify.py` | **30 passed in 0.13 s**, exit 0 |
| E43 | Web build: `npm run build` | `tsc -b && vite build` passes; 1,788 modules; JS 282.07 kB (88.86 kB gzip), CSS 28.51 kB; exit 0 |
| E44 | Web lint: `npm run lint` | `oxlint`: 0 warnings, 0 errors; 9 files, 103 rules; exit 0 |
| E45 | Extension compile: `npm run compile` | `tsc -p ./` passes; exit 0 |
| E46 | Extension lint: `npm run lint` | **Fails:** `sh: 1: eslint: not found`; exit 127 |
| E47 | Health and `test_api.py` on the dev server | Health 200; **6 issues** on `buggy_example.py`: hardcoded secret L3, SQL injection L6, blocking call L10, TODO L13, nested loop L15, console L19 |
| E48 | `test_e2e_speed.py` | First call **0.06 s**, 2 issues; cached **0.019 s**; both generated fixes parse; exit 0 |
| E49 | `test_verify_endpoint.py` | **4/4:** Python valid, Python broken indent rejected, JS valid, JS unbalanced rejected; exit 0 |
| E50 | `test_features_live.py` | **7/8:** plain-English AI check fails because **0 AI issues** are returned; anti-loop passes; all four Accept/verify cases pass; exit 1 |
| E51 | `test_repair_endpoint.py` | Repair response `{fix_code: null, line: null, end_line: null}`; verify and health pass; exit 0. No repair without AI |
| E52 | `test_fixes.py` | `very_messy.py` 0 issues; `very_messy.js` 1; `vibe_coded.js` 1. No `fix_code` is `null`; the console-log fix is an empty string |
| E53 | Auth on the dev server | `/auth/me` without token → **401**; invalid Google token → **401**; `/analyze` without token → **200** (development bypass) |
| E54 | Fresh production server on 127.0.0.1:8010 | Health 200; `/analyze` without token → **401**; `/auth/me` without token → **401**. Evil CORS origin gets no allow-origin header; `https://example.com` gets it. Server stopped |
| E55 | Chromium against the running site | Landing renders; 13 links, **5** use a placeholder GitHub client ID; copy text is `npx codle@latest`; `/scan` renders with disabled textarea and button; two Geist font CSS requests fail with `ERR_BLOCKED_BY_ORB`; console is empty |
| E56 | npm registry and CLI search | `codle` is **0.0.23**, description “code for kindle” (unrelated). `codle-cli` returns **404**. No `*cli*` directory |
| E57 | VS Code host check | `code` is not installed; extension runtime is **BLOCKED** |
| E58 | Search for persistence and Supabase | No Supabase reference; no database driver or ORM; `redis` is required but unused; users, limits and cache are in memory |
| E59 | Git state | Branch and commit above; clean at the start of the re-verification |

Detailed evidence E1–E41 (large-file probe, rate limiter growth, Accept simulation, CORS, auth expiry, cache collision, dependency audits, browser checks) is in `docs/AUDIT-2026-12-08.md`.

### 2.4 What was not executed

- **Supabase tables, row counts, auth providers, buckets, policies and real user count:** BLOCKED. `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_DB_URL` did not reach the shell. No values were printed.
- **Real GitHub OAuth:** BLOCKED. `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` did not reach the shell.
- **AI analysis and AI repair:** BLOCKED. `XAI_API_KEY` and any local endpoint/model did not reach the shell; no local model runs on this VM.
- **VS Code runtime:** BLOCKED. No VS Code host is installed.
- **Deployment:** BLOCKED. No Docker binary and no Railway credentials.
- **CLI publish/install:** BLOCKED. `codle-cli` is not published and there is no package to install.
- **Windows installer/signing:** BLOCKED. No Windows host or signing certificate.

---

## 3. Architecture and wiring

### 3.1 Repository map

```
codle/
├── backend/      FastAPI analysis API, auth, rules, verifier, repair
├── extension/    VS Code client: API, auth, diagnostics, safe apply
├── web/          React 19 + Vite marketing site and disabled scan page
├── samples/      demo files, some corrupted by accepted fixes
├── docs/         PRD, MVP plan, detailed audit annex
├── audit/        landing.png, scan2.png
├── Dockerfile    root backend image
├── backend/Dockerfile
├── railway.json
└── README.md
```

There is no `supabase/`, `desktop/`, `cli/` or `.github/workflows/` directory.

### 3.2 Frontend

- `web/` is a static React 19 + Vite site. It has two routes: `/` and `/scan` (`web/src/App.tsx`).
- The landing page is a marketing page with a static product mock.
- The site makes **no API calls** to the backend. Its sign-in buttons link to GitHub with a placeholder client ID (`LandingPage.tsx:7`, `ScanPage.tsx:5`, `call-to-action.tsx:6`).
- `/scan` is a “coming soon” stub; the textarea and button are disabled (`ScanPage.tsx:28,38,45,48`).
- The site copies `npx codle@latest` (`call-to-action.tsx:17,64`), which is not a Codle CLI.

### 3.3 Backend

- FastAPI app (`backend/app/main.py`) exposes:
  - `GET /health`
  - `POST /api/v1/analyze`
  - `POST /api/v1/analyze/verify`
  - `POST /api/v1/analyze/repair`
  - `POST /api/v1/auth/google`
  - `GET /api/v1/auth/me`
- Rules analysis is real and fast. In development it accepts requests without a token (`backend/app/routers/analyze.py:24-30`); production returns 401 (E54).
- AI runs only for `pro`/`team` plans or in development (`analyze.py:48`). New users are `free`; there is no billing or upgrade path.
- Users, rate limits and response cache are in process memory (`backend/app/auth/service.py:16`, `backend/app/rate_limit.py`, `backend/app/analysis/service.py`).
- There is no database driver, ORM, migration, RLS policy or storage client (E58).

### 3.4 Extension

- `extension/src/api.ts` sends real HTTP requests to `/api/v1/analyze`, `/verify` and `/repair`.
- `extension/src/auth.ts` starts a Google implicit flow, then asks the user to paste an ID token. There is no URI handler for the callback.
- `extension/src/safeApply.ts` snapshots the file, applies a fix, calls `/verify`, then checks editor diagnostics; on failure it rolls back and tries `/repair`, then a comment fallback.
- The extension compiles (E45). It has no VS Code host here (E57), so activation, underlines, hovers, commands and SecretStorage are BLOCKED.
- `npm run lint` fails because eslint is not installed (E46).

### 3.5 Wiring: what is real and what is not

| Path | State | Evidence |
|---|---|---|
| Extension → backend analyze | Real HTTP; API executed, editor runtime not | `extension/src/api.ts`; E47 |
| Extension → backend verify | Real HTTP; 4/4 cases correct | E49 |
| Extension → backend repair | Real HTTP; returns empty without AI | E51 |
| Extension → Google login | Manual token paste; incomplete callback | `extension/src/auth.ts:73-74` |
| Web → backend | **No calls** | no fetch/axios in `web/src`; E55 |
| Web → GitHub sign-in | Placeholder client ID | `LandingPage.tsx:7`; E55 |
| Backend → users database | **None** | E58; `auth/service.py:16` |
| Backend → Supabase | **None** | E58 |
| Backend → AI | Gemini/OpenAI HTTP; no key | E50; `analysis/ai.py` |
| Backend → Google tokeninfo | Real HTTP call; no valid token tested | `auth/service.py`; E53 |
| Extension → VS Code | **BLOCKED**; no host | E57 |
| CLI | **Absent**; fake npm command | E56 |

### 3.6 Subsystems

| Subsystem | State | Notes |
|---|---|---|
| Database | NOT IMPLEMENTED | No driver, schema, migration or Supabase client |
| File storage | NOT IMPLEMENTED | No uploads or buckets |
| Background jobs | NOT IMPLEMENTED | Analysis is synchronous |
| Notifications | NOT IMPLEMENTED | No email, push or in-app code |
| Real-time | NOT IMPLEMENTED | Debounced HTTP only |
| Authorization/roles | NOT IMPLEMENTED | A `plan` string only |
| Admin/user management | NOT IMPLEMENTED | No profile CRUD or deletion |
| State management | PARTIAL (client only) | Extension in-memory store; site stateless |
| External services | PARTIAL | Google tokeninfo, Gemini/OpenAI; unconfigured |
| Logging/tracing | NOT IMPLEMENTED | Uvicorn access lines only |
| CI | NOT IMPLEMENTED | No workflows |
| Deployment | PARTIAL | Dockerfiles and Railway config; not built |
| CLI/desktop | NOT IMPLEMENTED | No code or package |

---

## 4. Build, lint, typecheck and test results

| Check | Result |
|---|---|
| Backend unit tests | **Pass** — 30/30 in 0.13 s |
| Backend live health | **Pass** — 200 |
| Backend analyze | **Pass** — 6 issues on `buggy_example.py` |
| Backend verify | **Pass** — 4/4 |
| Backend e2e speed | **Pass** — 0.06 s first, 0.019 s cached; fixes parse |
| Backend repair | **No repair** — `fix_code: null`; test passes only because it checks verify/health |
| Live feature suite | **7/8** — AI plain-English check fails; exit 1 |
| Web typecheck/build | **Pass** — `tsc -b && vite build` |
| Web lint | **Pass** — 0 warnings, 0 errors |
| Extension typecheck/compile | **Pass** — `tsc -p ./` |
| Extension lint | **Fail** — `eslint: not found`, exit 127 |
| VS Code runtime | **BLOCKED** — no host |
| CLI | **NOT IMPLEMENTED** — no package; fake npm command |

Dependencies were already installed in this environment from the existing lockfiles; no package was added or upgraded for this pass. The build and test commands above used those installed trees.

---

## 5. Local run: how far it gets

The app was run locally without remote credentials.

| Surface | Result | Where it stops |
|---|---|---|
| Backend dev server | Starts; `/health` 200 | Works for rules, verify and CORS |
| Web dev server | Starts; landing 200 | Sign-in is a placeholder; `/scan` is disabled |
| Production backend mode | Starts on 8010; health 200 | No-token analyze/auth both 401; CORS allowlist works |
| Extension | Compiles | No VS Code host; cannot activate or test the editor flow |
| Auth | Dev bypass works; invalid token 401 | No real sign-up; no database; no GitHub route |
| AI | Rules only | No AI key and no local model; repair empty |
| Database | None | In-memory users; no persistence or RLS |
| CLI | None | `npx codle@latest` runs an unrelated package |

The furthest working customer workflow is: open the landing page, open the disabled scan page, and call the rules API directly. A normal customer cannot sign up, persist an account, scan in the browser, get AI help, or install a real CLI.

---

## 6. Complete feature inventory

Status key: **VW** verified working · **PW** partially working · **BR** broken · **MS** mocked/simulated · **NI** not implemented · **BU** blocked/unverifiable.

The status cell carries one status. Notes in parentheses are not a second status. Counts use the two-letter status.

### A. VS Code extension

| # | Capability | UI | FE | BE | DB | Refresh | Multi-user | Bad input | Net fail | Feedback | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Activate, status bar, issue count | Y | BU | – | – | N | BU | – | P | P | **BU** |
| 2 | Debounced analysis on edit | Y | BU | Y | – | Y | Y | P | P | Y | **PW** (race, no cancel) |
| 3 | Rules engine | Y | BU | Y | – | Y | Y | P | Y | Y | **PW** (accuracy gaps) |
| 4 | AI deep analysis | Y | BU | BU | – | – | – | – | N | N | **BU** (no key; production-free users never get it) |
| 5 | Severity underlines | Y | BU | Y | – | N | – | – | – | – | **BU** |
| 6 | Loading shimmer | Y | BU | – | – | – | – | – | – | P | **BU** |
| 7 | Hover card + plain-English explanation | Y | BU | Y | – | Y | – | – | – | Y | **BU** |
| 8 | Accept fix (one click) | Y | **BR** | Y | – | – | – | P | P | Y | **BR** (E14) |
| 9 | Decline/dismiss issue | Y | BU | – | – | N | – | – | – | P | **BU** (not persisted) |
| 10 | Next issue / auto-advance | Y | BU | Y | – | – | – | – | – | Y | **BU** |
| 11 | Analyze current file command | Y | BU | Y | – | – | – | – | P | Y | **BU** |
| 12 | Post-apply verify + rollback | Y | P | P | – | – | – | P | Y | Y | **PW** |
| 13 | Auto-repair (missing import/var) | Y | P | P | – | – | – | – | P | Misleading | **MS** (E20) |
| 14 | Google sign-in | Y | **BR** | P | N | N | P | P | N | P | **BR** |
| 15 | Dev mock login | Y | P | P | – | P | – | – | – | P | **PW** (dev only) |
| 16 | Logout / settings | Y | BU | – | – | Y | – | – | – | P | **BU** |
| 17 | Offline/401 handling | Y | P | – | – | – | – | – | P | Wrong message | **PW** |
| 18 | Multi-file / identical files | Y | BU | P | – | – | P | – | – | – | **BU** (E32) |
| 19 | Plain-English `layman` text | Y | BU | P | – | – | – | – | – | – | **BU** (AI only) |
| 20 | A* best-path plan | Y | BU | Y | – | Y | – | – | – | – | **VW** (API level, E31) |

### B. Backend API

| # | Capability | Interface | Backend | DB | Refresh | Multi-user | Bad input | Feedback | Status |
|---|---|---|---|---|---|---|---|---|---|
| 21 | `GET /health` | Y | Y | – | Y | Y | – | Y | **VW** |
| 22 | `POST /analyze` contract | Y | Y | – | Y | Y | P | Y | **VW** |
| 23 | Request validation / size limits | Y | P | – | – | – | P | Y | **PW** (no size cap) |
| 24 | `POST /analyze/verify` | Y | P | – | – | Y | P | Y | **PW** (E21) |
| 25 | `POST /analyze/repair` | Y | BU | – | – | – | P | P | **PW** (no AI) |
| 26 | Google login | Y | P | N | N | N | P | Y | **PW** (valid token untested) |
| 27 | `/auth/me` | Y | P | N | N | N | P | Y | **PW** |
| 28 | JWT issue/decode | – | P | – | N | P | P | – | **PW** (E11/E12) |
| 29 | Users / accounts persistence | – | N | N | N | N | – | – | **NI** |
| 30 | Rate limiting | – | P | – | N | P | Y | Y | **PW** (E10) |
| 31 | Response cache | – | P | – | N | Y | – | – | **PW** (memory risk) |
| 32 | Large-file chunking | – | P | – | – | – | Y | – | **PW** (E30) |
| 33 | CORS allowlist | – | Y | – | Y | Y | Y | Y | **VW** |
| 34 | Config validation | – | P | – | – | – | Y | Y | **PW** (secret default) |
| 35 | Logging / tracing | – | N | – | – | – | – | N | **NI** |
| 36 | Plans / billing | Y (copy) | N | N | N | N | – | – | **NI** |
| 37 | Privacy / consent / deletion | Y (none) | N | N | N | N | – | – | **NI** |

### C. Marketing site

| # | Capability | UI | FE | BE | Refresh | Mobile | Bad input | Status |
|---|---|---|---|---|---|---|---|---|
| 38 | Landing page | Y | Y | – | Y | Y | – | **VW** (E23) |
| 39 | Navigation / anchors | Y | Y | – | Y | Y | – | **VW** |
| 40 | GitHub sign-in | Y | N | N | – | P | – | **BR** (E25) |
| 41 | Pricing section | Y | Y | – | Y | Y | – | **PW** (display only, "Soon") |
| 42 | Copy `npx codle@latest` | Y | Y | – | – | Y | – | **BR** (E26) |
| 43 | Free paste-to-scan | Y (stub) | N | N | – | Y | – | **NI** |
| 44 | Waitlist / early access | N | N | N | – | – | – | **NI** |
| 45 | Unknown route / 404 | N | N | – | – | – | – | **NI** (E29) |
| 46 | Responsive layout | Y | Y | – | Y | Y | – | **VW** (390 px, no overflow) |
| 47 | Brand fonts | Y | N | – | N | – | – | **BR** (404) |
| 48 | Accessibility | Y | P | – | Y | P | – | **PW** (unverified) |
| 49 | SPA direct routes on a host | Y | Y | – | – | – | – | **PW** (no host config) |

### D. Operations

| # | Capability | Status |
|---|---|---|
| 50 | Backend Docker image | **BU** (not built) |
| 51 | Railway deploy | **BU** (no credentials) |
| 52 | Website deploy | **NI** (no config) |
| 53 | Env var management | **PW** (documented; unsafe defaults) |
| 54 | CI | **NI** |
| 55 | Dependencies | **PW** (E27; unpinned majors; unused deps) |
| 56 | Extension packaging / Marketplace | **NI** (no README, LICENSE, icon, vsce) |
| 57 | Monitoring / alerts | **NI** |

**Counts:** 7 VW · 20 PW · 5 BR · 1 MS · 11 NI · 13 BU. Total 57.

---

## 7. Findings ranked by severity

Full finding text and evidence E1–E41 are in `docs/AUDIT-2026-12-08.md`. This table is the consolidated index. All file references are source reads; all E-references were executed unless marked code-inspected in the annex.

### P0 — release blockers

| ID | Finding | Evidence / file |
|---|---|---|
| F-01 | Website sign-in is a GitHub placeholder; no OAuth route | `web/src/pages/LandingPage.tsx:7`, `ScanPage.tsx:5`, `call-to-action.tsx:6`; E25, E55 |
| F-02 | Extension login is manual token paste; no callback handler | `extension/src/auth.ts:73-74`; annex |
| F-03 | Accounts are in-memory; lost on restart and not shared | `backend/app/auth/service.py:16`; E12 |
| F-04 | Rule fixes are fragments but the editor replaces whole lines | `extension/src/safeApply.ts:198-203`; E14 |
| F-05 | “Auto-repaired” is shown when only a comment was added; the issue is then hidden | `extension/src/extension.ts:367`; E20 |
| F-06 | Anti-loop filter skips any line containing “Codle” | `backend/app/analysis/rules.py:450,579`, `ai.py:140`; E17/E18 |
| F-07 | AI is off for production free users; failures are silent | `backend/app/routers/analyze.py:48`, `analysis/ai.py:247-248,282-283`; E13/E50 |
| F-08 | Unsafe defaults: default signing key, development env, 30-day tokens | `backend/app/config.py:8`; E11 |
| F-09 | `/analyze/repair` has no rate or plan gate | `backend/app/routers/analyze.py:65-80`; E10 |
| F-10 | No size or issue caps; 1.1 MB file produced 11,001 issues and 7.49 MB | `backend/app/models.py:14-20`; E9 |

### P1 — high

| ID | Finding | Evidence / file |
|---|---|---|
| F-11 | Rate limits are per process, spoofable and not applied to repair/verify | `backend/app/rate_limit.py`; E10 |
| F-12 | No logging, request IDs, error trail or metrics | no logger config; E13 |
| F-13 | JS/TS “syntax verification” is bracket counting; CSS false positive | `backend/app/analysis/fix_verify.py`; E21 |
| F-14 | Rule accuracy gaps: CORS form, deep async, font sizes, substring tokens | `backend/app/analysis/rules.py`; E15/E16/E22/E37/E39 |
| F-15 | Extension races and wrong 401 message | `extension/src/diagnostics.ts`, `extension.ts`; code-inspected |
| F-16 | Dismissals and settled lines do not survive reload | `extension/src/diagnostics.ts`; code-inspected |
| F-17 | Source leaves the machine without consent or workspace trust | `extension/package.json`; `models.py:18`; code-inspected |
| F-18 | Hover markdown is trusted and interpolates API/model text | `extension/src/extension.ts`; code-inspected |
| F-19 | Site advertises dead sign-in, fake install, 404 fonts, disabled scan | E25/E26/E24/E29/E55 |
| F-20 | No CI; thin tests; repair test passes with `fix_code: null`; extension lint broken | E46/E51; no workflows |
| F-21 | Dependency advisories and unpinned majors; unused `redis`, `python-multipart` | E27/E36; `requirements.txt:8-9` |
| F-31 | Rate limiter keeps every key forever; 2,002 keys after 1,000 spoofed headers | `backend/app/rate_limit.py:21`; E40 |
| F-32 | Second Accept gate counts errors, so one error can swap for another | `extension/src/safeApply.ts:45-47`; E41 |

### P2 — medium / polish

| ID | Finding | Evidence / file |
|---|---|---|
| F-22 | Cache collisions across identical files overwrite issue IDs | E32 |
| F-23 | Dead code: demo component, icons, hero image, unused methods, unused deps, empty hidden sample | `web/src/components/ui/demo.tsx`, `web/public/icons.svg`, `web/src/assets/hero.png`, `extension/src/auth.ts:14`, `extension/src/api.ts:133`, `samples/.html` |
| F-24 | Large-file chunking sends only one window; 8,000 lines unseen | E30 |
| F-25 | Cache key omits `file_path`; count cache hits toward rate limit | `service.py` |
| F-26 | Auth hardening gaps: no `email_verified`, nonce, `azp`, revocation, refresh | `auth/service.py` |
| F-27 | No SEO tags, canonical, sitemap, 404 page, skip link, terms or privacy | `web/` |
| F-28 | Health check cannot detect missing AI keys, empty users or bad CORS | `backend/app/main.py` |
| F-29 | Multi-replica state is inconsistent; limits multiply | code-inspected |
| F-30 | 30-day JWT; logout is client-only | `auth/service.py` |

---

## 8. Mock, placeholder, dead code and missing states

This table records what looks implemented but does not work, with file and line references.

| File:line | Finding | Status |
|---|---|---|
| `web/src/pages/LandingPage.tsx:7` | GitHub sign-in URL uses a placeholder client ID | Broken |
| `web/src/pages/ScanPage.tsx:5` | Same placeholder sign-in URL | Broken |
| `web/src/components/ui/call-to-action.tsx:6` | Same placeholder sign-in URL | Broken |
| `web/src/pages/ScanPage.tsx:28` | “Coming soon” badge | Stub |
| `web/src/pages/ScanPage.tsx:38` | Textarea is disabled | Stub |
| `web/src/pages/ScanPage.tsx:45` | Analyze button is disabled | Stub |
| `web/src/pages/ScanPage.tsx:48` | Button text says “coming soon” | Stub |
| `web/src/pages/LandingPage.tsx:233` | “GitHub App & VS Code extension coming soon” | Claim |
| `web/src/components/ui/call-to-action.tsx:17` | Copies `npx codle@latest` | Mock/fake command |
| `web/src/components/ui/call-to-action.tsx:64` | Displays `npx codle@latest` | Mock/fake command |
| `extension/src/auth.ts:38-50` | Dev mock login with a literal dev token | Mock |
| `extension/src/auth.ts:73-74` | Asks the user to paste a Google ID token | Incomplete flow |
| `extension/src/extension.ts:352-353` | Comment-only fallback labeled as a fix | Mock |
| `extension/src/safeApply.ts:145-150` | Builds `FIXME(codle)` comment fallback | Mock |
| `backend/app/auth/service.py:16` | In-memory user dictionary | Not persistent |
| `backend/app/routers/analyze.py:24-30` | Development auth bypass accepts no token | Security risk |
| `backend/app/routers/analyze.py:48` | AI only for pro/team or development | Unavailable to free users |
| `backend/app/analysis/repair.py:49-50` | Repair returns `None` when no AI key exists | No repair |
| `backend/app/analysis/ai.py:247-248,282-283` | AI exceptions are swallowed | Silent failure |
| `extension/src/api.ts:133` | `healthCheck` is not called | Dead code |
| `extension/src/auth.ts:14` | `getUser` is not used | Dead code |
| `backend/app/models.py:18` | `project_root` is accepted but never used | Dead field |
| `backend/requirements.txt:8-9` | `python-multipart` and `redis` are unused | Dead deps |
| `web/src/components/ui/demo.tsx` | Unused demo component | Dead file |
| `web/public/icons.svg` | Unused asset | Dead file |
| `web/src/assets/hero.png` | Unused asset | Dead file |
| `samples/.html` | Empty hidden sample | Dead file |

**Missing loading/error states:** the website has no API calls, so it has no loading or error states. The scan page is disabled. The extension has a loading shimmer, but a 401 is reported as “Can't reach the backend” and no re-auth is offered. `api.verify` and `api.repair` return `undefined`/`null` on failure, so callers cannot distinguish a network error from a valid empty result.

**Broken imports:** none found. `tsc -b`, `vite build` and `tsc -p` all pass with no unresolved imports.

**Hardcoded responses / mock API:** the website product mock is static; the site does not call the backend. The backend rules are real, not hardcoded. The fake parts are the sign-in, the scan page, the install command and the dev login.

---

## 9. Committed credential-shaped strings and secret scan

No live Supabase, GitHub or xAI credential is in the tracked tree. `.env` and `backend/.env` are absent; `.gitignore:7-8` ignores them. `backend/.env.example` contains placeholders only.

The scan found these credential-shaped strings. Values are **not** repeated here.

| File:line | Type | Risk |
|---|---|---|
| `samples/buggy_example.py:3` | Hardcoded API-key-shaped literal | Sample fixture, not a live key; scanners and readers can mistake it for one |
| `samples/normal_app.py:19` | Database URL with an embedded password | Sample fixture, not a live database; committed credential-shaped string |
| `backend/app/config.py:8` | Default JWT signing-key literal | Unsafe production default; server starts with it (E11) |
| `extension/src/auth.ts:40` | Hardcoded dev token literal | Dev-only mock; not a real credential |
| `web/package-lock.json:1425` | npm integrity hash | False positive; not a credential |

The pattern scan for JWT, `sk-`, `AIza`, GitHub token and private-key shapes found no live key. The only match was the npm integrity hash. The six Supabase/GitHub/xAI names were absent from the shell; no value was printed.

---

## 10. Blocked items and exact missing inputs

| Item | Status | Exact missing input |
|---|---|---|
| Supabase tables and row counts | **BLOCKED** | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| Supabase auth providers | **BLOCKED** | same three |
| Supabase storage buckets and policies | **BLOCKED** | same three, plus `SUPABASE_DB_URL` for policies |
| Real user count | **BLOCKED** | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| Live database persistence | **BLOCKED** | same |
| Live RLS policies | **BLOCKED** | `SUPABASE_DB_URL` or dashboard access |
| Multi-user isolation | **BLOCKED** | a live database and two test users |
| GitHub OAuth | **BLOCKED** | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |
| AI analysis and repair | **BLOCKED** | `XAI_API_KEY` or a local endpoint/model |
| Local-model AI | **BLOCKED** | no local model or endpoint on this VM; build task |
| VS Code runtime | **BLOCKED** | no `code` host |
| Docker/Railway deploy | **BLOCKED** | no Docker binary or Railway credentials |
| CLI publish | **BLOCKED** | `codle-cli` is not published; npm 404 |
| Windows installer/signing | **BLOCKED** | no Windows host or certificate |

These are not passes. They are marked **BLOCKED / UNVERIFIABLE** with the missing input named.

### 10.1 Multi-user, refresh, authorization and RLS

- **Live multi-user:** BLOCKED. It requires a working Supabase project and at least two real users.
- **Refresh persistence:** BLOCKED for the live product. Code inspection shows in-memory users, dismissals and settled lines; a reload clears them. This is not a live pass.
- **Authorization:** only a `plan` string; no roles, admin checks or per-user records. This is code-inspected, not live.
- **RLS:** no RLS policy exists in the repository and no live project was reachable. BLOCKED.

---

## 11. What a real customer would experience today

1. Open the landing page. It looks complete and builds correctly.
2. Click **Continue with GitHub**. GitHub shows an unknown-client page because the client ID is a placeholder.
3. Click **Try a free scan**. The page says “coming soon”; the input and button are disabled.
4. Install the VS Code extension? It compiles, but there is no packaged `.vsix` and no Marketplace listing. With a manual F5 host, the runtime was not tested.
5. If the backend is run locally, the extension can call the rules API. AI is unavailable; repair is empty.
6. Accept a rule fix. The annex shows 1 of 6 fixes correct; 5 fail, mangle or only annotate. The editor path is unverified because no VS Code host exists.
7. Run `npx codle@latest`. It installs the unrelated “code for kindle” package.
8. Sign in with Google in the extension. It opens a browser and asks for a pasted ID token; there is no callback handler.

The backend rules, health, verify and CORS paths work. The customer journey does not.

---

## 12. What changed and how it was verified

**Changed:** added this consolidated `AUDIT_REPORT.md`. The detailed annex `docs/AUDIT-2026-12-08.md` gained section 15 with the current E42–E59 evidence. No application code, schema, configuration or production data was modified.

**Verified:** backend unit tests (30/30), backend live health/analyze/verify/e2e, web build and lint, extension compile and lint (lint fails), live feature suite (7/8), production auth/CORS, browser landing and scan page, npm package/CLI lookup, repo and dead-file checks, and the secret-pattern scan.

**Still open:** the blockers in section 10. The largest are the missing live Supabase project, no working sign-in, no persistent accounts, no AI/local model, no VS Code host, and no published CLI.

---

## 13. Final verdict

**NOT READY.** Codle has a working rules-analysis backend and a clean marketing page, but it is not a product a customer can sign up for, use, and return to. The critical path fails at sign-in, database persistence, browser scan, AI, repair and installation. Fix the P0 findings before any customer launch.
