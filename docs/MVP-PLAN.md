# Codle — 7-Day MVP Build Plan

## Day 1: Foundation ✅

- [x] Monorepo scaffold (`backend/`, `extension/`, `docs/`)
- [x] FastAPI project with health check
- [x] VS Code extension boilerplate
- [x] README + quick start

## Day 2: Backend Intelligence

- [x] Rule-based analysis engine (secrets, SQL injection, eval, etc.)
- [ ] Wire ESLint/Ruff as subprocess analyzers
- [ ] Redis caching for repeated snippets
- [ ] Rate limiting per user

## Day 3: VS Code UX

- [x] Real-time debounced analysis on edit
- [x] Diagnostic underlines with severity mapping
- [x] Click-to-explain webview panel
- [x] Code actions (explain + apply fix)
- [ ] Hover provider with quick summary

## Day 4: Authentication

- [x] Google OAuth flow (token exchange)
- [x] JWT session management
- [x] Dev-mode bypass for local testing
- [ ] Register Google Cloud OAuth app
- [ ] URI handler for `vscode://codle.codle/auth/callback`

## Day 5: AI Layer

- [x] OpenAI integration for deep analysis
- [ ] Prompt tuning per language
- [ ] "Did you mean?" naming suggestions
- [ ] Next-step recommendations (Pro feature stub)

## Day 6: Polish + Pro Features

- [ ] Performance advisor (Big-O hints)
- [ ] Security scanner expansion (Semgrep rules)
- [ ] Code consistency engine (team config file)
- [ ] Status bar metrics (issue count by severity)
- [ ] Onboarding full-project scan command

## Day 7: Ship

- [ ] End-to-end testing with sample repos
- [ ] Package VS Code extension (.vsix)
- [ ] Deploy backend (Railway / Fly.io / Render)
- [ ] Landing page + waitlist
- [ ] Publish to VS Code Marketplace (unlisted beta)

---

## Architecture recap

```
VS Code Extension (thin client)
    ↓ debounced snippets
FastAPI Backend
    ↓
Rules Engine + OpenAI (optional)
    ↓
Structured issues → Diagnostics + Panel
```

## Success criteria for MVP launch

| Metric | Target |
|--------|--------|
| Analysis latency | < 2s per edit |
| Rule coverage | 10+ built-in rules |
| Auth flow | Google login works E2E |
| Fix rate | 50%+ suggestions have apply-able fix |
| Beta users | 10 friends/colleagues testing |

## Branding (Day 8 stretch)

- Logo: shield + code bracket motif
- Colors: deep navy `#0F172A`, accent green `#52C41A`, critical red `#FF4D4F`
- Tagline: *Write better code, instantly.*
