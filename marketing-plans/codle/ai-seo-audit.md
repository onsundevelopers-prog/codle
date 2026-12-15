# Codle — AI search readiness audit

**Date:** 14 December 2026
**Scope:** the Codle web app in this repository, its public facts, and its readiness to be cited by AI answer engines
**Method:** repository inspection, a local production build, HTTP checks, a no-JavaScript browser render, and a public web search. No live ChatGPT, Perplexity, Gemini or Google AI Overview query was run: no account or API key was available.

**Context source:** `.agents/product-marketing.md` does not exist. This audit uses the landing page, `README.md`, `docs/CODLE_COMMERCIAL_STRATEGY.md`, `docs/CODLE_CURRENT_STATE_AUDIT.md` and `marketing-plans/codle/final_plan.md`.

## Verdict

Codle cannot be cited by AI answer engines yet. The main blocker is not content quality. The site is not deployed, has no production domain, and until today had no crawler policy, no machine-readable product facts and no structured data. I added that readiness layer. It makes the site readable and consistent when it goes live. It does not create citations by itself.

Citations also need three things this repository cannot supply alone: a public URL, third-party mentions that agree on what Codle is, and time.

## What was checked

| Check | Result |
| --- | --- |
| Public web search for "Codle" | Returns codle.io (an AI education platform) and codle.me (a word game). No result for this developer tool. |
| Production build | Passes. `dist/` contains the landing page and the new files. |
| `robots.txt` | Was missing. The app returned the HTML shell for `/robots.txt`. |
| `llms.txt` | Was missing. |
| `pricing.md` | Was missing. |
| `sitemap.xml` | Missing. The app returns the HTML shell for `/sitemap.xml` (soft 404). |
| Structured data | None was present. |
| Raw HTML | `<div id="root"></div>` only. A crawler that does not run JavaScript saw no product content. |
| No-JavaScript render | Now shows 1,012 characters: definition, what works, what is not built, plans and links. |
| AI crawler access on the local server | `OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`, `GPTBot` and `Googlebot` all received HTTP 200. |
| Console errors | None on the rendered page. |
| Public preview access | The Freebuff preview host is private. Unauthenticated requests get 403. That is preview authentication, not a site defect. |

## Findings

| # | Finding | Severity | Evidence | Status |
| --- | --- | --- | --- | --- |
| 1 | No public deployment | Blocker | `README.md` says "Hosted status: not deployed". No production URL exists. | Open. Deploy in Q1 per the marketing plan. |
| 2 | The name collides with two other products | High | A search for "Codle" returns codle.io and codle.me. An AI answer for the bare name will describe one of them. | Mitigation started. The title, description, `llms.txt` and schema use "code review" and "VS Code". Entity signals are still thin. |
| 3 | The raw HTML has an empty app root | High | A no-JS fetch saw only `<div id="root"></div>` before this change. ChatGPT and Perplexity crawlers may not execute the app. | Mitigated with a `<noscript>` summary. The correct long-term fix is prerendering or SSR. |
| 4 | The extension listing contradicts the site | High | `extension/package.json` says "Grammarly for Software Engineering — real-time AI code quality". The site says rule-backed review with optional AI. | Open. Fix before any Marketplace listing. AI systems may read the listing and describe Codle as an AI tool. |
| 5 | No crawler policy | Medium | `/robots.txt` returned the SPA HTML. | Fixed. A wildcard allow rule, with app routes disallowed. |
| 6 | No machine-readable facts | Medium | No `llms.txt` or `pricing.md`. | Fixed. Both files now state what works, what does not, and what is for sale. |
| 7 | No structured data | Medium | No JSON-LD. | Fixed. `Organization` and `SoftwareApplication` are in the page head. Google says structured data is not required for AI features; this is for entity parsing, not a citation guarantee. |
| 8 | No third-party presence | High | No Wikipedia page, no G2 or Capterra profile, no Marketplace listing, no reviews, no case studies. | Open. This is the longest lead item. |
| 9 | No AI visibility measurement | Medium | No prompt set, no baseline, no monitoring. | Fixed as a method. A 12-prompt portfolio is below. No tool spend until the site is live. |
| 10 | No sitemap or canonical URL | Medium | No domain, so no absolute URLs. `/sitemap.xml` returns HTML. | Blocked on the domain decision. Add both at deployment. |
| 11 | Documentation lives on GitHub, not the site | Low | The domain has one page. The docs are in the repository. | Open. Publish the cornerstone pages from the marketing plan. |
| 12 | No visible update date | Low | The page has no "last updated" date or author line. | Open. Add when the page content stabilizes. |

## Changes made

| File | Change | Effect |
| --- | --- | --- |
| `web/public/robots.txt` | Allow all crawlers. Disallow `/api/`, `/dashboard`, `/login` and `/auth/callback`. | A real policy instead of an HTML soft 404. |
| `web/public/llms.txt` | Product definition, what works, what is missing, plans, links, name disambiguation. | One readable file for AI systems and agents. |
| `web/public/pricing.md` | Current free plan and the "planned, not for sale" status of Pro and Team. No invented prices. | An agent can answer "how much does Codle cost?" without guessing. |
| `web/index.html` | `robots` meta, a definition-first description, alternate links, JSON-LD and a `<noscript>` summary. | Entity context and readable content without JavaScript. |
| `vercel.json` | Explicit `Content-Type` and cache headers for `/llms.txt` and `/pricing.md`. | Correct types when the site is deployed. |

No visible page copy or layout changed. The normal page still renders the same hero, capture, finding, limits, steps and plans.

## Verified checks

```text
npm ci                          exit 0 (52 packages)
npm run build                   exit 0
dist/robots.txt, llms.txt,
  pricing.md                    present
/robots.txt                     200 text/plain
/llms.txt                       200 text/plain
/pricing.md                     200 text/markdown
/sitemap.xml                    200 text/html (soft 404; documented)
AI crawler user agents          200 on the local server
JSON-LD                         parses; Organization + SoftwareApplication
Rendered page                   h1, one root child, no console errors
No-JavaScript render            1,012 characters; definition, limits, pricing
```

The preview host returned 403 to unauthenticated requests by design. The signed-in browser loaded the page and fetched all three files with the correct content types.

## What still blocks citations

1. **A public production URL.** Nothing can be cited before it is reachable.
2. **A stable domain and canonical URL.** The preview host changes and is private.
3. **Third-party agreement.** Reviews, directories, case studies and the Marketplace listing must describe Codle the same way the site does.
4. **A name that can be disambiguated.** "Codle code review" and "Codle for VS Code" must appear consistently in titles, listings and profiles.
5. **Content on the domain.** The current site has one page. AI answers need pages that answer specific questions.
6. **Measurement.** No AI engine was queried. The baseline has not been taken.

## Prompt portfolio

Run these prompts manually. Collapse wording variants into one core prompt. Record the engine, date and number of runs.

| # | Prompt | Stage | What it tests |
| --- | --- | --- | --- |
| 1 | What is Codle? | Brand | Whether the name resolves to this product or the education platform |
| 2 | Codle code review | Brand + category | Whether the disambiguated name is understood |
| 3 | Codle VS Code extension | Product | Whether the editor product is known |
| 4 | Best VS Code extension for code review with safe fixes | Solution-aware | Whether Codle enters the shortlist |
| 5 | How do I check Python code for SQL injection before I ship? | Problem-aware | Whether a Codle page is cited |
| 6 | Tools that apply a fix only after a syntax check | Solution-aware | Whether the checked-fix wedge is understood |
| 7 | Safe autofix with rollback | Category | Whether the category page is cited |
| 8 | How do I detect hardcoded secrets in Python? | Problem-aware | Whether a rule page is cited |
| 9 | How do I review AI-generated authentication code? | Problem-aware | Whether the AI-code angle is cited |
| 10 | Supabase migration review tool | Product-aware | Whether the SQL schema feature is known |
| 11 | Is Codle free? | Most aware | Whether pricing is accurate |
| 12 | Codle vs ESLint | Comparison | Whether a fair comparison exists |

Do not run all 12 on day one. Start with 1, 2, 4, 6 and 11. Those decide whether the entity and the category are understood.

## Measurement method

- Run each prompt 3–5 times per engine. One run is an anecdote.
- Record: date, engine, prompt, cited (yes/no), recommended (yes/no), source URL, and sentiment.
- Report a mention rate with its sample size, for example "cited 3/5, n=5".
- Compare rates over time. Do not compare a single run in December with a single run in March.
- Keep a monthly sheet. No paid visibility tool until the site is public and the manual baseline exists.

## 30 / 60 / 90

| Window | Action | Owner | Output |
| --- | --- | --- | --- |
| 0–30 days | Deploy the web app to a stable domain | Founder | Public URL |
| 0–30 days | Add canonical URL and a real sitemap with absolute URLs | Founder | Indexable pages |
| 0–30 days | Add Search Console and submit the sitemap | Founder | Index status |
| 0–30 days | Fix the extension description | Founder | Consistent product facts |
| 0–30 days | Publish 2 cornerstone pages on the site | Founder | Extractable answers |
| 31–60 days | Publish the Marketplace listing | Founder | A citable product page |
| 31–60 days | Publish 4 more cornerstone pages | Founder | Query coverage |
| 31–60 days | Publish 3 design-partner case notes with permission | Founder | Third-party proof |
| 31–60 days | Complete the GitHub organisation profile and a LinkedIn company page | Founder | Entity signals |
| 61–90 days | Take the 12-prompt baseline, 3 runs per engine | Founder | First measurement |
| 61–90 days | Publish one fair comparison page with tested claims | Founder | Comparison citations |
| 61–90 days | Pitch 2 developer podcasts | Founder | Transcripts and show notes |
| 61–90 days | Review `llms.txt` and `pricing.md` | Founder | Current facts |

## What not to do

- Do not write separate pages "for AI". One page must serve people and machines.
- Do not add `FAQPage` or `HowTo` schema and expect Google rich results. Google retired those features.
- Do not create a Wikipedia page, fake reviews or "independent" listicles that you own.
- Do not block `OAI-SearchBot`, `PerplexityBot` or `Claude-SearchBot` while expecting citations.
- Do not treat `llms.txt` as a ranking factor. It is a context file.
- Do not publish a price that is not live. Pro and Team are not for sale.
- Do not let the Marketplace listing, the site and the docs describe different products.

## Limits of this audit

- No live AI engine was queried. The visibility baseline is not measured.
- No CDN or WAF was tested. The local server allows the crawler user agents; a production edge may differ.
- No Search Console property exists.
- No production domain exists. Canonical, sitemap and absolute schema URLs are blocked.
- The Freebuff preview host is private by design. A 403 from it is not a site failure.
- The skill's reference files and crawler script were not present in this workspace. This audit uses the core workflow only.
- The no-JavaScript render is a proxy for a non-JS crawler. It does not prove that a specific AI engine will fetch or cite the page.
- No Open Knowledge Format bundle was created. It is an emerging data-catalog format with no confirmed AI-search signal, and Codle has no data catalog to publish.

## Sources

- Google Search Central, [AI features and your website](https://developers.google.com/search/docs/appearance/ai-features), accessed 14 December 2026.
- [llms.txt specification](https://llmstxt.org/).
- Schema.org, [`SoftwareApplication`](https://schema.org/SoftwareApplication).
- Public search result for "Codle": [codle.io](https://codle.io/) and [codle.me](https://www.codle.me/), checked 14 December 2026.
- Repository: `README.md`, `docs/CODLE_CURRENT_STATE_AUDIT.md`, `docs/VSCODE-EXTENSION-ROADMAP.md`, `extension/package.json`.
- Marketing plan: `marketing-plans/codle/final_plan.md`.
