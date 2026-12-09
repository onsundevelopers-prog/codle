# Codle website

Landing page, GitHub sign-in callback and live dashboard for Codle.

```bash
cd web
npm install
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies `/api` to
`http://127.0.0.1:8000`.

Routes:

- `/` — product overview and current limits.
- `/scan` — sign-in entry point.
- `/login` — starts GitHub OAuth through the backend.
- `/auth/callback` — stores the Codle session from the URL fragment in
  `sessionStorage`.
- `/dashboard` — live profile, GitHub status, repository picker, repository
  scans, findings, SQL schema scans and table search.

The dashboard has no sample scan data. Empty states remain empty. A complete
GitHub consent callback, private-repository access, live database inspection,
payments and a hosted deployment were not verified.

The desktop screenshot is a development renderer populated with sample findings
and is labeled as such.
