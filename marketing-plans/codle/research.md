# Codle — research record (INIT)

**Date:** 14 December 2026
**Client:** Codle (repository `onsundevelopers-prog/codle`)
**Prepared by:** Freebuff, acting as fractional marketing lead
**Plan version:** 1.0

## 1. What was read

| Source | What it establishes |
| --- | --- |
| `README.md` | Product scope, what works, what is blocked, hosted status |
| `docs/CODLE_COMMERCIAL_STRATEGY.md` | First segment, value proposition, pricing hypothesis, GTM sequence |
| `docs/CODLE_CURRENT_STATE_AUDIT.md` | Verified vs partial vs not implemented, endpoint list |
| `docs/CODLE_FINAL_READINESS_REPORT.md` | 20 acceptance criteria, verdict "not ready for public customers" |
| `docs/BUILD-STATUS.md` | Repair refusal results, desktop E2E evidence, blockers |
| `docs/VSCODE-EXTENSION-ROADMAP.md` | Extension status and the advertising rule |
| `web/src/pages/LandingPage.tsx` | Live positioning and claims |
| `extension/package.json` | Marketplace metadata, commands, backend default |
| `backend/app/analysis/rules.py` | Real rule ids, severities, messages, fixes |
| `.env.example` | Required production configuration |

## 2. Verified product facts

- Local project scanning through the backend works.
- Findings carry rule id, file, line, severity, impact and suggested fix.
- A real public scan read `OWASP/NodeGoat`: 40 files, 79 findings.
- The 19-line `samples/buggy_example.py` produces 6 findings.
- Repair refuses unsafe patches. Of 6 sample findings, 5 fixes are refused and 1 (console statement) is applied and syntax-verified.
- Backup, atomic write, syntax check and restore on failure exist.
- VS Code diagnostics and code actions compile. No extension-host run is recorded.
- The CLI builds and its tests pass. It is not on npm.
- The desktop app completed a real Electron E2E run. It is not signed or distributed.
- GitHub OAuth start/callback code exists. No real consent callback completed.
- SQL migration parsing and table search work on tested DDL.
- The web dashboard exists. Hosted deployment and hosted database are not verified.
- No billing, teams, audit log, queue, cancellation, incremental scan, telemetry or analytics.

## 3. Marketing state

| Item | State |
| --- | --- |
| Landing page | Rewritten 14 Dec 2026. Honest, specific, real capture, limits section |
| Domain | Not confirmed |
| Hosted site | Not deployed |
| Email list | None found |
| Blog / content | None found |
| Social accounts | None found in repo |
| Analytics | None found |
| Customers | None |
| Case studies | None |
| Pricing page | Plans section only; "Pro is not for sale" |
| Marketplace listing | Not published |
| npm listing | Not published |
| Demo video | None found |
| Press / launch history | None found |
| Partner / agency list | None found |

## 4. Positioning in the repository

Landing page eyebrow: **"Rule-backed code review in VS Code"**

Landing page headline: **"See the problem. Understand the rule. Apply the fix."**

The extension manifest still says: **"Grammarly for Software Engineering — real-time AI code quality"**. This contradicts the page and the product's own limits. Fix before any Marketplace listing.

## 5. Market data used

| Figure | Value | Source | Confidence |
| --- | --- | --- | --- |
| Professional developers worldwide | 36.5 million (early 2025) | SlashData, global developer population | Medium |
| All developers worldwide | 47.2 million (early 2025); 48.4 million (Q3 2025) | SlashData | Medium |
| VS Code regular use | 70.9% of 2026 Stack Overflow respondents (n = 13,193, multi-select) | Stack Overflow Developer Survey 2026 | Medium; self-reported and sample-skewed |
| Visual Studio + VS Code monthly active developers | 50 million combined (May 2025) | Microsoft | Vendor claim; no split published |
| VS Code Marketplace listings | 161,397 (8 Dec 2026) | Marketplace public query, as reported | Medium |

## 6. Assumptions used because INIT data was not available

These are placeholders, not findings. Each one changes the sections named.

1. **Team:** one founder who does product and engineering, plus occasional contract help. No marketer. (§3, §9, §11)
2. **Marketing time:** 8 hours per week from the founder. (§9)
3. **Cash budget:** at most $150 per month, plus a $25 experimental layer. No funding round confirmed. (§3, §8, §10)
4. **Goal:** reach a defensible first paid cohort, not a venture-scale revenue number, in 12 months. (§1, §10)
5. **Geography:** English-first self-serve markets. No localization in year 1. (§2, §4)
6. **Product dependency:** a hosted scan path and a Marketplace extension are possible within 90 days. If not, the plan shifts right by one quarter. (§9)

## 7. Missing data that the plan cannot invent

- Current bank balance, runway and funding plans.
- Actual monthly spend.
- Founder's available hours.
- Domain and brand assets.
- Email provider, analytics provider and CRM.
- Keyword volumes for target search terms.
- Competitor pricing checks done this quarter.
- Any customer or design-partner conversations.
- Conversion rates at any funnel step.
- Churn, ARPC, CAC, LTV.

All of these appear in §13 as open decisions.

## 8. Source notes

- Repository claims are treated as verified only where the repository records an executed check.
- No customer name, revenue figure, time saving or adoption number is invented in the plan.
- Market figures are labeled with source and confidence. They are used for sizing, not for promises.
