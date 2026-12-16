# Codle website

Landing page, GitHub sign-in and live dashboard for Codle. Production runs at
<https://codle-snowy.vercel.app>.

```bash
cd web
npm install
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies `/api` to
`http://127.0.0.1:8000`.

Routes:

- `/` — product overview, real finding example and plans. Pro is not for sale.
- `/scan` — sign-in entry point.
- `/login` — GitHub device sign-in. Shows a code, waits for approval, stores
  the Codle session and opens the dashboard.
- `/auth/callback` — stores the Codle session from the URL fragment and clears
  it from the address bar.
- `/dashboard` — live profile, GitHub status, repository picker, repository
  scans, finding detail (evidence, explanation, impact, fix advice), SQL
  schema scans, table search and AI provider settings.

The session token is stored in `localStorage` under `codle.session.v1`. Codle
renders no user HTML and loads no third-party scripts.

The dashboard has no sample scan data. Empty states remain empty. GitHub
reconnect uses the device flow first and falls back to the redirect flow.

Limits: billing, teams, live database catalog inspection and private-repository
access are not offered. See [project status](../docs/PROJECT_STATUS_2026-12-15.md)
and [Vercel deployment](../docs/VERCEL_DEPLOYMENT.md).
