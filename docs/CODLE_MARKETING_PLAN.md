# Codle Marketing Plan

Status: active plan. Date: December 17, 2026. Owner: founder.
Companion plan: `docs/CODLE_DEVELOPMENT_PLAN.md`.
Related docs: `docs/CODLE_COMMERCIAL_STRATEGY.md`, `docs/CODLE_VSCODE_EXTENSION.md`,
`docs/DESKTOP-ARCHITECTURE.md`.

## 0. Decisions from the founder

| Question | Answer |
| --- | --- |
| First win | A visitor sees real findings on their own code. |
| Product focus | All three surfaces equally: VS Code and Cursor inline findings, desktop app, web dashboard. |
| Extension path | Keep the extension, but make it fast. |
| Engine | Open to a faster engine if research supports it. |
| Landing page | Rework copy and flow. Keep the colors and look. |
| Instant trial | Browser demo with no sign-in. |
| Main audience | Solo developers and indie builders. |
| Channels today | GitHub/open-source followers, X/LinkedIn/TikTok, Reddit/Discord/dev communities, friends and past clients. |
| Public status | Live, almost no users. |
| Monthly budget | $0. |
| Weekly time | Several days a week. |
| Install friction | Fix signing first. |
| Money model | Free core now, paid Pro later. |
| Done when | First 100 activated users in 90 days. |

Live site assumed by this plan: `https://codle-snowy.vercel.app`. The repo
also serves the downloads from Vercel Blob through `/downloads/*`.

## 1. Summary

Codle does not have a traffic problem yet. It has a "first real result"
problem. Today the main button sends visitors to `/login`, and the downloads
are unsigned builds. Both add friction before a visitor sees what Codle does.

This plan does three things:

1. **Let people play first.** The landing page now opens with a real, no-sign-in
   browser demo. The main button scrolls to the demo. The download menu detects
   the visitor's OS and shows the install steps. The page keeps the dark green
   look and the honest tone.
2. **Make activation measurable.** Count a user as activated only when they
   see at least one real finding on their own code in the desktop app or
   editor. Track the demo as a separate step: it is a trial, not activation.
3. **Use $0 channels in a fixed order.** Start with warm contacts and
   concierge onboarding, then the VS Code Marketplace and Open VSX, then
   Reddit, Show HN, Product Hunt, short video, SEO pages and free editorial.
   Do the work in a 13-week calendar that matches the development plan.

The target is 100 activated users in 90 days. This is a planning target, not a
promise. One good Show HN can beat it; a quiet Show HN still leaves 12 weeks of
other channels.

## 2. What counts as success

### 2.1 Activation definition

**Activated user:** a person who installs or opens Codle, runs a check on
their **own** code (a file, a folder or a repository they chose), and sees at
least one finding. A deeper signal is that they open a finding, preview a fix
or apply a fix.

**Not activation:**

- visiting the page;
- running only the built-in sample;
- pasting a snippet into the browser demo (count this as a **demo trial**);
- a download that is never opened.

The browser demo lowers the cost of the first "wow". Activation is still the
desktop or editor path, because those are the products users keep.

### 2.2 Funnel math

External ranges for developer tools to calibrate, not to promise:

- about 10% of developer-tool site visitors sign up (free tools without a
  signup wall usually do better);
- 12–20% signup-to-value activation is a median; 35–45% is top quartile;
- a free-tool funnel with no signup wall should target 20–35% visit-to-install
  and 30–40% install-to-activation once onboarding is clean.

Base case to reach 100 activated users:

| Step | Rate | Needed |
| --- | --- | --- |
| Qualified visits | — | 3,000–5,000 |
| Installs (desktop or extension) | 7–10% of visits | 280–350 |
| Activated (own-code scan with ≥1 finding) | about 30% of installs | 100 |

Planning split of the 100 (not a forecast):

| Source | Activated users |
| --- | --- |
| Warm contacts + concierge onboarding | 25–30 |
| VS Code Marketplace + Open VSX search | 20–25 |
| Reddit project posts and helpful comments | 15–20 |
| Show HN (one prepared attempt) | 15–30 (60+ if it reaches the front page) |
| X, LinkedIn and short video | 10–15 |
| Newsletters, podcasts, Product Hunt, directories | 8–12 |
| SEO comparison and use-case pages | 3–8 in 90 days, more after month 3 |

## 3. Positioning and message

### 3.1 Who we are talking to

Solo developers and indie builders who ship alone. They have no teammate to
review their code. They work at night, push fast and use AI coding tools that
make more code, not safer code. They do not want another seat-based SaaS
subscription or another API key.

### 3.2 One-line position

**Codle is the local-first code reviewer for solo developers: clear rules,
safe fixes, and inline findings in VS Code and Cursor. No account, no AI
needed.**

### 3.3 Message pillars

1. **See why.** Every finding has a rule id, a line and a plain reason. "No
   vague score and no hidden model."
2. **Fix with a safety net.** Codle shows the patch, saves a backup, checks
   the syntax and rolls the file back if the check fails.
3. **Your code stays yours.** The desktop app runs its own local engine.
   Nothing leaves the machine. The browser demo runs with no sign-in.
4. **Try before install.** Paste code into the browser demo and see real
   findings in seconds. The download takes one more click.

### 3.4 Proof points we can use now

- Real screenshot of VS Code with six findings in `buggy_example.py`.
- The browser demo runs the real engine, not a mock-up.
- A fix is written only after a syntax check, with rollback.
- The rules work offline with no AI provider and no account.
- The limits are published on the page.

### 3.5 What not to say

- Do not say "replaces SonarQube, Snyk or Copilot".
- Do not say "zero false positives" or "finds all bugs".
- Do not call the builds signed or "warning-free" until they are.
- Do not say the extension is standalone until the development plan's Phase 2
  and Phase 3 ship.
- Do not hide that Pro is not for sale. Say the planned price and that nothing
  is charged today.
- Do not use fake testimonials, fake user counts or "trusted by" logos.

### 3.6 Competitive picture (checked December 2026)

Prices and plans change. Recheck every number before putting it in a public
comparison page.

| Tool | Free tier | Paid entry (USD) | Engine | Note for Codle |
| --- | --- | --- | --- | --- |
| SonarQube for IDE (SonarLint) | Free local IDE rules, 20+ languages | Cloud Team from $34/mo (≤100k LOC); Server quote | Deterministic rules + AI fix in connected mode | Strong free IDE rules. AI fixes need Cloud/Server Enterprise. |
| Snyk Code | 5 projects, 100 tests/mo | Team $25/contributor/mo, 5-dev minimum ($1,375/yr) | AI SAST + agentic fix | No real solo paid tier. |
| Semgrep | Community free; Free Edition ≤10 contributors | Code $30/contributor/mo | Deterministic rules + AI autofix | Great rule engine. Priced for teams. |
| GitHub Copilot code review + Autofix | Copilot Free has no code review; Autofix free on public repos | Copilot Pro $10/mo; reviews use AI credits (about $0.25–$10 per review) | LLM + CodeQL | Already in many users' workflow. Cost is per review. |
| Cursor Bugbot | No free tier | Cursor Pro $20/mo; Bugbot about $1.00–$1.50/run | LLM | Lives inside Cursor; usage-based. |
| Codacy | Developer free (local SAST/SCA/secrets) | Team $18–21/dev/mo | Rules + AI Reviewer | Free local tier is a direct substitute for rules-only use. |
| Qodana (JetBrains) | Community free | Ultimate $5/dev/mo annual, 3-dev minimum ($180/yr) | Deterministic inspections | Minimum seats lock out solo users. |
| CodeRabbit | Free PR summaries | Per-review "Carrots" from $1–$3, or seats about $24–30/dev/mo | LLM | PR-first; not a local editor tool. |
| DeepSource | Individual free | Team $24–30/dev/mo | 5,000+ rules + AI | Team pricing. |
| Greptile | Starter: 1 dev, 50 credits/mo | $1 per prepaid credit, no seat fee | LLM + repo graph | Solo free tier exists. |
| Ruff / ESLint | Free, open source | $0 | Deterministic linters | Table stakes. Codle must not charge for basic linting. |

**The gap Codle can own:** a solo-priced, no-credit-meter, deterministic
reviewer that runs locally, explains each rule and applies fixes with a real
safety check. Every serious competitor is priced per seat, per contributor or
per review, with minimums. SonarQube for IDE is free and local, but its AI
fixes need a paid connected plan. Most newer reviewers are cloud-first LLM
tools.

**The threat:** AI reviewers are moving into the editor and the agent loop
(Semgrep Guardian, Codacy Guardrails, Copilot Autofix). A rules-only tool that
cannot run in an agent workflow will look old by mid-2027. The development
plan includes a CLI/MCP hook as a later step.

**Name caution:** `codle.io` (Korean education) and `codle.kr` (Korean PaaS)
already use "Codle". Search results are ambiguous. Use "Codle code review" or
"Codle for VS Code" in titles, check trademark before paying for ads, and make
the VS Code Marketplace listing lead with the job, not only the brand.

### 3.7 Planned pricing

- **Free core forever:** local desktop engine, browser demo, editor extension,
  one developer, local scans, safe fixes. Do not put the local engine behind a
  paywall; free local tools (Ruff, ESLint, SonarQube for IDE) set the floor.
- **Pro, planned at $9/month flat when it ships:** more hosted repository scans
  and scan history, pull-request annotations, scheduled rescans, priority rule
  packs. No credits, no per-scan meter. Nothing is charged today.
- **Team, later:** shared rules and review history, roughly $12–15 per seat per
  month. Do not build or sell this before solo retention is proven.

The landing page and `web/public/pricing.md` show Pro as planned at $9/month.
That is a hypothesis to test with real replies, not an offer.

## 4. Landing page conversion plan

### 4.1 What changed on December 17, 2026

The landing page keeps the existing dark green field, Geist type, glass cards
and mint signal color. These changes are live in the repo:

1. **Hero:** primary button is "Try it on your code" and scrolls to the live
   demo. The old "Find issues for free" button that went to `/login` is gone
   from the primary spot. Secondary download button detects the OS ("Download
   for Windows"). Fine print says "Browser demo without sign-in · Free core ·
   No card · AI is optional".
2. **Live demo (`#demo`):** runs the real engine on a Python sample
   automatically. Two samples (Python, TypeScript) plus a paste box and
   language selector. Findings show severity, rule id, file:line, why it
   matters, what to do and a fix preview when one exists. The page states
   what happens to pasted code and the limits.
3. **Three surfaces (`#surfaces`):** real captures of VS Code/Cursor, the
   desktop app and the web dashboard, with one sentence each and honest notes.
4. **Limits moved up (`#limits`):** the extension needs the desktop app
   today, no billing or teams, rules not a full audit, scan limits.
5. **How it works (`#how`):** updated to the local engine flow. The old copy
   that said the extension sends files to the hosted backend was wrong and is
   gone.
6. **Plans (`#plans`):** free now, Pro planned at $9/month, clearly not for
   sale.
7. **Install (`#install`):** Windows, macOS and Linux steps, the VSIX install
   steps, checksums and source links.
8. **FAQ (`#faq`):** account, privacy, unsigned warnings, languages, Cursor,
   Pro and limits.
9. **Downloads:** OS-aware button label, clearer unsigned-build steps, VS
   Code / Cursor wording.
10. **Metadata:** new page title, description, Open Graph tags and structured
    data. `pricing.md` and `llms.txt` now describe the local engine, demo and
    planned price.

The browser demo uses a new public endpoint,
`POST /api/v1/analyze/demo`. It runs rules only (no AI), needs no token, and
limits each visitor to 60 checks per hour and each snippet to 500 lines or
20,000 characters. The API is in `backend/app/routers/analyze.py` and is tested
by `backend/test_demo_endpoint.py` (also added to CI).

### 4.2 Why this flow should convert better

- **First screen holds the promise and one clear action.** Eye-tracking
  studies show most viewing time stays on the first screen; the primary CTA
  used to lead to a login form that did not match "Find issues for free".
- **The demo sits above the install.** Semgrep Playground and CodeRabbit's
  "see a sample review" both let visitors look at real output before they sign
  up or install. Codle now does the same.
- **The CTA matches the destination.** "Try it on your code" opens a working
  demo. "Download for Windows" opens a real download. Sign-in is only for the
  hosted dashboard, and the page says so.
- **The page names friction before the visitor hits it.** Unsigned build
  steps are on the page and in the download menu, not hidden in a README.
  Microsoft's own guidance says setting expectations avoids abandoned installs.
- **The limits build trust.** Up-front disclosure is one of the four
  credibility factors in NN/g's trust research, and the page has no logos or
  testimonials to lean on.
- **The page covers all three surfaces without hiding the main path.** Every
  surface has a real capture and a one-line role. The demo stays the main door.

### 4.3 What to measure

Add these events without third-party ad trackers. Do not send code, file
names, paths or snippets. The development plan owns the implementation; this
plan owns the definitions.

| Stage | Events | Properties (no code) |
| --- | --- | --- |
| Landing | `page_view` | `path`, `referrer`, `utm_*` |
| Hero | `hero_cta_click` | `label`, `destination` |
| Demo | `demo_section_viewed` | — |
| Demo | `demo_run_started`, `demo_run_completed`, `demo_run_failed` | `source` (sample/paste), `language`, `findings_count`, `rule_ids` (first 5), `reason` on failure |
| Demo | `demo_fix_previewed` | `rule_id`, `severity` |
| Demo | `demo_result_cta_clicked` | `cta` (download, extension, signin) |
| Download | `download_menu_opened`, `download_platform_selected` | `os`, `detected` (true/false), `artifact` |
| Install | `install_help_opened` | `os` |
| Activation | `first_scan_source` (desktop/extension/web/demo) | `os`, `is_sample` (true/false), `file_count`, `language` mix |
| Activation | `findings_shown`, `finding_opened`, `fix_previewed`, `fix_applied` | `rule_id`, `severity`, `count` |
| Retention | `scan_again_7d`, `scan_again_28d` | `os`, `surface` |
| Feedback | `scan_feedback` | `answer` (found real issues / nothing useful / did not work) |
| Account | `signup_started`, `signup_completed`, `repo_connected` | `origin` (web only) |

Rules for the data:

- Send at most once per scan or once per user where it makes sense.
- Add an opt-out setting and a plain privacy note. Local-first users expect
  local-first behavior.
- Stitch an anonymous visitor ID to a user ID only after sign-in. Never store
  snippet text in analytics.
- Zero-telemetry fallbacks that work on day one: VS Code Marketplace
  acquisition counts, Open VSX download counts, download redirect counts,
  UTM-tagged visits, and a post-scan "Found real issues / Nothing useful /
  Didn't work" button that opens a prefilled message the user chooses to send.

### 4.4 Weekly scorecard

Update one table every Friday:

| Metric | Where | Goal by day 90 |
| --- | --- | --- |
| Visits by channel | Web analytics / UTM | 3,000–5,000 qualified visits |
| Demo runs | Event | 25%+ of visits run a demo |
| Demo → download/extension click | Event | 8%+ of demo runs |
| Downloads / installs | Events + Marketplace | 280–350 |
| Own-code scans | Event | 120+ |
| Activated users | Event | 100 |
| Activation rate (own-code scan → finding shown and opened) | Event | 60%+, reset if under 40% |
| Finding opened → fix previewed | Event | 25%+ |
| 7-day return scan | Event | 20%+ |
| Top 5 rules fired | Event | use for content and rule tuning |
| Demo failures | Event | under 2% of demo runs |

Decision rules:

- If activation rate is under 20% by week 4, pause promotion and fix
  onboarding (file picker, sample vs own file, extension setup).
- If a channel sends 500+ visits with under 2% install rate after two
  attempts, stop it.
- If the demo fails for more than 2% of runs, fix that before any launch.
- If Show HN lands under 20 points, treat weeks 7–13 as the main engine and do
  not chase another spike.

### 4.5 Landing page tests after launch

Run one change at a time for at least a week or 300 visits:

1. Hero headline: current "See the problem. Understand the rule. Apply the fix."
   vs "Code review that runs on your machine."
2. Demo auto-run vs a single "Run the sample" click (auto-run should win, but
   measure demo run rate and bounce).
3. Sample order: Python first vs TypeScript first (or detect nothing; keep
   Python first if no difference).
4. Post-demo CTA wording: "Download Codle" vs "Run this on your own project".
5. Install section placement before or after Plans.
6. Plans presentation: planned price shown vs "Not for sale, price later".
7. Add a 20-second silent demo video in the hero once one exists.

## 5. Channel plan

All channels below work with $0 budget. Rank is by expected activated users per
hour of founder time for this product.

### 5.1 Ranked channels

| Rank | Channel | Role | Effort | Expected activated (90 days) |
| --- | --- | --- | --- | --- |
| 1 | Warm contacts + concierge onboarding | First proof and feedback | 1 day/week for 3 weeks | 25–30 |
| 2 | VS Code Marketplace + Open VSX | Evergreen intent capture | 3–5 h setup | 18–25 |
| 3 | GitHub repo + README (and open-source question) | Trust and launch home | 4–8 h setup, 1 h/week | 5–10 direct, lifts all others |
| 4 | Show HN (one prepared attempt, week 6) | Highest-ceiling spike | 8–12 h prep + 48 h monitoring | 15–30 (60+ if it hits) |
| 5 | Reddit project and community posts | Direct feedback and installs | 2–3 h/week | 15–20 |
| 6 | X + LinkedIn build-in-public | Warm reach and credibility | 3–4 h/week | 10–15 |
| 7 | Comparison and use-case SEO pages | Compounding from month 3 | 4–6 h per page | 3–8 in 90 days |
| 8 | Free editorial: Console.dev, Changelog News, podcasts | Credibility and backlinks | 3–4 h total | 5–10 |
| 9 | Product Hunt (week 8) | Badge, gallery and a bump | 10–14 h | 5–10 |
| 10 | Short video (TikTok, Shorts, Reels) | Top of funnel only | 1–2 h/week, repurpose | 2–5 |
| 11 | Directories and awesome lists | Trickle and backlinks | 2–3 h total | 2–5 |

Paid placements are out of scope at $0. Developer newsletter sponsorships cost
hundreds to thousands per issue; skip them.

### 5.2 Owned distribution first

**Warm contacts and concierge (week 2, then ongoing)**

1. Write a list of 30 people from GitHub followers, X, LinkedIn, Discord,
   friends and past clients.
2. Send a personal message, not a broadcast. Offer to run the check on their
   repo and send the top five findings.
3. If they prefer, run Codle yourself on a copy they send, or sit on a
   15-minute call while they open their own file. No call is required.
4. After the scan, ask three questions: were any findings noise, what rule is
   missing for your stack, and did the fix work?
5. Ask for one thing only: "If this was useful, tell one person who ships
   alone." Do not ask for upvotes.

**GitHub and README**

- The repo is the trust anchor for HN, Reddit and newsletters. Add a 20-second
  GIF at the top, a one-line pitch, a working install command, topics, a
  social preview and a short "what it does not do" section.
- Decide open-core before the launch. Open-sourcing the rules engine gives
  access to `r/opensource`, `r/coolgithubprojects`, awesome lists and
  open-source launch communities, and "open source" posts on X get about 4×
  more bookmarks per view in one 2026 study of 520 devtool launches. The free
  core is already $0, so open-core (free engine, paid hosted/team features)
  is worth a real discussion. Do not buy stars or swap them.

**VS Code Marketplace and Open VSX**

- Cursor installs third-party extensions from Open VSX (and VSIX files), so
  publish to both. Claim and verify the publisher namespaces early.
- The listing title and short description carry the search weight. Use a
  job-first display name: **"Codle — Local Code Review & Safe Fixes"**.
  Put "code review", "local", "offline", "VS Code", "Cursor" and "safe fix"
  in the description. Category: Linters.
- Publish after the extension no longer needs the desktop app open (see the
  development plan, Phase 2/3). A listing that installs and then asks users to
  open another app will waste the best evergreen channel.
- Track the rank for 10 phrases once a month. Open VSX search ranking changed
  without notice in late 2026, so treat ranks as volatile.

**SEO and answer-engine pages (weeks 4–10, hand-written)**

Comparison and alternatives pages reach people who are already deciding.
Write 6–8 honest pages, not 100 templated ones:

1. Codle vs ESLint, Semgrep and SonarQube for a solo developer
2. Local code review without uploading your code
3. Do you need AI to review your code? What rules catch and what they miss
4. CodeRabbit alternatives for solo developers
5. SonarQube / Snyk / Codacy alternatives for indie projects
6. How to review uncommitted changes before you push (Next.js/TypeScript)
7. How to review Python code locally before a pull request
8. How to install Codle: Windows, macOS, Linux and Cursor without warnings

Each page needs a verdict up front, a "when to pick each" table, a date and
sources for every competitor price, and a clear section where the competitor
wins. daily.dev rejects content made mainly for SEO, so do not mass-generate
pages. Also pitch third-party listicles with the free PRD not needed.

### 5.3 Launches

**Show HN (week 6)**

- Show HN must be something people can run or try. Codle fits: the demo works
  without signup and the app is free to download. Link the site or GitHub.
- Title: "Show HN: Codle – Local code review and safe fixes, no AI required".
- The first comment must be written by the founder in a real voice. HN rules
  forbid generated or AI-edited text, soliciting upvotes and using HN mainly
  for promotion. Answer what it is, why you built it, what it does not do and
  what feedback you want.
- Post Tuesday–Thursday around 12:00–15:00 UTC (or Monday early UTC) and keep
  48 hours free to reply. Do not post the same text on five sites at once.

**Reddit**

Read each subreddit's live rules before posting. Rules from 2026 reports:

| Subreddit | Size (reported) | How to use it |
| --- | --- | --- |
| r/programming | ~6.9M | No product promotion. Publish a technical write-up only; no LLM-written text. |
| r/webdev | ~3.3M | Project posts in Showoff Saturday only; project, not product. |
| r/SideProject | ~0.7–0.9M | Most permissive. Use "Codle – Local code review for solo devs" and ask for feedback. |
| r/coolgithubprojects | ~57K | GitHub repo links only. |
| r/opensource | ~100–250K | Only with an OSI-approved license. |
| r/cursor | ~90K | Answer real help threads; disclose that you made Codle. |
| r/devops | ~0.5M | Weekly self-promotion thread; disclose affiliation. |
| r/selfhosted | ~870K | Wednesday showcase only; weak fit for a desktop app. |

Be a real commenter for weeks before posting a project. Never paste the same
text across subs and never use LLM-written comments.

**Product Hunt (week 8)**

- Launch goes live 12:01am PT. Free, personal account only, featured status is
  editorial. Ask for feedback and comments, never upvotes.
- Tagline (≤60 chars): "Local code review and safe fixes. No AI, no account."
- Assets: 1270×760 gallery images, 240×240 thumbnail, 60-second demo video and
  a hand-written maker comment.
- Product Hunt is now a lottery: 633 dev-tool launches in Apr–Jun 2026 with
  about 1,500 launches on busy days. Do it for the badge and a traffic bump,
  not for activation.

**Directories and free editorial**

- Free listings: DevHunt (permanent free listing; skip the $49 launch),
  Peerlist Launchpad, LibHunt, AlternativeTo, SaaSHub, OpenAlternative.
- Console.dev is the best free editorial target: 30k+ subscribers and a free
  suggestion inbox. Pitch it after the extension is standalone and the
  landing demo is live.
- Changelog News accepts free community links. Try podcasts (devtools.fm guest
  form, Scaling DevTools, DevNTell) once there is a story: for example, "I ran
  Codle on 50 small open-source repos; here is what rules found".
- Awesome lists usually require 6+ months public and real contributors. Treat
  them as a month-6 task.

### 5.4 Content and social cadence

One long asset per week, cut into seven pieces:

| Day | Action |
| --- | --- |
| Monday | Update the scorecard, reply to comments for 30 minutes. |
| Tuesday | Publish one long piece (technical post, comparison page or "review my repo" report). |
| Wednesday | X post (hook + 2–4 short lines, native 30–60s video when possible); LinkedIn story post with an image and no link card; two vertical clips if there is footage. |
| Thursday | Community day: one project post where the rules allow it, or one launch action; answer 10–20 real questions with your affiliation disclosed. |
| Friday | Build-in-public numbers post: visits, demo runs, installs, activated users, best and worst channel. Next week's one change. |

Formats that work in the 2026 research:

- **X:** native video, median about 55 seconds; 140–280 character posts;
  numbered "save this" lists were the most repeatable format; link in a reply
  so the post is not throttled.
- **LinkedIn:** image posts beat text; stories beat advice; behind-the-scenes
  and founder-story posts beat product launches. 2 posts per week is enough.
- **TikTok / Shorts:** cheap to cut from demo footage; views rarely turn into
  installs. Keep it to repurposed clips.
- **Disclose affiliation** on every community post. "I built this" is the
  honest frame.

### 5.5 Platform and product moments to use

- **Signed installer release:** "Download Codle without the warning screen."
  This is a real story and fixes the biggest install blocker. Time it near
  week 10 of the calendar.
- **Standalone extension release:** "Install Codle from the Marketplace and
  use it without opening the desktop app." Time it with the marketplace
  listing (week 4).
- **Demo → editor bridge:** add a "get these fixes inline in VS Code" button
  after a demo result. The page already has a VSIX link there; update it to
  Marketplace/Open VSX links once listed.

## 6. Thirteen-week calendar

Assumes about 20–28 hours a week (several days): about 40% product and
activation work, 30% writing, 20% community replies, 10% measurement. Targets
are cumulative activated users and depend on the development plan shipping on
time.

| Week | Main move | Actions and hooks | Target |
| --- | --- | --- | --- |
| 1 | Instrument and remove friction. No launch. | Ship the landing v2 and demo (done in repo; deploy it). Add activation events and the post-scan feedback button. Start the signed-build application (certificates and Apple account can take days). Build a list of 40 warm contacts. Fix extension latency quick wins. | 0 → 3 |
| 2 | Extension fast path + first warm 10. | Finish the extension quick wins and push a release. Message 10 warm contacts with a personal offer: "I'll run Codle on your repo and send the top five findings." Post #1 on X and LinkedIn: "I'm trying to get 100 developers to run Codle on their own code in 90 days. $0 budget. I'll post the numbers every Friday." | 3 → 12 |
| 3 | Shared rules engine + first public post. | TypeScript rules core lands; extension works without the desktop app. Post r/SideProject: "My code review was me re-reading my own diff at 1am, so I built a local reviewer that needs no account." Submit Console.dev suggestion by email. Free listings: DevHunt, Peerlist. Write blog #1: "No account, no API key, no upload: how local-first code review works, and what rules cannot catch." Cross-post to DEV with canonical URL. | 12 → 22 |
| 4 | Publish to VS Code Marketplace + Open VSX. | Verify namespaces, publish the standalone extension, and update the landing links. Publish comparison page #1: "Codle vs ESLint, Semgrep and SonarQube for a solo developer". Spend 2 hours answering real questions in r/cursor, the Cursor forum and Discord with affiliation disclosed. X thread with a 55s video: "I ran Codle on 12 of my own commits. Three findings were real." | 22 → 32 |
| 5 | "Review my repo" series. | Find 5 small open-source indie repos, ask permission, run Codle and publish short redacted reports: "We ran rules on [repo]: 14 findings, 0 lines uploaded." Cut three 30–40s vertical clips. Pitch devtools.fm, Scaling DevTools and DevNTell with the same angle. Send 10 more warm messages. | 32 → 40 |
| 6 | Show HN. | Post "Show HN: Codle – Local code review and safe fixes, no AI required" Tue–Thu around 12:00–15:00 UTC. Link the live demo and GitHub. Write the first comment by hand. Keep the day clear for replies. Cross-post on X and LinkedIn with a different angle. Do not post Product Hunt yet. | 40 → 55 (90+ if it hits) |
| 7 | Harvest HN + second community wave. | Changelog post: "What 200 HN comments told us to fix" with the top five changes. Post the repo in r/coolgithubprojects if open source, or the weekly r/devops thread with disclosure. Publish comparison #2: "Do you need AI to review your code?" Start Product Hunt assets. | 55 → 62 |
| 8 | Product Hunt. | Launch Tuesday–Thursday, 12:01am PT. Ask for feedback, never upvotes. Share on X and LinkedIn. One r/SideProject follow-up with new numbers, not a repeat. Day 2: thank-you post with the top three critiques and what you will fix. | 62 → 72 |
| 9 | Free editorial and migration guide. | Follow up Console.dev; submit the best technical piece to Changelog News. Publish "How to switch from a cloud AI reviewer to local rules (and when not to)". Pitch 3 more podcasts. Send 10 warm messages (second batch). | 72 → 78 |
| 10 | Signed builds + SEO sprint. | Ship signed Windows and notarized macOS builds if the certificates are ready; update download menu, install steps and checksums. Post "Download Codle without the warning screen". Hand-write 6 comparison/use-case pages. | 78 → 85 |
| 11 | Creator seeding + case studies. | Give 20–50 relevant creators/maintainers early access; ask for feedback, not posts. Publish 3 short case studies with permission. Offer 10 free "human + Codle" reviews to indie devs for honest feedback. | 85 → 91 |
| 12 | Second wave with v1.0. | Ship the top five fixes from HN, Product Hunt and Reddit as v1.0. Post launch updates on DEV, daily.dev, X, LinkedIn and r/SideProject with real numbers. If Show HN was weak and v1.0 is a major overhaul, a second Show HN is allowed; otherwise put the time into follow-ups. | 91 → 97 |
| 13 | Measure, cut, double down, publish. | Post "90 days, $0, 100+ developers ran Codle on their own code: here are the real numbers" on X, LinkedIn and r/SideProject. Kill the two weakest channels; double the two best. Refresh comparison pages with current prices. | 97 → 105+ |

Seasonal note: December holidays slow developer traffic. Use weeks 1–2 for
instrumentation, signing paperwork and warm outreach, and expect the public
spikes from mid-January on.

## 7. Ready-to-send drafts

Edit every draft into your own voice. HN, r/programming and r/webdev ban
generated or AI-written text. Do not add claims we cannot prove.

**1. Show HN**

> **Show HN: Codle – Local code review and safe fixes, no AI required**
>
> I work alone, so my code review was me re-reading my own diff at 1am. I
> built Codle so the review runs on my laptop instead: a desktop app and a
> VS Code/Cursor extension that runs clear rules on your own code, shows each
> finding with the rule id and line, and offers fixes as diffs you can read
> before anything is written. No account, no API key, nothing uploaded. Free
> core.
>
> Try it in the browser with no sign-in: [link]. Source and downloads: [link].
> It reads Python, JavaScript, TypeScript, CSS, HTML and JSON. It does not do
> an AI review and it does not trace call graphs. I'd most like to know which
> findings are noise and what rule is missing for your stack. Around all day.

**2. r/SideProject**

> **Codle – Local code review for solo devs, no AI, no account**
>
> I ship alone, so nobody reviews my code. I built a desktop app and a
> VS Code/Cursor extension that checks my changes before I push: rules only,
> no API key, works offline, findings with a rule id and a fix I can preview.
> Free core. [20s GIF]
>
> You can try the rules in the browser with no sign-in: [link]. It's mine, so
> roast it: are the findings too noisy or too few for a repo like yours?

**3. X launch post (with a native 30–55s video, link in reply)**

> My code review was me re-reading my own diff at 1am.
> So I built Codle: it reviews your code on your laptop. No API key. No
> account. Nothing leaves your machine.
> Paste a snippet and see real findings with no sign-in: [link]

**4. LinkedIn (story opener, image, no link card)**

> The worst code review I ever got was mine, at 1am, ten minutes after I
> pushed.
> I write code alone. Nobody catches the obvious thing. So I built a tool that
> runs the review on my own machine: clear rules, no AI, no cloud, no account,
> with findings in the editor and fixes I can read before I accept.
> Last week I ran it on an old project. It found [specific finding, redacted].
> If you also work alone: what was the last bug you caught in your own code
> too late? I'd like to know what to look for. [link]

**5. Console.dev suggestion email (under 150 words)**

> Subject: Tool suggestion: Codle — local code review without AI
>
> Hi Console team — Codle is a desktop app and VS Code/Cursor extension that
> reviews a developer's own code on their machine with explicit rules and
> safe fixes you can preview. No account, no API key, nothing uploaded; free
> core.
>
> It fits your criteria: developers are the primary users, self-serve
> install, works offline, and there is a no-sign-in browser demo at [link].
> Different from ESLint or Semgrep: Codle focuses on a short list of
> high-signal defects and explains the fix with a diff and a syntax check.
> Different from cloud AI reviewers: your code never leaves the laptop.
>
> Quick start: [link]. Happy to answer anything, including what does not
> work yet.

**6. Product Hunt**

> Tagline: **Local code review and safe fixes. No AI, no account.**
>
> Maker comment: "I build Codle. I work alone, and my code review was
> re-reading my own diff at 1am. Codle reviews your code on your laptop with
> clear rules, shows the finding at the line, and offers fixes as diffs you
> accept one at a time. Free core, with a browser demo and no sign-in. It is
> early: it does rules well and does not do a full audit. I'd love feedback:
> which findings are noise, and what rule you'd want for your stack."

**7. Day-90 recap**

> 90 days ago I said I'd get 100 developers to run Codle on their own code
> with $0. Real numbers: [N] visits → [N] installs → **[N] activated** (ran
> it on their own repo and saw at least one finding).
> Worked: [channel, N activations]. Didn't: [channel, N]. Biggest surprise:
> [specific]. Next 90 days: [one sentence].

## 8. Budget, tools and weekly routine

Budget: $0 for marketing. Existing costs (domain/hosting/certificates) belong
to the development plan.

Free tools to use:

- GitHub releases, repo README and GitHub Pages/Vercel for the landing page.
- VS Code Marketplace and Open VSX (free publisher accounts).
- A simple UTM link builder and a spreadsheet for the weekly scorecard.
- Free screen recorder (OBS or the OS recorder) and a free editor for 30–60s
  clips.
- Canva free (already connected) for Product Hunt gallery images and
  comparison-page art.
- Privacy-first analytics or a first-party event endpoint; no ad pixels.

Weekly routine (about 20–25 hours):

- 8–10 h: product/activation fixes from the development plan.
- 6–8 h: one long asset and its seven cut-down versions.
- 4–5 h: community replies and direct messages.
- 1 h: Friday scorecard and the build-in-public numbers post.

## 9. Risks and how to handle them

| Risk | Sign | Response |
| --- | --- | --- |
| Unsigned builds kill installs | High download-to-launch gap; "Windows protected your PC" replies | Make signing Phase 1 in the dev plan; put exact steps on the page and in the menu until signed builds ship. |
| Extension feels slow or needs the desktop app | Low extension activation; uninstalls | Ship the extension quick wins and standalone TS engine before the Marketplace push. |
| HN or Reddit ban | Removed post, angry comments | Read live rules; use founder voice; disclose; post technical stories in strict subs, projects only in friendly ones. |
| Demo cold start or failure | `demo_run_failed` above 2%; "did not work" feedback | Move demo to the in-browser TS rules core; keep the endpoint as a fallback with a warm path. |
| No social proof | Visitors do not trust a dev build | Use real screenshots, the live demo, the published limits, checksums and a named founder. |
| Name confusion (codle.io, codle.kr) | Brand searches land on other companies | Always pair "Codle" with "code review" or "VS Code"; check trademark before paid spend. |
| AI reviewers move into the editor | "Why not Copilot/Cursor?" | Position rules as trust and hygiene, not "no AI is better". Add CLI/MCP hook later so agents can call Codle. |
| Solo founder time | Missed calendar weeks | Protect the weekly asset and community hours; drop short video and Product Hunt extras first. |
| Unclear pricing | Lots of "how much?" replies | Keep "free core, Pro planned at $9, nothing charged" on the page and FAQ; ask reply emailers what they would pay for. |

## 10. Sources

Research collected by agents on December 17, 2026. Vendor prices and plans
change; recheck before quoting them in public pages.

**Competitors and pricing**

- SonarQube pricing and IDE plans: https://www.sonarsource.com/plans-and-pricing/
- Snyk plans: https://snyk.io/plans/
- Semgrep pricing: https://semgrep.dev/pricing/
- GitHub Copilot plans: https://docs.github.com/en/copilot/concepts/billing/individual-plans
- GitHub Copilot code review: https://docs.github.com/en/copilot/concepts/agent-capabilities/agent-powered-workflows-and-operations/code-review
- Cursor pricing: https://cursor.com/pricing
- Cursor Bugbot billing: https://cursor.com/help/account-and-billing/bugbot-usage-based-billing
- Codacy pricing: https://www.codacy.com/pricing
- Qodana pricing: https://www.jetbrains.com/qodana/buy/
- CodeRabbit pricing: https://www.coderabbit.ai/pricing
- DeepSource pricing: https://deepsource.com/pricing
- Greptile pricing: https://www.greptile.com/pricing
- Ruff fixes and safety: https://docs.astral.sh/ruff/linter/
- LeadDev AI Code Review Report 2026: https://leaddev.com/wp-content/uploads/2026/11/FINALL-AI-Code-Review-Report-2026.pdf
- Sonar State of Code 2026: https://www.sonarsource.com/company/press-releases/sonar-data-reveals-critical-verification-gap-in-ai-coding

**Channels and launches**

- Stack Overflow 2026 developer survey (IDE use): https://survey.stackoverflow.co/2026/technology/data/dev-ide
- Cursor extension marketplace (Open VSX): https://cursor.com/help/customization/extensions
- Show HN guidelines: https://news.ycombinator.com/showhn.html
- Hacker News guidelines: https://news.ycombinator.com/newsguidelines.html
- Show HN post analysis: https://danfking.github.io/blog/2026/04/23/show-hn-by-the-numbers/
- Product Hunt launch rules: https://help.producthunt.com/en/articles/17734384-5-how-to-promote-your-launch-and-what-to-avoid
- Product Hunt how it works: https://help.producthunt.com/en/articles/17734306-1-how-product-hunt-works
- r/programming rules: https://old.reddit.com/r/programming/about/rules
- r/webdev: https://www.reddit.com/r/webdev/about
- Console.dev about and selection: https://console.dev/about and https://console.dev/selection-criteria
- daily.dev content guidelines: https://docs.daily.dev/docs/for-content-creators/content-guidelines/
- Open VSX publishing: https://github.com/eclipse/openvsx/wiki/Publishing-Extensions
- X developer-tool launch study: https://www.studio1hq.com/blog/how-to-launch-a-developer-tool-on-x
- LinkedIn post study: https://ligosocial.com/research/state-of-linkedin-2026

**Conversion and landing pages**

- NN/g scrolling and attention: https://www.nngroup.com/articles/scrolling-and-attention/
- NN/g "Get started" labels: https://www.nngroup.com/articles/get-started/
- NN/g trustworthy design: https://www.nngroup.com/articles/trustworthy-design/
- NN/g show price: https://www.nngroup.com/articles/show-price/
- Evil Martians: 100 devtool landing pages: https://evilmartians.com/chronicles/we-studied-100-devtool-landing-pages-here-is-what-actually-works-in-2025
- OpenView devtool benchmarks (via Boldstart): https://boldstart.vc/devtoolkit/an-alternative-to-nps-for-dev-tools
- ProductQuant activation benchmarks: https://productquant.dev/blog/saas-activation-rate-benchmarks-2026
- Semgrep Playground example: https://semgrep.dev/playground/new
- CodeRabbit landing example: https://landing.coderabbit.ai/
- Electron code signing: https://www.electronjs.org/docs/latest/tutorial/code-signing
- Microsoft: signing and SmartScreen expectations: https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/publish-first-app
