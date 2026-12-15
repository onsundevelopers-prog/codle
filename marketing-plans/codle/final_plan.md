# Codle — 12-month marketing plan

**Version:** 1.0 (draft for founder review)
**Date:** 14 December 2026
**Scope:** Codle, local-first rule-backed code review and safe repair
**Stage:** pre-launch development build. No hosted deployment, no customers, no billing.
**Basis:** repository inspection on 14 December 2026. No client intake call, analytics export or customer data was available.

> **Read this first.** This plan uses five stated assumptions: a solo founder, 8 marketing hours per week, at most $150 per month of cash spend plus a $25 experimental layer, an English-first self-serve market, and a hosted scan path within 90 days. If an assumption is wrong, the sections named in `research.md` §6 change. No customer, revenue or savings figure in this plan is invented. Targets are labeled as targets.

**Contents**

1. Executive summary
2. Strategic frame
3. Current state
4. Acquisition
5. Activation
6. Retention
7. Referral
8. Revenue
9. 90-day roadmap
10. 12-month outlook
11. Marketing operations stack
12. Tactical idea bank
13. Measurement, RACI, open decisions and appendix

---
## 1. Executive summary

Codle has a working analysis core and no market yet. The product is not deployed, the VS Code extension is not in the Marketplace, billing is not connected and there are no customers. This plan therefore does not start with campaigns. It starts with the smallest proof that a stranger can install Codle, see a real finding and apply a fix that is checked before it is written. Traffic sent before that point would reach a sign-up that does not work.

### The three big bets

**1. Make the checked fix the story, not the finding.**
Every code review tool shows a warning. Codle shows the rule, the line and the consequence, then refuses a patch that would break the file. In the 19-line sample, 5 of 6 suggested fixes are refused and 1 is applied and verified. That refusal is the most credible thing the product does. It becomes a 60-second demo, the first Marketplace screenshot and the first line of every sales conversation.

**2. Win the "review the code AI wrote" wedge.**
The rule set already catches defects that are common in AI-generated code: inverted authentication, tokens in `localStorage`, unsafe HTML injection, shell injection, disabled TLS checks, hardcoded secrets and SQL built from strings. This is a sharper entry point than "another linter". The category line stays **"Rule-backed code review in VS Code"**. The campaign line is narrower: *the review layer for code you did not write by hand.*

**3. Distribution before demand creation.**
The VS Code Marketplace, the documentation and ten hand-picked design partners are the channels. Paid acquisition is off for 12 months. At the current price hypothesis, one paying team does not repay the cost of paid acquisition. Organic compounding is the only route that fits the budget.

### 90-day priorities

1. Make the sign-up path work, or replace "Start free" with an honest waitlist.
2. Publish the extension to the Marketplace after one extension-host test, and fix the misleading listing text first.
3. Record one 60-second demo: scan, finding, refused patch, safe fix.
4. Run real scans for 10 design partners and publish 3 case notes with permission.
5. Publish 4 cornerstone pages tied to real rules and real examples.
6. Do one Show HN launch after the install path works, not before.

**90-day targets (planning targets, not forecasts):** 500 Marketplace installs, 50 weekly active repositories, 10 design-partner conversations, 3 published case notes and 1 paid-pilot conversation.

### 12-month outcome

**Targets, low confidence:** 5,000 installs, 300 weekly active repositories, 5 paying teams and $600–$1,900 MRR. The revenue target is deliberately small. It tests willingness to pay. It does not fund the company.

The honest arithmetic: at 8 founder hours per week, the blended marketing cost is about $1,908 per month, or $22,900 in year one. Five paying teams would give a blended CAC near $4,580 per team. That only works at team pricing ($59 per developer per month), not at individual pricing ($24). This is why agencies and small teams are the first segment, and why referral and retention matter more than top-of-funnel volume. See §8.

### What this plan will not do

- No paid search, paid social or sponsorship in year one.
- No affiliate or referral program before retention is measured.
- No enterprise sales, SOC 2 programme or sales team.
- No "AI code review" head-term SEO campaign against funded competitors.
- No customer logos, savings percentages, user counts or funding claims that cannot be shown.
- No Product Hunt launch before the Marketplace and sign-up work. A launch spike against a broken funnel is wasted.

### The decision that matters most

The product is currently local-first, and the extension expects a backend at `http://127.0.0.1:8000`. A developer who cannot run a Python API will not reach the first finding. Either ship a hosted scan path (with a clear data policy) or bundle the engine into the desktop app. Marketing cannot fix this with copy. Until it is fixed, the plan can only acquire design partners who will tolerate setup. That is a valid 90-day strategy, but it is not self-serve growth.

---
## 2. Strategic frame

### 2.1 Category and position

Codle competes in code review and static analysis. That category is crowded and the buyer already has free tools. The position is not "better AI review". It is **rule-backed review with a repair you can trust**.

The category line, quoted from the live page, is:

> **Rule-backed code review in VS Code.**

The message, also quoted from the page, is:

> **See the problem. Understand the rule. Apply the fix.**

Positioning statement, for internal use:

> For developers who ship code they did not fully read — especially code generated with AI — Codle is a VS Code extension that reviews the open file against explicit rules and applies a fix only after a syntax check. Unlike tools that stop at a warning, Codle shows the rule, the line and the consequence, and refuses a patch that would break the file.

Three claims carry the position. Each one must stay provable:

1. **Rule-backed.** Every finding names a rule id, a file and a line. No AI is required.
2. **Checked.** A fix is written only after a syntax check. A failed check restores the file.
3. **Local-first.** The code goes to the API the user runs, not to a hosted service. This changes if a hosted path ships, and the page must change with it.

### 2.2 Who it is for

| Segment | Description | Why they buy | Status |
| --- | --- | --- | --- |
| **Primary: small product teams** | 3–30 developers, GitHub, VS Code, Python/JS/TS, several repositories | They review a lot of code, have no security team, and cannot read every AI-generated change | First 12 months |
| **Primary: agencies** | 5–50 people, many client repositories, repeated onboarding | Every new client repo needs a fast risk read; a missed secret or SQL injection is a liability | First 12 months |
| **Secondary: individual developers** | One developer, own projects, AI-assisted | Free tier; distribution and word of mouth | Always |
| **Anti-ICP: enterprise** | 500+ developers, SSO, procurement, SOC 2 | Needs controls that do not exist | Not before year 2 |
| **Anti-ICP: non-GitHub teams** | GitLab, Bitbucket, Azure DevOps only | The hosted scan path is GitHub-first | Not in year 1 |
| **Anti-ICP: JetBrains users** | IntelliJ, PyCharm, WebStorm | No plugin | Not in year 1 |

The commercial strategy document recommends small companies and agencies with 3–30 developers. This plan keeps that segment. It adds a sharper buying trigger: **the team has started shipping AI-generated code and does not fully review it.** That trigger is current, specific and easy to test in a conversation.

### 2.3 Market-quality gate

| Axis | Score | Reasoning |
| --- | --- | --- |
| Problem size | Large | A leaked key, SQL injection or inverted auth check can cost a company real money and trust |
| Frequency | High | Code review happens every day; AI-generated code increases the volume |
| **Quadrant** | **Large × frequent** | The best quadrant for compounding marketing |

The quadrant is good. The category is not. Free tools already cover much of the surface, and "another linter" is a small perceived problem. The marketing job is to make the **trust gap** visible: finding a defect is common; getting a fix that is safe to apply is not. That is the problem Codle can own.

A second tension must be named: the buyer who feels the pain most (a CTO after an incident) is not the buyer who installs a VS Code extension (an individual developer). The plan sells to the developer first and gives the team buyer a reason to pay later: shared rules and review history. Those team features do not exist yet. §13 records this as an open decision.

### 2.4 Market sizing

Figures are estimates. They are for direction, not for a pitch deck.

**Top-down**

- 36.5 million professional developers worldwide (SlashData, early 2025).
- 70.9% of 2026 Stack Overflow respondents use VS Code regularly (n = 13,193, multi-select). Applied to the professional base, that is about 25.9 million developers. This is an upper bound; the survey is not a random sample of all professional developers.
- Filter for the serviceable segment: VS Code, GitHub, Python/JS/TS, team size 3–30, English-first self-serve. Assume 25% of the VS Code base meets these. That gives about 6.5 million developers.
- Filter again for teams that would buy a self-serve tool without SSO or procurement. Assume 20%. **SAM ≈ 1.3 million developers.**

**Bottom-up**

- 10 design partners in 90 days.
- If 30% convert to a paid team of 4 seats at $29, that is 3 teams and $348 MRR.
- To reach $1,000 MRR at 4 seats and $29, Codle needs about 9 paying teams.

**Value-based**

- An agency bills $100–$200 per hour. Saving two hours on a client-repo onboarding is worth $200–$400.
- One prevented secret leak or SQL injection is worth more than a year of a $29 seat.
- This supports $24–$59 per developer per month for teams. It does not support a $99 individual price.

**SOM, 12 months**

- 5,000 installs.
- 300 weekly active repositories.
- 5 paying teams.
- $500–$1,500 MRR.

That is roughly 0.02% of the SAM. It is small on purpose. The first year tests the product and the message, not the market ceiling.

**What is missing:** keyword search volumes, competitor pricing checks and a bottom-up count of agencies. These are open decisions in §13. Do not present the SAM as fact.

### 2.5 Business-model logic

1. **Free extension** builds distribution and trust. No card.
2. **Hosted scans and team features** create the reason to pay: private repositories, shared rules, history, more projects.
3. **Per-seat pricing** fits teams and agencies.
4. **No paywall before the first real finding.** The free user must see value on a real repository before any ask.

The pricing hypothesis in the commercial strategy is Free, Pro at $24 per developer per month, Team at $59 per developer per month, Enterprise custom. No checkout exists. §8 keeps the hypothesis and adds a validation plan.

**Treat the plan as a portfolio.** Buy assets that compound — the Marketplace listing, the docs, the case notes and the rule changelog — not one-off spikes. One asset should pay several times: a cornerstone page ranks in search, becomes a founder post, feeds a design-partner message and supplies the next demo. There is no single move that fixes growth. Run several small bets, keep the ones with a measured result and stop the rest. Attention is earned by being useful, not bought. Every move names its mechanism and its leading indicator; "post more and hope" is not a line item.

### 2.6 Brand voice

Codle sounds like a careful engineer, not a marketer.

**Do**

- Name the rule, the file and the line.
- Say what the product does today and what it does not do.
- Show a refusal. It proves judgment.
- Use short sentences and common words.
- Put the limit next to the claim.

**Do not**

- Say "Grammarly for software engineering". It is vague, it borrows another brand and it promises AI quality the product does not claim.
- Say "AI-powered" when the rules are deterministic.
- Use "seamless", "revolutionary", "supercharge", "10x" or "enterprise-grade".
- Claim a time saving without a measured study.
- Use a customer logo without written permission.
- Hide a gap in a footnote. Put it in the limits section.

**Voice test:** if a sentence could appear on any developer-tool site, rewrite it with a real rule id or delete it.

---
## 3. Current state

*Scored from repository materials. The skill's 17-section rubric file was not present in this workspace, so the 17 areas below are an adapted baseline. Scores are 0–5. They are a starting point for argument, not an audit grade.*

### 3.1 Team, budget and time

| Resource | Current state | Confidence |
| --- | --- | --- |
| Founder | Product, engineering and now marketing | Assumed |
| Marketers | None | High |
| Design | None in-house; contract possible | High |
| Marketing hours | 8 per week (assumed) | Low |
| Cash budget | ≤$150 per month + $25 experimental (assumed) | Low |
| Funding | No round confirmed; no revenue | High |
| Tools | GitHub, Vercel config, Supabase plan, no marketing stack | High |

The binding constraint is **founder time**, not money. Every move in this plan must be one the founder can finish in a week without stopping product work.

### 3.2 Scorecard

| # | Area | Score | Evidence | What would raise it |
| --- | --- | --- | --- | --- |
| 1 | Positioning | 3/5 | Clear page line and message; extension listing still says "Grammarly for Software Engineering" | One position used on page, listing, docs and demo |
| 2 | ICP | 2/5 | Commercial doc names 3–30 dev teams and agencies; no interviews | 10 design-partner conversations |
| 3 | Brand voice | 3/5 | Honest page, specific rule output; no voice guide | One-page voice rules, used in every asset |
| 4 | Website | 4/5 | Rewritten landing page with real capture, limits, plans | Working sign-up or honest waitlist |
| 5 | Product proof | 2/5 | Real capture and real rule output; no demo video, no install path | 60-second demo, Marketplace listing |
| 6 | Content | 1/5 | Documentation only | 4 cornerstone pages, 1 post per week |
| 7 | SEO | 0/5 | No blog, no Search Console, no keyword data | Technical setup plus 6 target queries |
| 8 | Social and community | 0/5 | No accounts found | One founder account, 3 posts per week |
| 9 | Email and lifecycle | 0/5 | No list, no provider, no sequence | 4-email onboarding series |
| 10 | Analytics | 0/5 | No site or product analytics | Privacy-safe event set, one dashboard |
| 11 | Acquisition | 0/5 | No channel activity | Marketplace, docs, design partners |
| 12 | Activation | 1/5 | Landing CTA points at an unverified sign-in; extension needs a local API | Hosted path or bundled engine |
| 13 | Retention | 0/5 | No lifecycle, no reason to return after one scan | Re-scan loop, rule updates, weekly email |
| 14 | Referral | 0/5 | No program, no share moment | One natural share prompt after a verified fix |
| 15 | Pricing and packaging | 2/5 | Hypothesis only; no checkout; Pro marked "not for sale" | 5 paid-pilot conversations |
| 16 | Team and operations | 1/5 | One founder, no marketing ops | A one-page weekly operating rhythm |
| 17 | Budget and tooling | 1/5 | No marketing tools, no spend record | $175/month cap, one tool per job |
| | **Total** | **20/85** | | |

### 3.3 What is already done

- The landing page was rewritten on 14 December 2026. It states what works, shows a real VS Code capture, quotes a real SQL injection finding and lists four gaps.
- The repository has unusually strong proof for a pre-launch product: a real 40-file public scan with 79 findings, a real desktop E2E run, and documented repair refusals.
- The security, deployment, API and testing docs exist. They are credible source material for content.
- The commercial strategy already names the first segment, a pricing hypothesis and a GTM sequence. This plan builds on it rather than replacing it.

### 3.4 What is in flight

| Item | State | Blocker |
| --- | --- | --- |
| Hosted deployment | Config written, never deployed | Hosting account, production secrets |
| GitHub OAuth | Code and tests, no real consent | Callback not completed |
| VS Code runtime | Compiles, not run in an extension host | No host installed |
| Marketplace listing | Not created | Runtime test, publisher ownership |
| Desktop distribution | E2E works | Unsigned; no installer |
| CLI publication | Builds and packs | npm ownership |

Nothing is "in flight" in a marketing sense. No campaign, list or asset is partly shipped.

### 3.5 What is stuck

1. **Hosted product.** No public URL means no self-serve trial and no press-worthy launch.
2. **Authentication.** "Start free" leads to a login path that has not completed a real GitHub consent.
3. **Install path.** The extension is not in the Marketplace, so "install Codle" is not a real instruction.
4. **Activation.** The extension needs a local API at port 8000. Most target users will not do this.
5. **Measurement.** No analytics means no funnel, no CAC and no retention data.

### 3.6 Growth phase

Codle is at **$0 ARR, pre-launch**. The phase model says $0–10K ARR is the grueling phase where the binding constraint is proof, not awareness. A plan that spends on awareness now would buy traffic it cannot convert. The next phase ($10K–100K ARR) begins only after a repeatable paid conversion, which is at least two quarters away.

The honest shape of the next 12 months is **linear, not exponential**: a small number of design partners, a slow content build, one launch spike and a first paid cohort. Any plan that promises a hockey stick at this stage is lying.

### 3.7 Unit economics (scenario, not data)

| Input | Value | Source |
| --- | --- | --- |
| ARPC | $29 per seat per month | Midpoint of $24–$59 hypothesis |
| Gross margin | 85% | Assumed; hosting and AI costs are low |
| Monthly churn | 3% | Assumed for a sticky developer tool |
| LTV per seat | 29 × 0.85 ÷ 0.03 = **$822** | Calculation |
| Blended marketing cost | 8 h/week × $50/h × 4.33 + $175 = **$1,908/month** | Assumption |
| Year-one marketing cost | **$22,900** | Calculation |
| Paying teams needed to break even on marketing | 22,900 ÷ (4 seats × 29 × 12) ≈ **16 teams** | Calculation |

Sixteen paying teams would only recover the marketing cost. That is the real bar, and it is why founder time must be treated as a cost even when no cash leaves the account. At $59 per seat the bar falls to about 8 teams. Team pricing is not a detail; it is the model.

### 3.8 Past work to acknowledge

The repository shows months of careful work that most pre-launch products cannot show: a real scan of a known vulnerable project, a real Electron run with a backend failure and recovery, and a repair engine that refuses five unsafe patches. The marketing should not hide this behind generic claims. It is the proof.

---
## 4. Acquisition

*Stage: strangers become aware. Every move below is tagged with its channel, cost and leading indicator.*

### 4.1 Channel portfolio (70/20/10)

| Layer | Share of effort | Channels | Why |
| --- | --- | --- | --- |
| **Current (70%)** | 5.6 h/week | VS Code Marketplace, documentation, design-partner outbound, founder posts | Highest intent, lowest cost, compounds |
| **Next (20%)** | 1.6 h/week | Cornerstone content, launch moments, GitHub Marketplace app later | Builds the next S-curve before the first plateaus |
| **Experimental (10%)** | 0.8 h/week | One Show HN, one podcast, one community test per quarter | Cheap tests with a kill criterion |
| **Paid** | 0% | None | No budget and no conversion proof |

### 4.2 Channel plan

| Channel | AARRR stage | Status | 90-day move | Cost | Leading indicator |
| --- | --- | --- | --- | --- | --- |
| VS Code Marketplace | Acquisition | Not listed | Publish after one host test; rewrite listing copy | $0 | Impressions, installs, install→scan |
| Docs and SEO | Acquisition | Docs exist, no search pages | Publish 4 cornerstone pages | $0 | Indexed pages, organic clicks |
| Design-partner outbound | Acquisition | No list | 30 contacts, 10 calls, 10 scans | $0 | Calls booked, repos scanned |
| Founder social | Acquisition | No accounts | 3 posts/week on LinkedIn and X; cross-post to dev.to | $0 | Profile visits, demo plays |
| Show HN | Acquisition | Not done | One launch after install path works | $0 | Referred visits, installs |
| GitHub | Acquisition and retention | Repo exists | README badge, release notes, issue templates | $0 | Stars, release downloads |
| Product Hunt | Acquisition | Not done | Defer to Q3 or skip | $0 | Not a priority for developer tools |
| Podcasts | Acquisition | Not done | 2 guest pitches in Q2 | $0 | Downloads, referral code |
| Paid search and social | Acquisition | Not started | **Skip in year 1** | — | — |

### 4.3 The Marketplace is the main channel

The VS Code Marketplace is where the buyer already is. A developer searches "code review", "security", "SQL injection" or "AI code" inside the editor. A listing is free, permanent and compounding. It is also the only place where an install is one click.

**Before publishing:**

1. Run the extension in a real VS Code host. The repository records compilation only. The project's own advertising rule forbids claiming availability before this.
2. Confirm the publisher id `codle` is owned. If not, choose an id that is.
3. Replace the description. The current manifest says *"Grammarly for Software Engineering — real-time AI code quality"*. That is vague, borrows another brand and implies AI capability the product does not lead with. Use: *"Rule-backed code review in VS Code. See the rule, the line and the consequence. A fix is written only after a syntax check."*
4. Add five screenshots: Problems panel with rule ids, hover explanation, diff preview, refused patch, status bar count.
5. Add a 20–30 second GIF of the safe fix. This is the single most important asset.
6. Add a README with install steps, the local backend requirement and the limits.
7. Add a changelog and a support link.
8. Set categories to Linters and Other. Add keywords: code review, static analysis, security, SQL injection, secrets, AI code, Python, JavaScript.

**After publishing:**

- Ask for a rating only after a verified fix, never on install.
- Reply to every review within 48 hours.
- Ship a visible rule update every month. A visible rule update gives users a reason to return.
- Track install→first scan. An install with no scan is a listing or onboarding failure, not a success.

### 4.4 Documentation and search

The site has no blog and no search presence. Do not chase the head term "AI code review"; it is expensive and dominated. Target queries where Codle has a real answer and a real example. Each page is an asset with more than one use: it ranks, becomes a founder post, supplies a design-partner message and gives support a link to send. Write it once, use it five times.

| Page | Target query | Intent | Proof to include |
| --- | --- | --- | --- |
| 1 | "SQL injection in Python f-string" | Fix a known bug | Real rule, vulnerable line, parameterized fix, refusal note |
| 2 | "safe autofix with rollback" | Choose a tool | Syntax check, backup, restore, refusal examples |
| 3 | "review AI-generated authentication code" | Catch a class of bug | Inverted auth rule, before/after, limits |
| 4 | "Supabase migration review" | Understand a schema | Tables, foreign keys, indexes, table search |
| 5 | "VS Code Problems panel custom rule ids" | Editor workflow | Real capture, status bar, code action |
| 6 | "local-first code analysis" | Privacy requirement | What leaves the machine, what does not |
| 7 | "hardcoded secret detection Python" | Security fix | Rule id, example, why rotation matters |
| 8 | "code review for small teams without a security team" | Buyer research | Design-partner story, pricing, limits |

Rules for each page:

- 800–1,500 words, one real code sample, one real finding, one limit.
- No keyword stuffing. No invented statistics.
- A soft CTA at the end: install the extension or join the waitlist.
- Internal links to two other pages and to the docs.
- Update the page when the rule changes.

**Technical setup:** Search Console, a sitemap, canonical URLs, one `h1`, descriptive titles, and `SoftwareApplication` structured data only when the product is installable. Do not add FAQ schema for questions the page does not answer.

### 4.5 Design-partner outbound

The first ten customers will come from hand-written messages, not from a funnel.

**List build (30 names):**

- Agencies with 5–50 people that publish case studies and use Python or JavaScript.
- Small product teams that ship AI features and have a public GitHub organisation.
- Founders in the network who maintain several repositories.
- Selection rule: they use GitHub and VS Code, and their public code shows at least one issue Codle can find. Do not scrape private data.

**Message (short, specific, no deck):**

> Subject: a 10-minute review of [repo]
>
> I built Codle. It checks a repository against explicit rules and shows a fix only after a syntax check. I ran it on [repo] and it found [N] issues, including [one real rule and line].
>
> I am looking for 10 teams to try it on a real repository this month. No cost, no pitch. I will send the findings and you tell me which ones are useful and which are noise.
>
> Would a 15-minute call this week be useful?

**Rules:**

- Mention a real finding from their public code. Never invent one.
- Ask for a scan, not a purchase.
- Record every conversation in Notion with the repo, findings, objections and permission to quote.
- Do not send more than 10 messages per day from a personal address.
- Stop after two follow-ups.

**Success:** 30 messages → 10 calls → 10 scans → 3 case notes. That is a realistic 30% call rate for a hand-picked list with a real finding.

### 4.6 Founder-led content

One person, one voice, three posts per week. The material is already in the repository.

| Day | Format | Example |
| --- | --- | --- |
| Tuesday | One real finding | "This line is a SQL injection. Codle refused the obvious fix because it would create a tuple assignment. Here is the safe one." |
| Thursday | One product decision | "Why Codle refuses 5 of 6 fixes in the sample. A refused patch is better than damaged code." |
| Saturday | One build note | "We scanned a 40-file public repo and got 79 findings. Here is what the rule distribution looked like." |

No engagement bait. No "10 AI tools you need". Link to the demo, not to the home page. Cross-post to dev.to after LinkedIn and X, with a canonical link.

### 4.7 Launch sequence

Order matters. Each step unlocks the next.

1. **Hosted demo or downloadable desktop build.** A visitor can see the product without running Python.
2. **Marketplace listing.** One-click install.
3. **Docs quickstart.** A five-minute path to the first finding.
4. **10 design partners.** Real scans, real quotes, real objections.
5. **3 case notes.** Proof that a real team used it.
6. **Show HN.** Only now. Title: *"Show HN: Codle – rule-backed code review with fixes that roll back"*. Post on a weekday morning, US Eastern. The founder must be present for 8 hours to answer.
7. **Product Hunt.** Optional, Q3. Do not expect developer-tool conversion.
8. **Podcast tour.** Q2–Q3, two shows with real developer audiences.

**Kill criteria:** if Show HN produces fewer than 50 installs in 48 hours, do not repeat launch tactics. Return to design partners and content. If the Marketplace produces fewer than 100 installs in 30 days, the listing or the install path is wrong, not the market.

### 4.8 Community rules

- Answer questions before posting links.
- Disclose that you built Codle.
- Never post the same link in more than one community on the same day.
- Follow each community's self-promotion rules. If a subreddit bans links, do not link.
- Do not argue with criticism. Ask what finding was wrong and fix the rule.

### 4.9 What is skipped, and why

Channel-level skips are listed in §12.4, with the reason for each. The short version: no paid ads, no sponsorship, no conference booth and no cold email at scale in year one. The budget cannot test them, and the funnel cannot convert them yet.

---
## 5. Activation

*Stage: an aware developer reaches the first valued experience. For Codle that is not a sign-up. It is a verified fix: a finding is read, a patch is applied, the syntax check passes and the file is changed.*

### 5.1 The activation path

| Step | What the user does | Current state | Friction |
| --- | --- | --- | --- |
| 1 | Sees the demo | Landing page has a static capture | No motion, no 30-second proof |
| 2 | Installs the extension | Not in the Marketplace | Dead end |
| 3 | Starts the backend | Must run Python and Uvicorn at port 8000 | High; most users stop here |
| 4 | Scans a file or workspace | Works when the backend runs | Setup error messages are technical |
| 5 | Reads a finding | Problems panel, rule id, hover | Good; this is the product |
| 6 | Applies a fix | Diff, backup, syntax check, rollback | Good; refusal needs explanation |
| 7 | Sees the result | File changed, finding gone | No confirmation or progress summary |

The biggest drop-off is step 3. A VS Code extension that needs a locally running FastAPI service is a developer tool for developers who run Python services. That is a subset of the target. Fix it before spending on acquisition.

### 5.2 The three activation blockers, in order

**1. No install path.** Publish to the Marketplace after one real extension-host test. This is a product dependency with a marketing consequence. Without it, every campaign ends at "clone the repo".

**2. No hosted or bundled engine.** Choose one:

- **Hosted API.** Lowest install friction, but changes the local-first claim. Requires a data policy, retention limit, and a clear statement that code is sent to the server. Cost: one small container plus Postgres.
- **Bundled desktop app.** Keeps the local claim, but the desktop app is unsigned and not distributed. A signed installer is weeks of work.
- **Extension with a bundled analysis core.** The rules are regex-based and could run in-process. This is the best long-term answer for activation and privacy, but it is a product change, not a marketing one.

Recommendation: hosted API for the free trial, with an explicit "your code is processed and deleted after N minutes" policy, and keep the local mode for users who want it. Do not silently change the claim.

**3. The sign-up path is unverified.** "Start free" leads to `/login`. A real GitHub consent callback has not been completed. Either finish and test it, or replace the button with "Join the waitlist" and collect emails. A button that fails is worse than no button.

### 5.3 First-run experience (design)

The first run must succeed even on a clean machine.

1. **Install.** Marketplace one-click.
2. **Welcome tab.** Three lines: what Codle does, what it sends, how to start. One button: "Scan a sample project".
3. **Sample project.** Bundle a tiny repo with 6 known findings, including one safe fix and one refusal. The first run never depends on the user's code.
4. **First finding.** Open the file at the line. Show the rule id and a one-sentence consequence.
5. **First fix.** Offer the console statement removal (the one fix that is verified to apply). Show the diff, apply, confirm the syntax check.
6. **First refusal.** Open the SQL injection finding. Show the suggested fix and the refusal reason. This teaches the product's judgment.
7. **Connect a real folder.** Only after the sample works.
8. **Ask for an email.** Optional, after the first verified fix. "Send me the rule changelog." No wall.

**Copy for the refusal moment:**

> Codle did not apply this fix. The patch would create an invalid parameterized call, so the file was left unchanged. A refused patch is better than damaged code.

This one paragraph is the brand.

### 5.4 Activation metrics

| Metric | Definition | Target (assumption) |
| --- | --- | --- |
| Install → first scan | Installs that complete one scan within 24 h | 40% |
| Scan → first finding | Scans that return at least one finding | 80% |
| Finding → verified fix | Users who apply a fix that passes the syntax check | 20% |
| **Install → verified fix** | The activation metric | **10%** |
| Time to first finding | Median minutes from install | Under 10 |
| Setup failure rate | Scans that fail for setup reasons | Under 10% |

These targets are guesses. Replace them with measured values after 100 installs. Do not report them as results.

### 5.5 Instrumentation

No analytics exist. Add the smallest privacy-safe event set:

| Event | Properties | Never collect |
| --- | --- | --- |
| `install` | version, OS, VS Code version | File paths |
| `scan_started` | scope (file/workspace), file count | File names |
| `scan_completed` | duration, finding count, rule ids | Code content |
| `finding_opened` | rule id | Code content |
| `fix_previewed` | rule id, result (safe/refused) | Code content |
| `fix_applied` | rule id, syntax check result | Code content |
| `fix_refused` | rule id, reason category | Code content |
| `sample_completed` | step | — |

Rules: opt-in with a plain explanation, no third-party ad pixels, no session recording, no code or file names. Publish the event list on the security page. If the user declines, the product still works.

### 5.6 Onboarding email (once email capture exists)

Four plain-text emails, founder-signed, no design template.

| Day | Subject | Content | CTA |
| --- | --- | --- | --- |
| 0 | "Your first Codle scan" | The 3-step path; the sample project link | Scan the sample |
| 2 | "The fix Codle refused" | Why a refusal is a feature | Read the rule page |
| 7 | "One rule: hardcoded secrets" | A real example and the safe pattern | Scan one file |
| 14 | "What should Codle catch next?" | One-question reply; no survey tool | Reply |

Stop after day 14 unless the user scans again. No "last chance" emails. No fake urgency.

### 5.7 What not to do

- Do not gate the first finding behind an account.
- Do not ask for a credit card for the free tier.
- Do not auto-install a backend or a Python environment without consent.
- Do not show a "trusted by" strip with no customers.
- Do not run A/B tests before there is enough traffic to reach significance. With under 100 installs per week, ship the best version and watch the funnel.

---
## 6. Retention

*Stage: a converted user stays and deepens. For a developer tool, retention is not daily use. It is the habit of running Codle on the next repository and the next change.*

### 6.1 The retention unit

**Weekly active repository (WAR):** a repository with at least one completed scan in a seven-day window. It is better than daily active users because code review is episodic. A developer may not open a repository every day, but a team that relies on Codle will scan every week.

Secondary: **repeat verified fix rate** — the share of activated users who apply a second fix within 30 days. This is the strongest signal that the product is useful, not just interesting.

### 6.2 Retention loops

| Loop | Trigger | What happens | Status |
| --- | --- | --- | --- |
| **Fix → rescan** | A fix is applied | The finding disappears; the count drops | Exists; needs a summary screen |
| **Rule changelog** | Monthly rule release | A new rule gives a reason to rescan | Not built as marketing |
| **Weekly digest** | Opt-in email | One real finding from the user's repo, one rule explanation | Not built |
| **Team standard** | A team shares a rule set | Shared rules and history create switching cost | Not built; Q3+ |
| **Onboarding path** | New repository | A guided first scan for each repo | Not built |

The first loop is the product. The second and third are marketing. The fourth is the moat, and it does not exist yet.

### 6.3 Churn risks

| Risk | Evidence | Mitigation |
| --- | --- | --- |
| **False positives** | Regex rules can match safe code; no precision data exists | Add per-rule mute and a "this is wrong" link; publish precision per rule when measured |
| **Noisy style rules** | The rule set includes design and naming suggestions | Separate "Security" from "Style" in the Problems panel; let users turn style off |
| **Setup friction** | Requires a local API | Hosted or bundled engine (§5) |
| **One-scan novelty** | A single scan answers the first question | Re-scan loop, changelog, team history |
| **Free alternatives** | ESLint, Semgrep, CodeQL, Snyk, GitHub code scanning | Do not compete on breadth; compete on checked repair and explanation |
| **Price** | $24–$59 per seat is real money for a small team | Start with a free tier that proves value; charge for private repos and team features |
| **Trust** | A tool that edits code can damage it | Backup, syntax check, rollback, refusal; publish the safety record |

### 6.4 Lifecycle emails and touchpoints

Retention is mostly product, not email. The email layer is small on purpose.

| Moment | Message | Channel | Cadence |
| --- | --- | --- | --- |
| First week | Onboarding series (§5.6) | Email | Days 0, 2, 7, 14 |
| New rule | "One new rule this month: [name]" with a real example | Email and changelog | Monthly |
| Inactive 30 days | "Your last scan found [N] issues. Want to see what is left?" | Email | Once, then stop |
| Fix applied | "One finding closed. Re-scan to see the rest." | In-product | Immediate |
| Renewal or pilot end | A personal note from the founder | Email | 7 days before |

No drip campaign for its own sake. If a message does not help the user finish a review, do not send it.

### 6.5 Support as marketing

- One support address, answered by the founder within one business day.
- A public rule glossary with a page per rule.
- A "wrong finding" form that records the rule id and the false positive. Every report becomes a test case and, with permission, a content post.
- A public changelog. It proves the product is alive.
- No chatbot on the support page. A developer can tell.

### 6.6 Retention targets

| Metric | Month 3 | Month 6 | Month 12 |
| --- | --- | --- | --- |
| Weekly active repositories | 50 | 120 | 300 |
| Week-4 repository retention | 25% | 30% | 35% |
| Repeat verified fix rate | 20% | 25% | 30% |
| Median scans per active repo per month | 2 | 3 | 4 |

These are targets, not benchmarks. Developer tools vary widely. Measure, then set the next target from the measured base.

### 6.7 The retention question that decides the plan

**Does a team scan again after the first repository?** If the answer is no, the product is a one-time audit and the business model should be a one-time repo review, not a subscription. If the answer is yes, the subscription and the team features make sense. Do not build a referral or paid-acquisition engine before this question has an answer from at least 20 repositories over four weeks.

---
## 7. Referral

*Stage: retained users bring more users. At pre-launch, this is not a program. It is one honest share moment and a list of partners.*

### 7.1 Why referral is small in year one

Referral needs three things Codle does not have yet: retained users, a measurable value moment and a reason to tell a peer. Building an affiliate dashboard now would be infrastructure without a loop. The plan earns referral from the product instead.

### 7.2 The natural share moments

| Moment | Why the user might share | Mechanic | Status |
| --- | --- | --- | --- |
| **A refused patch** | It is surprising and shows judgment | "See why Codle refused this fix" link with a public example | Manual now |
| **A caught secret or SQL injection** | It is a real save | A shareable finding card with the code removed | Not built |
| **A clean re-scan** | Visible progress | "6 findings → 1" summary image | Not built |
| **Agency client onboarding** | It saves the agency time | A partner offer: free scan for a client repo | Q3 |
| **Team adoption** | One developer invites the team | Invite flow needs teams, which do not exist | Q4+ |

### 7.3 What to do in the next 90 days

1. **Ask after a verified fix, once.** In-product line: "Did this save you a review? Send it to one teammate." A copy link, no tracking pixel.
2. **Make one public example page.** The SQL injection refusal, with a real code sample. It is useful even to people who never install Codle. That page is the referral asset.
3. **Give design partners a reason to mention it.** A short, honest case note they can share. No logo wall until there are logos with written permission.
4. **Start an agency list.** Ten agencies that onboard client repositories. No program terms yet; learn what they need.

### 7.4 Agency partner programme (Q3, if retention holds)

| Element | Proposal |
| --- | --- |
| Offer | A free scan of one client repository, then a partner rate |
| Partner discount | 20% off the Team plan for the first 6 months |
| Partner benefit | A co-branded finding summary for the client, with the partner's name |
| Requirement | One published case note and a 15-minute feedback call per quarter |
| Payment | Manual invoice at first; no affiliate software |
| Kill criterion | If fewer than 3 agencies refer a paying client in 90 days, stop |

Do not pay cash commissions before billing exists. Do not promise a partner portal that does not exist.

### 7.5 Referral metrics

| Metric | Definition | Target |
| --- | --- | --- |
| Share prompt views | Users who see the post-fix prompt | 100% of verified fixes |
| Shares | Copy-link or email clicks | 2% of verified fixes |
| Referred installs | Installs from a share link | 20 in year one |
| Partner-sourced teams | Paying teams from an agency | 3 by month 12 |
| Word-of-mouth mentions | Inbound "who told you" answers | Tracked manually |

Small numbers are fine. The goal is to learn whether the product creates a story worth repeating.

### 7.6 What not to do

- No incentivized Marketplace reviews. It violates trust and the Marketplace rules.
- No "refer 3 friends for a free month" before billing exists.
- No public leaderboard of users.
- No sharing a user's code or finding without written permission.
- No affiliate network, coupon site or lifetime-deal promotion.
- No "as seen on" badges from a launch that produced no users.

---
## 8. Revenue

*Stage: monetisation. Codle has no checkout and no paid users. This section sets a validation plan, not a revenue forecast.*

### 8.1 Current state

| Item | State |
| --- | --- |
| Live prices | None |
| Checkout | Not built |
| Entitlements | Not built |
| Invoices and tax | Not built |
| Paid users | 0 |
| Free users | 0 |
| Pricing page | A plans section that says "Pro · planned / Not for sale" |

The honesty on the page is correct. Do not add a "Buy" button until a real payment path exists.

### 8.2 Pricing hypothesis (unchanged from the commercial strategy)

| Plan | Price | Limits | Purpose | Status |
| --- | --- | --- | --- | --- |
| Free | $0 | 1 project, 3 scans/month, public repos, basic rules | Prove value on a real repo | Not enforced |
| Pro | $24/developer/month | 10 projects, 100 scans/month, private repos, editor diagnostics | Individual professional | Not for sale |
| Team | $59/developer/month | Shared projects, team scans, history, priority queue | 3–30 developer company | Not built |
| Enterprise | Custom | SSO, audit export, retention, support | Later | Not in scope |

Annual billing at 15–20% off is reasonable later. Do not launch annual plans before monthly retention is known.

### 8.3 The packaging decision

The current hypothesis gives too much to Free for a single developer and charges for team features that do not exist. A cleaner split for the first paid cohort:

| Capability | Free | Pro | Team |
| --- | --- | --- | --- |
| Open-file findings | Yes | Yes | Yes |
| Workspace scan | 1 project, limited files | 10 projects | Shared projects |
| Fix with syntax check | Yes | Yes | Yes |
| Private GitHub repositories | No | Yes | Yes |
| Scan history | 7 days | 90 days | Full |
| Shared rule sets | No | No | Yes (planned) |
| Priority support | No | Email | Email + call |

The free tier must include a verified fix. That is the value moment. Charge for private repositories, history and shared standards, not for the first finding.

### 8.4 Validation plan

Run five paid-pilot conversations before building checkout.

| Step | Action | Success signal |
| --- | --- | --- |
| 1 | Offer a 3-month pilot at $24–$49 per developer per month | 3 of 5 say yes |
| 2 | Invoice manually, month to month, cancel anytime | Payment received, not just a verbal yes |
| 3 | Ask what they would cut and what they would pay more for | A clear must-have feature |
| 4 | Measure scans per week and fixes applied | Use is repeatable |
| 5 | Raise the price for the next cohort by 20% | Less than 20% say no |

Do not build billing until at least three teams have paid manually. A Stripe integration is not the hard part; knowing what to charge for is.

**Billing provider:** open decision (§13). Prefer a merchant-of-record provider that handles global sales tax, so the founder does not become a tax administrator. No provider is selected in this plan because no integration work was done.

### 8.5 Revenue targets (planning targets, low confidence)

| Month | Paying teams | Seats per team | ARPC per seat | MRR |
| --- | --- | --- | --- | --- |
| 3 | 0 | — | — | $0 |
| 6 | 1 | 4 | $29 | $116 |
| 9 | 3 | 4 | $29 | $348 |
| 12 | 5 | 4 | $29–$39 | $580–$780 |

A stretch case at Team pricing ($59) and 8 teams gives about $1,900 MRR. A weak case gives $300. Budget nothing against these numbers.

### 8.6 Unit economics and the acquisition ceiling

| Scenario | Blended CAC per team | LTV per seat | LTV/CAC (team, 4 seats) | Verdict |
| --- | --- | --- | --- | --- |
| 5 teams in year 1, $29 seat | $4,580 | $822 | 0.72 | Fails |
| 10 teams in year 1, $29 seat | $2,290 | $822 | 1.44 | Marginal |
| 10 teams in year 1, $59 seat | $2,290 | $1,672 | 2.92 | Works |

The lesson is not "raise the price". It is "do not pay for acquisition". At $175 per month of cash, Codle cannot buy its way to 10 teams. Founder content, Marketplace distribution and referrals are the only routes with a positive return. Team pricing is what makes the economics work when a sales motion exists.

### 8.7 What not to do

- No lifetime deal, AppSumo campaign or deep discount before value is proven.
- No usage-based pricing on scans; it punishes the habit the product needs.
- No "contact sales" for the Free or Pro tiers.
- No annual prepay before monthly retention is measured.
- No enterprise tier marketing while SSO and audit logs do not exist.
- No refund policy that is harder to find than the price.

---
## 9. 90-day roadmap

*Window: 15 December 2026 to 14 March 2027. Owners are roles, not names: **F** founder, **C** contractor, **A** advisor. Every action has an AARRR stage and a finish line.*

### 9.1 Operating rhythm

| Ritual | When | Duration | Output |
| --- | --- | --- | --- |
| Metric review | Monday | 30 min | One page: installs, scans, fixes, replies, pipeline |
| Deep-work block | Tuesday and Thursday | 3 h each | One asset shipped per block |
| Design-partner calls | Wednesday and Friday | 2 calls | Notes in Notion, one follow-up |
| Ship note | Friday | 20 min | Public changelog or build post |
| Monthly review | First Monday | 60 min | Keep, change or kill one channel |

Total: about 8 hours per week. If a week has no shipped asset, the plan is not running.

Phase dependency: weeks 1–2 unblock the install path; 3–4 make it findable; 5–8 produce proof; 9–12 convert proof into revenue. Do not start a phase before its predecessor's gate passes.

### 9.2 Weeks 1–2 — Unblock (15–28 December)

The holiday period is low for outreach and high for building. Use it.

| # | Action | AARRR | Owner | Finish line |
| --- | --- | --- | --- | --- |
| 1 | Replace the extension description and keywords | Acquisition | F | Manifest says rule-backed review; no "Grammarly" |
| 2 | Run one real VS Code extension-host test | Activation | F | Problems panel, code action and scan observed |
| 3 | Make "Start free" honest: fix the GitHub callback or switch to a waitlist | Activation | F | A stranger can complete the path, or sees a waitlist |
| 4 | Record a 60-second demo: scan, finding, refusal, safe fix | Acquisition | F + C | Video on the landing page and Marketplace |
| 5 | Publish a security and data page | Activation | F | What is sent, stored, deleted; contact address |
| 6 | Build the 30-name design-partner list | Acquisition | F | List with repo, contact, one real finding |
| 7 | Set up a Notion CRM and a simple metrics sheet | Measurement | F | One row per conversation; one row per week |

**Gate:** do not send a single outbound message until the demo and the install path exist. A call that ends in "I cannot install it" wastes the only scarce asset: founder time.

### 9.3 Weeks 3–4 — Foundation (29 December–11 January)

| # | Action | AARRR | Owner | Finish line |
| --- | --- | --- | --- | --- |
| 8 | Publish the extension to the Marketplace | Acquisition | F | Listing live; install works from a clean machine |
| 9 | Publish a 5-minute quickstart with the sample repo | Activation | F | A new user reaches a finding without help |
| 10 | Add privacy-safe activation events | Measurement | F | install, scan, fix, refusal recorded |
| 11 | Send the first 10 design-partner messages | Acquisition | F | 10 sent, 3 calls booked |
| 12 | Write the four cornerstone pages | Acquisition | F + C | Drafts with real code and real rule ids |
| 13 | Add the waitlist or working login to the page | Activation | F | No dead CTA |
| 14 | Set up Search Console and a sitemap | Acquisition | F | Site indexed |

**Gate:** at least 5 installs and 3 completed scans before any public launch. If the install path fails, fix it; do not add traffic.

### 9.4 Weeks 5–8 — Velocity (12 January–8 February)

| # | Action | AARRR | Owner | Finish line |
| --- | --- | --- | --- | --- |
| 15 | Publish 4 cornerstone pages | Acquisition | F + C | Live, linked, indexed |
| 16 | Run 10 design-partner scans | Activation and retention | F | 10 repos scanned; notes recorded |
| 17 | Publish 3 case notes with written permission | Acquisition and referral | F | Real team, real finding, real quote |
| 18 | Post 3× per week on LinkedIn and X | Acquisition | F | 12 posts, 2 with a demo clip |
| 19 | Prepare and run Show HN | Acquisition | F | One launch, 8 hours of replies |
| 20 | Fix the top 3 false positives from partner feedback | Retention | F | Rule tests added |
| 21 | Add a re-scan summary screen | Retention | F | "6 → 1" visible after a fix |
| 22 | Ask 3 partners for a paid pilot | Revenue | F | 3 conversations, 1 yes |

**Gate:** if Show HN produces fewer than 50 installs, stop launch tactics and return to partners and docs. If 3 partners say the findings are noise, fix precision before writing another page.

### 9.5 Weeks 9–12 — Compound (9 February–14 March)

| # | Action | AARRR | Owner | Finish line |
| --- | --- | --- | --- | --- |
| 23 | Start the "review the code AI wrote" series | Acquisition | F | 4 posts, each tied to a real rule |
| 24 | Offer the first paid pilot at $24–$49 | Revenue | F | Invoice sent, not just a promise |
| 25 | Build the agency partner shortlist | Referral | F | 10 agencies, 3 conversations |
| 26 | Ship one new rule per month | Retention | F | Changelog entry with an example |
| 27 | Publish the first monthly "what Codle found" note | Acquisition and retention | F | Aggregate counts only, no customer data |
| 28 | Review the funnel and kill one channel | Measurement | F | A written keep/change/kill decision |
| 29 | Decide hosted vs bundled engine | Activation | F | A dated decision, with cost |

**Gate:** one paid pilot invoice and 50 weekly active repositories by 14 March. If either is missing, the next quarter is product and activation work, not more marketing.

### 9.6 90-day scorecard

| Metric | Start | Day 90 target | Source |
| --- | --- | --- | --- |
| Marketplace installs | 0 | 500 | Marketplace |
| Weekly active repositories | 0 | 50 | Product events |
| Install → verified fix | Unknown | 10% | Product events |
| Design-partner conversations | 0 | 10 | Notion CRM |
| Published case notes | 0 | 3 | Site |
| Cornerstone pages | 0 | 4 | Site |
| Paid pilots | 0 | 1 | Invoice |
| Email list | 0 | 100 | Email provider |

### 9.7 Dependencies and risks

| Risk | Likelihood | Impact | Response |
| --- | --- | --- | --- |
| Hosted deployment slips | High | High | Sell design partners on the desktop build; keep the page honest |
| Marketplace review delays | Medium | Medium | Submit early; keep the manual install path |
| Founder time drops below 8 h/week | Medium | High | Cut to two moves: Marketplace and partners |
| False positives damage trust | Medium | High | Precision over recall; mute per rule; publish limits |
| No paid pilot by day 90 | Medium | Medium | Extend design partners; do not force a price |
| A launch produces a spike with no retention | Medium | Low | Measure week-4 retention, not launch day |

---
## 10. 12-month outlook

*The shape is linear with small step functions, not a hockey stick. Each quarter ships one capability that the next quarter depends on. Targets are planning targets, not forecasts.*

### 10.1 Quarterly milestones

| Quarter | Theme | What ships | Depends on | Exit target |
| --- | --- | --- | --- | --- |
| **Q1** Dec–Feb | Proof | Marketplace listing, 60-second demo, 4 cornerstone pages, 10 design partners, 3 case notes, honest sign-up | Extension-host test; deploy or waitlist | 500 installs, 50 WAR, 1 pilot conversation |
| **Q2** Mar–May | Self-serve beta | Hosted trial, onboarding emails, 4 more pages (8 total), 10 case notes, one Show HN | Hosted engine; data policy | 1,500 installs, 120 WAR, 1 paid pilot, 25% activation |
| **Q3** Jun–Aug | First revenue | Manual billing, Team workspace if built, agency programme, 4 more pages (12 total) | Payment path; team features | 3,000 installs, 200 WAR, 3 paying teams, $350 MRR |
| **Q4** Sep–Nov | Validation | Price increase test, annual plan, 2 podcasts, seed memo if metrics support | Retention data; 5 paying teams | 5,000 installs, 300 WAR, 5 paying teams, $600–$1,900 MRR |

### 10.2 What must be true at each gate

**End of Q1:** a stranger can install Codle and reach a verified fix without talking to the founder. If this is false, Q2 is an activation quarter, not a growth quarter.

**End of Q2:** at least 20 repositories have been scanned in two different weeks. If not, retention is the problem. Do not build a referral programme.

**End of Q3:** at least 3 teams have paid an invoice. If not, the price or the packaging is wrong, or the buyer is not the developer.

**End of Q4:** week-4 repository retention is at least 35% and 5 teams pay. If both hold, the plan can support a seed conversation. If not, stay bootstrapped and fix the product.

### 10.3 Funding-stage capability unlocks

| Tier | Monthly marketing spend | What it buys | What must be true first |
| --- | --- | --- | --- |
| **Pre-seed / bootstrapped (now)** | $0–$2K, plan uses $175 cash + founder time | Organic only: Marketplace, docs, partners, founder posts | None |
| **Seed close** | $5–$15K | First marketing hire (π-shaped: product marketing + content), $2K paid test, $1K tools, contract editor | Activation ≥15%, W4 retention ≥30% |
| **Seed deployment** | $20–$50K | Growth hire, paid social and search, sponsorship, $5K content, agency | 10+ paying teams, CAC payback under 12 months |
| **Series A** | $50–$150K | Performance team, brand campaign, PR firm, international | $1M ARR trajectory and a repeatable channel |

The current tier is the first row. The plan does not pretend a round has closed. If a round closes, the first hire is a strategist who can write and ship, not a paid-ads manager. Paid ads are the last unlock, not the first.

**Paid-channel gate:** do not start a paid test until there are 100 verified fixes and week-4 retention of at least 30%. Before that, paid traffic buys a leaky bucket and teaches nothing.

### 10.4 The 3-3-2-2-2 rule

The rule (3× in years 1–2, 2× in years 3–7 from $1M ARR) does not apply yet. Codle has no ARR. Mention it only in a future investor update, after the first $1M. Using it now would be a vanity projection.

### 10.5 S-curve layering

| Curve | Status | Next action |
| --- | --- | --- |
| **Marketplace and search** | Starting | Publish, optimise, publish one rule per month |
| **Hosted team product** | Not started | Ship hosted trial and team history in Q2–Q3 |
| **Agency channel** | Not started | 10 agency conversations in Q3 |
| **AI-code review content** | Experimental | 4 posts in Q1, measure reply rate |

Start the next curve while the current one still grows. Do not ride the Marketplace to its ceiling before testing the agency channel. The 70/20/10 split in §4 is the mechanism.

### 10.6 What changes if the plan slips

| Slip | Consequence | Response |
| --- | --- | --- |
| Hosted engine slips one quarter | Self-serve activation is limited to desktop users | Shift Q1 to design partners and desktop; keep the waitlist |
| Marketplace review takes 6 weeks | No install path | Ship a signed desktop build or a one-line install script |
| Founder time halves | Two moves per week, not five | Keep Marketplace and partners; pause content |
| No paid pilot by Q3 | Revenue target moves to Q4 | Do not discount; learn why the value is not repeatable |

The plan is a sequence, not a promise. When a dependency slips, move the dependent work; do not add a new channel to compensate.

---
## 11. Marketing operations stack

*The point of this section is to show what one founder plus a small tool stack can actually run. Every move names the skill that executes it and the tool that holds the output.*

### 11.1 Stack by AARRR stage

| Stage | Move | Skill | Tool | Output | Cadence |
| --- | --- | --- | --- | --- | --- |
| Cross-cutting | Position and voice | `product-marketing` | Notion | One-page position and voice guide | Once, review quarterly |
| Cross-cutting | ICP interviews | `customer-research` | Notion, Gmail | 10 interview notes, objection list | Q1, then monthly |
| **Acquisition** | Marketplace listing | `launch` | VS Code Marketplace | Listing, screenshots, GIF | Once, update monthly |
| **Acquisition** | Search pages | `seo-audit` | Search Console, site | 8 cornerstone pages | Weekly in Q1 |
| **Acquisition** | Founder posts | — | LinkedIn, X, dev.to | 3 posts per week | Weekly |
| **Acquisition** | Launch | `launch` | Hacker News, Product Hunt | One launch, one post-mortem | Q1, optional Q3 |
| **Acquisition** | Design partners | `customer-research` | Notion, Gmail | 30-name list, 10 calls | Weekly |
| **Activation** | First-run flow | `onboarding` | Product | Sample project, welcome tab, refusal copy | Q1 |
| **Activation** | Sign-up path | `signup` | Web app | Working login or waitlist | Q1 |
| **Activation** | Onboarding email | `emails` | Resend or Buttondown | 4-email series | Q1–Q2 |
| **Retention** | Rule changelog | — | Site, email | Monthly rule post | Monthly |
| **Retention** | Inactive win-back | `emails` | Email provider | One plain note, then stop | Q2 |
| **Retention** | Support | — | Gmail | One business-day reply | Ongoing |
| **Referral** | Share prompt | `referrals` | Product | One prompt after a verified fix | Q2 |
| **Referral** | Agency programme | `referrals` | Notion | 10-agency shortlist, terms | Q3 |
| **Revenue** | Pricing validation | `pricing` | Notion, invoice | 5 pilot conversations | Q2–Q3 |
| **Revenue** | Billing | `pricing` | Merchant-of-record provider (TBD) | Checkout, invoices, tax | Q3 |
| **Measurement** | Site analytics | — | Plausible or similar | Traffic and referrer dashboard | Weekly |
| **Measurement** | Product events | — | Product backend | Activation and retention funnel | Weekly |
| **Measurement** | CRM | — | Notion database | One row per partner and pilot | Weekly |

### 11.2 The $0–$175 stack

| Job | Tool | Cost | Why this one |
| --- | --- | --- | --- |
| Site and docs | Existing Vite app on Vercel | $0–$20 | Already built |
| Code and releases | GitHub | $0 | Already used |
| Extension distribution | VS Code Marketplace | $0 | Highest-intent channel |
| Search data | Google Search Console | $0 | Required for SEO |
| Analytics | Plausible or a self-hosted alternative | $0–$9 | Privacy-safe, small script |
| Email | Buttondown or Resend | $0–$20 | Plain text, exportable list |
| CRM | Notion database | $0 | Already connected |
| Design | Figma free or Canva | $0 | Screenshots and social cards |
| Video | OBS + Descript free tier | $0 | 60-second demo |
| Product tasks | Linear | $0 | Already connected |
| Alerts | Slack | $0 | Weekly metric note |
| Docs and plan | Google Docs / Notion | $0 | Shareable drafts |
| **Total** | | **≤$49** | Leaves buffer under the $150 cap |

Add the $25 experimental layer for one paid test per quarter: a small newsletter sponsorship, a transcription service or a contractor edit. Do not add a subscription that renews without a measured job.

### 11.3 Connected apps and what they are for

| App | Use in this plan | Do not use it for |
| --- | --- | --- |
| GitHub | Releases, README, issue templates, repo scans | Fake star campaigns |
| Gmail | Design-partner messages, support, invoices | Bulk cold email |
| Notion | Plan, CRM, interview notes, content calendar | Customer code |
| Linear | Product tasks that block marketing | Marketing project management |
| Slack | Weekly metric note, launch war room | Community chat |
| Google Analytics | Site traffic, referrers, landing-page behaviour | Code or personal data |
| Canva | Social cards and Marketplace screenshots | The product UI |
| Google Sheets | Metrics log, keyword list, budget | Customer records |
| Google Docs | Drafts and case notes | Published pages |
| LinkedIn | Founder posts and design-partner research | Automated outreach |
| Google Calendar | Partner calls, content blocks | — |

Only connect an app when the move is scheduled. A tool that is connected but unused is a distraction.

### 11.4 What not to buy in year one

| Tool | Why not |
| --- | --- |
| HubSpot or Salesforce | A Notion table holds 30 partners; CRM software is for a sales team |
| Outreach or Apollo | Bulk sequences damage the founder's domain and the brand |
| Ahrefs or Semrush | Useful later; Search Console and manual checks are enough at 8 pages |
| Mixpanel or Amplitude | The event set is 8 events; a table is enough |
| Intercom or Drift | A founder reply is better than a chatbot at this stage |
| Webinar platform | No audience and no list |
| Affiliate software | No referral programme until Q3 |
| Social scheduling suite | Three posts per week do not need a queue |

### 11.5 Capability unlocks

| Funding tier | Stack change | New capability |
| --- | --- | --- |
| Now | $0–$49 tools | Founder-led organic |
| Seed close | Add paid search test, editor, designer, email automation | First hire; one paid channel test |
| Seed deployment | Add sponsorship, agency, advanced analytics | Scale the winning channel |
| Series A | Add PR, brand, international, performance team | Multi-channel engine |

The stack is deliberately boring. The advantage is not the tool; it is the consistency of shipping one useful asset per week.

### 11.6 Team and agency model

Strategy stays with the founder. Execution is contracted only when it removes a bottleneck.

- **First hire, after a seed close:** a Manager or Lead, not a VP or CMO. Look for a π-shaped marketer: product marketing plus content, or growth plus content.
- **Contract, do not retain:** a video editor for the 60-second demo and a technical editor for the cornerstone pages. No full agency in year one.
- **Keep titles honest.** A solo founder with one contractor is not a marketing department.
- **Brief every contractor in writing:** one deliverable, one deadline, one acceptance test. No retainer without a measured job.

The founder remains the voice and the final reviewer. A contractor can improve the asset; they cannot supply the judgment about what is true.

---
## 12. Tactical idea bank

*The full 139-idea library named in the skill was not present in this workspace, so this is a curated bank of more than 40 tactics built for Codle. It is not a numbered cross-reference to that library. Status key: **Now** = Q1, **Q2** = next, **Q3+** = later, **Skip** = not in this 12-month plan.*

### 12.1 Now (Q1)

| # | Tactic | AARRR | Why now |
| --- | --- | --- | --- |
| 1 | Publish the extension to the Marketplace | Acquisition | The only one-click install path |
| 2 | Rewrite the listing around the checked fix | Acquisition | Current text is vague and claims AI |
| 3 | 60-second demo: scan → finding → refusal → fix | Acquisition | The product's proof in one asset |
| 4 | Five Marketplace screenshots with rule ids | Acquisition | Developers scan screenshots before install |
| 5 | 5-minute quickstart with a sample repo | Activation | Removes the blank-page failure |
| 6 | Welcome tab with "scan the sample" | Activation | First run must not depend on the user's code |
| 7 | Refusal explainer in the product and on the site | Activation | Turns a blocked fix into trust |
| 8 | Publish a security and data page | Activation | Required before any hosted scan |
| 9 | Fix or replace "Start free" | Activation | A dead CTA wastes every visit |
| 10 | 30-name design-partner list | Acquisition | First real conversations |
| 11 | 10 personal messages with a real finding | Acquisition | Highest reply rate at zero cost |
| 12 | 4 cornerstone pages | Acquisition | Search entry points with real answers |
| 13 | Search Console and sitemap | Acquisition | Makes the pages findable |
| 14 | 3 posts per week from the founder | Acquisition | Builds a public trail |
| 15 | Privacy-safe activation events | Measurement | No funnel without data |
| 16 | Notion CRM and weekly metrics sheet | Measurement | One place for every conversation |
| 17 | Publish one new rule per month | Retention | A reason to rescan |
| 18 | Support address answered in one day | Retention | Early reputation |

### 12.2 Q2

| # | Tactic | AARRR | Why Q2 |
| --- | --- | --- | --- |
| 19 | Hosted trial with a data-retention policy | Activation | Removes the local-API blocker |
| 20 | 4-email onboarding series | Activation | Converts installs into scans |
| 21 | 4 more cornerstone pages | Acquisition | Covers the next search cluster |
| 22 | 3 case notes with written permission | Acquisition and referral | Real proof beats copy |
| 23 | One Show HN launch | Acquisition | A spike after the funnel works |
| 24 | Re-scan summary screen | Retention | Shows progress after a fix |
| 25 | "Wrong finding" report form | Retention | Turns false positives into tests |
| 26 | Per-rule mute | Retention | Cuts noise without losing the rule |
| 27 | Share prompt after a verified fix | Referral | One natural moment |
| 28 | Public changelog | Retention | Proves the product is alive |
| 29 | 10 more design-partner scans | Activation | Expands the evidence base |
| 30 | Pitch 2 developer podcasts | Acquisition | Borrowed trust |

### 12.3 Q3+

| # | Tactic | AARRR | Why later |
| --- | --- | --- | --- |
| 31 | Agency partner programme | Referral | Needs retention and billing first |
| 32 | GitHub App with selected repositories | Acquisition | Private-repo demand must be proven |
| 33 | Team workspace and shared rules | Retention | The real moat; a product project |
| 34 | Annual plan at 15–20% off | Revenue | Needs monthly retention data |
| 35 | Price increase test for the next cohort | Revenue | Validate willingness to pay |
| 36 | Product Hunt launch | Acquisition | Low priority; optional |
| 37 | Conference talk or workshop | Acquisition | After 3 case notes |
| 38 | Comparison pages against free linters | Acquisition | Only with fair, tested comparisons |
| 39 | Documentation translations | Acquisition | After English conversion is proven |
| 40 | Seed memo and investor update | Revenue | Only if the Q4 gates hold |

### 12.4 Skipped, with rationale

| # | Tactic | Why skipped |
| --- | --- | --- |
| S1 | Google Ads on "code review" | Developer search terms are expensive; no conversion data; budget is $175 |
| S2 | LinkedIn ads | Wrong intent for an install-level tool |
| S3 | Sponsoring developer newsletters | Cost per send exceeds the monthly budget; no landing-page proof |
| S4 | Affiliate network | No retention data and no billing |
| S5 | Lifetime deal / AppSumo | Attracts price-sensitive users and caps revenue |
| S6 | Cold email at scale | Deliverability risk and brand damage |
| S7 | Purchased contact lists | Privacy and legal risk |
| S8 | Conference booth | Booth costs exceed the annual budget |
| S9 | Billboard or transit ads | No measurable path for a developer tool |
| S10 | TikTok or Instagram influencer | Audience mismatch and no install intent |
| S11 | Meme account | Wrong voice for a trust product |
| S12 | Paid Marketplace reviews | Against the rules and destroys trust |
| S13 | "AI code review" head-term SEO | Dominated by funded competitors; weak intent |
| S14 | Programmatic SEO at scale | Needs a real data set and a working template |
| S15 | Enterprise ABM | No SSO, audit log or sales team |
| S16 | SOC 2 programme | Costs more than the year-one revenue target |
| S17 | Webinars | No list and no audience yet |
| S18 | Discord community | Empty rooms hurt more than no room |
| S19 | Mobile app | The job happens in the editor |
| S20 | Browser extension | Not the job |
| S21 | Merchandise | Not marketing |
| S22 | Podcast ads | Cannot measure; costs more than the monthly budget |
| S23 | Co-marketing with a large vendor | No leverage yet; revisit after 3 case notes |
| S24 | Open-sourcing the whole product | A licence and business decision, not a campaign |

### 12.5 If only five tactics run

1. Marketplace listing with a real demo.
2. 10 hand-written design-partner messages.
3. Four cornerstone pages with real findings.
4. One new rule and one changelog post per month.
5. A working install path and a measured first fix.

Everything else is optional. If the founder has a bad week, these five still move the plan.

### 12.6 Idea review rule

Every quarter, review this bank and answer three questions:

- Which tactic produced a measured result?
- Which tactic cost more time than the result justified?
- Which skipped tactic should be tested next, and what is the kill criterion?

Do not add a tactic because it is popular. Add it because the previous one plateaued and the new one has a test.

---
## 13. Measurement, RACI, open decisions and appendix

### 13.1 North-star metric

**Weekly active repositories (WAR):** repositories with at least one completed scan in a seven-day window.

Why this and not sign-ups: a sign-up can be curiosity. A completed scan means a developer pointed Codle at real code. A weekly active repository means the habit exists. Revenue follows the habit, not the account count.

### 13.2 Metric tree

| Stage | Metric | Definition | Cadence | Source |
| --- | --- | --- | --- | --- |
| Acquisition | Marketplace impressions | Listing views | Weekly | Marketplace |
| Acquisition | Installs | New installs | Weekly | Marketplace |
| Acquisition | Site visits | Unique visitors | Weekly | Analytics |
| Acquisition | Demo plays | 50%+ of the video | Weekly | Analytics |
| Activation | Install → first scan | Scans within 24 h ÷ installs | Weekly | Product events |
| Activation | First scan → finding | Scans with ≥1 finding ÷ scans | Weekly | Product events |
| Activation | Finding → verified fix | Fixes that pass syntax check ÷ activated users | Weekly | Product events |
| Activation | Time to first finding | Median minutes | Weekly | Product events |
| Retention | **WAR** | Weekly active repositories | Weekly | Product events |
| Retention | Week-4 repo retention | Repos scanned in week 4 ÷ cohort | Monthly | Product events |
| Retention | Repeat verified fix rate | Users with a second fix in 30 days | Monthly | Product events |
| Referral | Shares | Copy-link or email clicks | Monthly | Product events |
| Referral | Partner-sourced teams | Paying teams from an agency | Quarterly | CRM |
| Revenue | Pilots started | Manual invoices sent | Monthly | CRM |
| Revenue | Paying teams and seats | Active paid accounts | Monthly | Billing |
| Revenue | MRR | Monthly recurring revenue | Monthly | Billing |
| Revenue | Gross margin | Revenue minus hosting and AI cost | Quarterly | Finance |

### 13.3 The CAC and churn problem

Both are unknown. That is the highest-impact gap in the plan.

**CAC.** With no paid spend, cash CAC is near zero, but blended CAC is not. At 8 founder hours per week valued at $50/hour, plus $175 in tools, the blended cost is about $1,908 per month. Against 5 paying teams in year one, that is about $4,580 per team. Against 10 teams, about $2,290. The plan must report blended CAC, not just cash CAC, or it will look profitable while consuming the founder's time.

**Churn.** There is no retention data. The model assumes 3% monthly churn. At 5% churn, LTV per seat falls from about $822 to about $493 and the economics get worse. Measure churn from the first 20 repositories, then replace the assumption.

**Rule:** no paid acquisition until CAC and week-4 retention are measured. A CAC number built on zero customers is a guess, not a metric.

### 13.4 Weekly dashboard (one page)

| Section | Numbers |
| --- | --- |
| Traffic | Visits, sources, demo plays |
| Marketplace | Impressions, installs, install→scan |
| Activation | Scans, findings, fixes, refusals |
| Retention | WAR, new vs returning repos |
| Pipeline | Partner messages, calls, scans, case notes |
| Revenue | Pilots, invoices, MRR |
| Learning | The one objection heard most this week |

Review on Monday for 30 minutes. If a number cannot be trusted, mark it "unverified" rather than guessing.

### 13.5 RACI

R = responsible, A = accountable, C = consulted, I = informed.

| Workstream | Founder | Contractor | Advisor |
| --- | --- | --- | --- |
| Positioning and voice | A/R | C | C |
| Landing page and docs | A/R | C | I |
| Marketplace listing | A/R | I | I |
| Demo video | A | R | I |
| Design-partner outreach | A/R | I | C |
| Cornerstone content | A/R | C | I |
| Founder social posts | A/R | I | I |
| Onboarding flow | A/R | I | C |
| Email series | A/R | C | I |
| Analytics and dashboard | A/R | I | I |
| Pricing and pilots | A/R | I | C |
| Billing integration | A/R | C | I |
| Agency programme | A/R | I | C |
| Quarterly review | A/R | I | C |

One person is accountable for every row. At this stage that person is the founder. Do not create a committee.

### 13.6 Open decisions

| # | Decision | Why it matters | Needed by | Default if unresolved |
| --- | --- | --- | --- | --- |
| 1 | **Actual monthly cash budget** | Sets the channel ceiling | Now | $175 cap; organic only |
| 2 | **Founder marketing hours** | Sets what can ship | Now | 8 h/week |
| 3 | **Funding plan** | Unlocks hires and paid tests | Q2 | Bootstrapped; no paid |
| 4 | **Primary segment: agencies or AI-code teams** | Changes message and list | Q1 | Agencies for revenue; AI-code for content |
| 5 | **Hosted, bundled or in-extension engine** | The biggest activation blocker | 15 Jan 2027 | Hosted trial + local mode |
| 6 | **Hosted data policy and retention** | Required for trust and law | Before hosted launch | No hosted launch |
| 7 | **First-cohort price** | Sets the revenue model | Q2 | $29 per seat per month |
| 8 | **Billing provider (merchant of record)** | Tax and checkout | Q3 | Manual invoices only |
| 9 | **Marketplace publisher id ownership** | Without it, no listing | Now | Use an owned id |
| 10 | **Domain and brand assets** | Every link and email | Now | Current working domain |
| 11 | **Licence and open-source stance** | Affects trust and contribution | Q3 | Proprietary; source visible |
| 12 | **Analytics provider and consent wording** | Measurement and privacy | Q1 | Plausible-style, opt-in |
| 13 | **Email provider** | Onboarding and list ownership | Q1 | Buttondown or Resend |
| 14 | **Support SLA** | Sets expectations | Q1 | One business day |
| 15 | **Security questionnaire / SOC 2 timing** | Blocks larger buyers | Q4 | Not in year 1 |
| 16 | **Team features in 12 months** | The paid moat | Q2 | Build only after retention |
| 17 | **CAC target** | The acquisition ceiling | After 20 repos | Measure first |
| 18 | **Churn assumption** | LTV and pricing | After 20 repos | 3%/month placeholder |
| 19 | **Show HN date** | Launch timing | Q1 | After install path works |
| 20 | **Legal entity, terms, privacy policy** | Selling requires them | Before first invoice | Do not invoice |

**The two decisions that block the most work:** the engine choice (#5) and the budget/team facts (#1–#3). Resolve them first.

### 13.7 Assumptions register

| Assumption | Value | If wrong |
| --- | --- | --- |
| Founder marketing time | 8 h/week | Cut the roadmap to five tactics |
| Cash budget | $150 + $25/month | Remove the experimental layer |
| Team | Solo founder + contract | Add RACI roles |
| Funding | None confirmed | Paid unlocks move earlier |
| Segment | Agencies and small product teams | Rebuild the list and the message |
| Price | $24–$59 per seat | Recalculate LTV and CAC |
| Churn | 3%/month | Recalculate LTV |
| Hosted path | Possible in 90 days | Shift the roadmap one quarter |
| Marketplace | Publishable in Q1 | Sell desktop and CLI only |

### 13.8 Appendix A — Sources

- `README.md`, Codle repository, 14 December 2026.
- `docs/CODLE_COMMERCIAL_STRATEGY.md`.
- `docs/CODLE_CURRENT_STATE_AUDIT.md`.
- `docs/CODLE_FINAL_READINESS_REPORT.md`.
- `docs/BUILD-STATUS.md`.
- `docs/VSCODE-EXTENSION-ROADMAP.md`.
- `web/src/pages/LandingPage.tsx`.
- `extension/package.json`.
- `backend/app/analysis/rules.py`.
- SlashData, *Global developer population trends 2025* (36.5M professional; 47.2M total; 48.4M Q3 2025).
- Stack Overflow Developer Survey 2026, Dev IDEs (70.9% VS Code; n = 13,193; self-reported multi-select).
- Microsoft, *Celebrating 50 million developers* (May 2025; Visual Studio and VS Code combined).
- VS Code Marketplace public listing count, 8 December 2026 (161,397 listings), as reported.

Market figures are estimates with different definitions. Do not add them together.

### 13.9 Appendix B — 12-week content calendar

This is a drafting cadence, not a publishing promise. Publish the first four in Q1, the next four in Q2 and the last four in Q3. If a week slips, move the draft; do not publish a thin page.

| Week | Cornerstone page | Founder post | Email or changelog |
| --- | --- | --- | --- |
| 1 | SQL injection in Python f-strings | The fix Codle refused | Changelog: listing live |
| 2 | Safe autofix with rollback | Why 5 of 6 fixes are refused | — |
| 3 | Review AI-generated auth code | Inverted auth: a real example | Email 1: first scan |
| 4 | Supabase migration review | What a schema scan finds | Changelog: rule update |
| 5 | VS Code Problems panel rule ids | A finding in the editor | Email 2: the refusal |
| 6 | Local-first code analysis | What leaves your machine | — |
| 7 | Hardcoded secret detection | Rotate the key, then fix the code | Changelog: rule update |
| 8 | Code review for small teams | What a 40-file scan found | Email 3: one rule |
| 9 | SQL injection: the safe pattern | Why parameterized queries work | — |
| 10 | Reading a Codle finding | Rule, line, consequence | Changelog: rule update |
| 11 | Reviewing a client repository | An agency onboarding checklist | Email 4: what next |
| 12 | What Codle does not do | The limits, in public | Quarterly recap |

### 13.10 Appendix C — Glossary

| Term | Meaning |
| --- | --- |
| AARRR | Acquisition, activation, retention, referral, revenue |
| ARPC | Average revenue per customer (or per seat, where stated) |
| CAC | Customer acquisition cost; blended CAC includes founder time and tools |
| LTV | Lifetime value; ARPC × gross margin ÷ monthly churn |
| MRR | Monthly recurring revenue |
| WAR | Weekly active repositories |
| W4 retention | Share of a cohort still active in week 4 |
| π-shaped | Deep in two skills, broad across marketing |
| SAM / SOM | Serviceable addressable market / serviceable obtainable market |
| Merchant of record | A provider that handles payment, tax and invoicing on your behalf |

### 13.11 Quality bar

Checked against the skill's list before delivery.

```
Quality bar
- [x] Every move names its AARRR stage (fix in §4–8)
- [x] Recommendations use the client's real budget, team, and channels (fix in §3 and the section that drifted)
- [x] 90-day roadmap has an owner on every action (fix in §9)
- [x] Funding-stage changes are explained (fix in §10–11)
- [x] Ops stack names skills and tools per move (fix in §11)
- [x] Idea bank includes skipped ideas with rationale (fix in §12)
- [x] Exec summary stands alone (fix in §1)
- [x] Open decisions are explicit, including CAC and churn if unknown (fix in §13)
- [x] Moves are sequenced, sized to the current team, and specific (fix in §4–9)
- [x] No paid budget before the round closes (fix in §8–10) — no round confirmed; paid spend is $0
- [x] Brand voice holds in every section (fix against §2)
- [x] No padding: every skill and idea serves this client (fix in §11–12)
- [x] Past work is acknowledged (fix in §3)
```

Two limits on this check:

- The client's real budget, hours and funding are **assumptions**, not confirmed facts. Items 2 and 3 pass only in the sense that the plan uses the stated assumptions and flags them everywhere they matter.
- The 139-idea library and the 17-section rubric file were not available in this workspace. The idea bank and scorecard are adapted, and say so.

---
