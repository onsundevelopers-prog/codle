# Codle Commercial Strategy

> Update (December 17, 2026): the 90-day plan now targets solo developers
> and indie builders first, with a free core, a no-sign-in browser demo and a
> planned Pro plan at $9/month when it ships. The team/agency segment below
> stays a later phase. See `docs/CODLE_MARKETING_PLAN.md` and
> `docs/CODLE_DEVELOPMENT_PLAN.md`.

## Recommended first segment

**Small software companies and agencies with 3–30 developers that maintain
several repositories.**

Why this segment:

- Onboarding and code review time is a visible cost.
- They have enough repositories for schema and code discovery to be useful.
- They buy tools through a short trial, not a long enterprise procurement.
- Agencies have repeated client-repository onboarding, a concrete pain Codle
  can measure.
- They can share one Team workspace without requiring enterprise controls on day
  one.

Do not start with every developer. A single developer has a low willingness to
pay and many free alternatives. Do not start with large enterprises; SSO, custom
contracts and security review would delay a working product.

## Value proposition

> Codle shows a new team what a repository contains, what is risky, and what to
> fix first — in the dashboard and in VS Code.

Measurable promises:

- Time to first repository finding.
- Files and tables discovered per scan.
- Findings with file/line evidence.
- Time saved during onboarding, measured by a customer survey.
- Repeat-scan reduction in selected findings.

Do not promise an unmeasured percentage time saving.

## Differentiation

1. Code and database-schema discovery in one workspace.
2. Evidence-backed findings, not a chat answer with no file reference.
3. VS Code diagnostics and Quick Fixes, not a web-only report.
4. SQL migration understanding for teams that use Supabase/Postgres.
5. A narrow onboarding workflow that is fast to try.

The moat must become workflow data and team trust, not a generic AI wrapper.
Many competitors can call a model. Fewer can produce reliable repository and
schema context with clear permissions.

## Pricing hypothesis

These are hypotheses. No checkout or entitlement code exists.

| Plan | Price | Limits | Purpose |
| --- | --- | --- | --- |
| Free | $0 | 1 project, 3 scans/month, public repos, basic rules | Prove value on a real repo |
| Pro | $24/developer/month | 10 projects, 100 scans/month, private repos, editor diagnostics | Individual professional |
| Team | $59/developer/month | Shared projects, team scans, history, priority queue | 3–30 developer company |
| Enterprise | Custom | SSO, audit export, custom retention, dedicated support | Later stage |

Annual billing can discount 15–20%. Do not add a paywall that blocks a user from
seeing their first real finding.

## Cost model before launch

Estimate monthly variable cost per active user:

- API compute: one small container, $10–40 shared.
- Managed Postgres: $0–25 for an early project; higher with storage.
- Source archive bandwidth: normally low for small repositories.
- GitHub API: no direct charge, but quota and rate limits are real.
- AI explanation: only for paid plans; cap tokens and cache explanations.
- Queue/worker: delay until scans are slow enough to justify the cost.
- Error monitoring and email: $0–30 early.

Do not introduce paid infrastructure before a measured need. The current local
SQLite slice has near-zero variable cost but cannot serve multiple tenants.

## Go-to-market sequence

1. Ten design-partner repositories from agencies or small product teams.
2. Run a real scan and schema scan; record coverage and failures.
3. Interview users about the first three findings and the time to understand
   them.
4. Measure repeat use and scan completion.
5. Charge only after the value is repeatable.
6. Publish a transparent security page and data-retention policy.
7. Add a VS Code onboarding path before broad paid acquisition.

## Commercial metrics

- Activation: repository connected and first scan complete.
- Time to first finding.
- Scan success rate.
- Weekly active repositories.
- Findings marked useful.
- Suggestion acceptance rate, once suggestions exist.
- Free-to-paid conversion.
- Gross margin after AI and compute.
- Churn by segment.

## Not implemented

- Payment provider and checkout.
- Subscription records and entitlements.
- Usage metering and invoices.
- Team invitations and roles.
- Sales materials and measured customer results.
- A verified hosted service.

## Decision

Build the paid product for small teams and agencies, with public-repository
self-serve onboarding first. Do not claim $1M ARR or product-market fit. Those are
outcomes to measure after real usage.
