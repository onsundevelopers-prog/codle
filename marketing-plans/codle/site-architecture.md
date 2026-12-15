# Codle — site architecture plan

**Date:** 14 December 2026
**Scope:** the public Codle website: page hierarchy, navigation, URLs and internal links
**Basis:** the current React app, `marketing-plans/codle/final_plan.md` and `marketing-plans/codle/ai-seo-audit.md`

**Context file:** `.agents/product-marketing.md` does not exist. This plan uses the live landing page, `web/src/App.tsx`, the marketing plan and the AI search audit.

## 1. Recommendation

Keep the site small and flat. Add one content section, **`/guides`**, with eight technical guides. Add four supporting pages: **`/pricing`**, **`/security`**, **`/about`** and **`/changelog`**. Keep every existing app route working: `/`, `/scan`, `/login`, `/auth/callback` and `/dashboard`.

This is a restructuring of a one-page marketing site into a small multi-page site. It is not a new site and not a platform migration. The site is a SaaS marketing site with a technical content section. It is not a blog, a docs site or a store. Maximum depth is two levels: `/guides/{slug}`. Every marketing page is at most two clicks from the homepage.

Do not add a `/features` page. The homepage already explains the product. Do not add `/docs` until the documentation moves off GitHub. Do not add `/customers` or `/compare` until there are customers and tested comparisons.

### Audience and goals

| Audience | What they need | Pages |
| --- | --- | --- |
| Developers at small teams and agencies | See the rule, the line and the safe fix | Home, Guides |
| Technical buyers and reviewers | Understand price, data handling and limits | Pricing, Security |
| AI answer engines and agents | Consistent facts they can quote | `/llms.txt`, `/pricing.md`, guide pages |

The site has four goals: get a developer to try the extension, explain the checked fix, support a trust review, and answer specific code-review questions in search and AI answers.

## 2. Current state

| Area | Current state | Consequence |
| --- | --- | --- |
| Marketing pages | One page at `/` with anchor sections `#what`, `#finding`, `#limits`, `#how`, `#plans`; 14 planned | No page can rank for a specific question |
| Pricing | A section on `/`; `/pricing.md` for agents | No stable page to link to or cite |
| Security and data | No page; facts are in the repository docs | Weak trust signal for a tool that edits code |
| Guides | None; the marketing plan names 8 pages | No search entry points beyond the homepage |
| About | None | No author or entity signal |
| Changelog | None | No visible freshness signal |
| App routes | `/scan`, `/login`, `/auth/callback`, `/dashboard` | Must be preserved |
| Platform | Vite + React Router on Vercel | No migration; app routes are client-side |
| Page count | 1 marketing page; 4 app routes | 14 marketing pages planned |
| Shared layout | Each page has its own header; no shared marketing header or footer | New pages would duplicate markup |
| Mobile nav | Header nav is hidden below 760 px with no menu | Mobile users cannot reach sections |
| 404 | SPA catch-all returns `index.html` with HTTP 200 | Soft 404s; `/sitemap.xml` returns HTML |
| `/scan` | Public status page, not linked from the site | Orphan page |
| Domain | No production domain | Canonical URLs, sitemap and absolute links are blocked |

## 3. Site type and depth

| Decision | Choice | Why |
| --- | --- | --- |
| Site type | SaaS marketing + technical guides | The product is one tool; the content answers specific review questions |
| Depth | 2 levels | Home → Guides → Guide is two clicks |
| URL root for content | `/guides/{slug}` | Clear, short, no dates, no IDs |
| Docs | Stay on GitHub for now | The docs are developer material; a thin `/docs` hub would add no value |
| Blog | No | The guides are the content; a blog implies a cadence the team cannot keep |
| Comparison pages | Deferred to Q3 | Need tested claims and real differentiation |
| Legal pages | Required before hosted accounts or billing | Do not publish placeholders |

## 4. Page hierarchy

```
Homepage (/)
├── Pricing (/pricing)
├── Security (/security)
├── Guides (/guides)
│   ├── SQL injection in Python (/guides/sql-injection-python)
│   ├── Safe autofix with rollback (/guides/safe-autofix-rollback)
│   ├── Review AI-generated auth (/guides/review-ai-generated-auth)
│   ├── Supabase migration review (/guides/supabase-migration-review)
│   ├── VS Code Problems panel (/guides/vscode-problems-panel)
│   ├── Local-first code analysis (/guides/local-first-code-analysis)
│   ├── Hardcoded secrets in Python (/guides/hardcoded-secrets-python)
│   └── Code review for small teams (/guides/code-review-small-teams)
├── About (/about)
├── Changelog (/changelog)
├── Sign in (/login)
│   └── Dashboard (/dashboard) [private]
├── Auth callback (/auth/callback)
├── Scan status (/scan)
├── Privacy (/privacy) [before hosted accounts]
├── Terms (/terms) [before hosted accounts]
└── Not found (*)
```

Machine files stay at the root and are not pages: `/robots.txt`, `/llms.txt`, `/pricing.md`.

## 5. Visual sitemap

```mermaid
graph TD
    subgraph Header["Header navigation"]
        HOME["Home /"]
        HOW["How it works /#how"]
        GUIDES["Guides /guides"]
        PRICING["Pricing /pricing"]
        SECURITY["Security /security"]
        SIGNIN["Sign in /login"]
        CTA["Start free or waitlist"]
    end

    subgraph Marketing["Marketing pages"]
        ABOUT["About /about"]
        CHANGELOG["Changelog /changelog"]
        SCAN["Scan status /scan"]
    end

    subgraph Guides["Guides hub and spokes"]
        G1["SQL injection /guides/sql-injection-python"]
        G2["Safe autofix /guides/safe-autofix-rollback"]
        G3["AI auth review /guides/review-ai-generated-auth"]
        G4["Supabase migration /guides/supabase-migration-review"]
        G5["Problems panel /guides/vscode-problems-panel"]
        G6["Local-first analysis /guides/local-first-code-analysis"]
        G7["Hardcoded secrets /guides/hardcoded-secrets-python"]
        G8["Small teams /guides/code-review-small-teams"]
    end

    subgraph App["App routes"]
        LOGIN["Login /login"]
        CALLBACK["Auth callback /auth/callback"]
        DASH["Dashboard /dashboard"]
    end

    subgraph Footer["Footer navigation"]
        DOCS["Docs on GitHub"]
        SOURCE["Source on GitHub"]
        PRIVACY["Privacy /privacy (later)"]
        TERMS["Terms /terms (later)"]
    end

    HOME --> HOW
    HOME --> GUIDES
    HOME --> PRICING
    HOME --> SECURITY
    HOME --> ABOUT
    HOME --> CHANGELOG
    HOME --> SCAN

    GUIDES --> G1
    GUIDES --> G2
    GUIDES --> G3
    GUIDES --> G4
    GUIDES --> G5
    GUIDES --> G6
    GUIDES --> G7
    GUIDES --> G8

    SIGNIN --> LOGIN
    CTA --> LOGIN
    LOGIN --> CALLBACK
    CALLBACK --> DASH
    HOME --> DOCS
    HOME --> SOURCE
    HOME --> PRIVACY
    HOME --> TERMS
```

## 6. URL map

| Page | URL | Parent | Nav location | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| Homepage | `/` | — | Header logo | High | Exists |
| Guides hub | `/guides` | Homepage | Header | High | New |
| SQL injection in Python | `/guides/sql-injection-python` | Guides | Hub card | High | New |
| Safe autofix with rollback | `/guides/safe-autofix-rollback` | Guides | Hub card | High | New |
| Review AI-generated auth | `/guides/review-ai-generated-auth` | Guides | Hub card | Medium | New |
| Supabase migration review | `/guides/supabase-migration-review` | Guides | Hub card | Medium | New |
| VS Code Problems panel | `/guides/vscode-problems-panel` | Guides | Hub card | Medium | New |
| Local-first code analysis | `/guides/local-first-code-analysis` | Guides | Hub card | Medium | New |
| Hardcoded secrets in Python | `/guides/hardcoded-secrets-python` | Guides | Hub card | Medium | New |
| Code review for small teams | `/guides/code-review-small-teams` | Guides | Hub card | Medium | New |
| Pricing | `/pricing` | Homepage | Header | High | New |
| Security and data | `/security` | Homepage | Header and footer | High | New |
| About | `/about` | Homepage | Footer | Medium | New |
| Changelog | `/changelog` | Homepage | Footer | Medium | New |
| Sign in | `/login` | Homepage | Header action | High | Exists; verify flow |
| Dashboard | `/dashboard` | Login | None | High | Exists; private |
| Auth callback | `/auth/callback` | Login | None | High | Exists |
| Scan status | `/scan` | Homepage | Footer | Low | Exists; link or noindex |
| Not found | `*` | — | None | Low | Exists |
| Privacy | `/privacy` | Homepage | Footer | Required before hosted accounts | Not built |
| Terms | `/terms` | Homepage | Footer | Required before hosted accounts | Not built |
| Compare pages | `/compare/{competitor}` | Homepage | None | Q3 candidate | Not built |
| Docs | GitHub repository | Homepage | Footer | Medium | External |
| Marketplace listing | External | — | Header or footer | High when live | Not published |

## 7. Navigation spec

### Header

Desktop, left to right:

1. Codle logo → `/`
2. `How it works` → `/#how`
3. `Guides` → `/guides`
4. `Pricing` → `/pricing`
5. `Security` → `/security`
6. `Sign in` → `/login`
7. `Start free` button → `/login` (or `/waitlist` if sign-in is not ready)

This is four section links plus two actions. It is inside the 4–7 item limit.

Remove `A real finding`, `Limits` and `Plans` from the header. They become homepage links and footer links. A header with six anchors and two CTAs is too crowded.

**CTA rule:** use `Start free` only when a new user can complete the path. If the GitHub callback is not verified, use `Join the waitlist` and a real email form. Do not send paid or launch traffic to a button that fails.

### Mobile

- Row: logo, `Start free` button, menu button.
- Menu panel: the four section links, `Sign in`, and the `Development build` status line.
- Close the panel on link click, Escape and outside click.
- Set `aria-expanded` and `aria-controls` on the menu button.
- The current CSS hides the nav below 760 px with no replacement. This is a usability bug, not a style choice.

### Sidebar

No sidebar in Phase 1. The guides hub is a card grid. Add a sidebar only if the guide library grows beyond 12 pages.

### Footer

| Column | Links |
| --- | --- |
| **Product** | How it works (`/#how`), Guides (`/guides`), Pricing (`/pricing`), Security (`/security`), Web scan (`/scan`) |
| **Resources** | Docs (GitHub), Source (GitHub), Changelog (`/changelog`) |
| **Company** | About (`/about`), Contact (`mailto:onsundevelopers@gmail.com`) |
| **Legal** | Privacy (`/privacy`), Terms (`/terms`) — add only when the pages exist |

Do not show dead legal links. A footer link to a 404 is worse than no link.

Bottom line: `© 2026 Codle`, `Development build`, `Local-first · Rules work without AI`.

### Breadcrumbs

- `/guides`: Home > Guides
- `/guides/{slug}`: Home > Guides > [Guide title]
- `/pricing`, `/security`, `/about`, `/changelog`: Home > [Page]
- Homepage and app routes: no breadcrumbs.

Use `<nav aria-label="Breadcrumb">` and an ordered list. Every segment is a link except the current page. Add `BreadcrumbList` JSON-LD on guide pages when the section is built.

## 8. Internal linking plan

### Hub and spokes

`/guides` is the hub. Each guide links back to the hub and to two related guides.

| Group | Guides | Shared link target |
| --- | --- | --- |
| Security defects | SQL injection, hardcoded secrets, AI auth | `/security`, `/pricing` |
| Safe repair | Safe autofix, VS Code Problems panel | `/guides/safe-autofix-rollback`, `/pricing` |
| Data | Supabase migration review | `/guides/local-first-code-analysis` |
| Privacy and architecture | Local-first analysis | `/security`, `/guides/safe-autofix-rollback` |
| Teams | Code review for small teams | `/pricing`, `/guides/sql-injection-python` |

Each guide should have at least five internal links: hub, two related guides, pricing and security. At 1,000–1,500 words, that is inside the 5–10 links per 1,000 word guideline.

### Cross-section links

| From | To | Anchor idea |
| --- | --- | --- |
| Home `#finding` | `/guides/sql-injection-python` | "Read the full SQL injection finding" |
| Home `#how` | `/guides/safe-autofix-rollback` | "How the syntax check and rollback work" |
| Home `#limits` | `/security` | "What Codle does and does not send" |
| Home `#plans` | `/pricing` | "See the full plan comparison" |
| Home `#what` | `/guides` | "Browse the rule guides" |
| Pricing | `/security`, `/guides/safe-autofix-rollback` | "How fixes are checked" |
| Security | `/guides/local-first-code-analysis`, GitHub security model | "What leaves your machine" |
| About | GitHub, `mailto:` contact, `/changelog` | "See what changed" |
| Changelog | The guide for each new rule | "Read the rule" |

### Orphan page audit

| Page | Inbound links now | Action |
| --- | --- | --- |
| `/` | Logo, external links | Fine |
| `/scan` | None | Add to footer as "Web scan" or add `noindex` |
| `/login` | Header actions | Fine |
| `/auth/callback` | GitHub redirect only | Not a marketing page |
| `/dashboard` | After login only | Private; keep out of navigation |
| `/llms.txt`, `/pricing.md` | Head links and `llms.txt` | Machine files, not pages |
| New guide pages | None yet | Link from `/guides` and two related guides |

### Rules

- Use descriptive anchor text. No "click here" or "read more".
- Do not link `Start free` from guide body copy until the sign-in path works. Use "See how the check works" instead.
- Link to the GitHub docs with a clear label that the user leaves the site.
- No link farms. Every link must help the reader finish the task.

## 9. URL rules and redirects

- **Preserve:** `/`, `/scan`, `/login`, `/auth/callback`, `/dashboard`.
- **Preserve hash anchors:** `#top`, `#what`, `#finding`, `#limits`, `#how`, `#plans`. Keep the homepage sections or add a client-side hash redirect. Do not break existing links.
- **No legacy content URLs** exist, so no mass redirects are needed.
- **Trailing slash:** choose no trailing slash. Set `trailingSlash: false` in `vercel.json` at deployment.
- **Lowercase:** all URLs are lowercase. React Router is case-sensitive, so `/Pricing` should 404 or redirect to `/pricing`.
- **No dates, IDs or query strings** in content URLs.
- **404:** the SPA catch-all returns HTTP 200 for unknown paths. Keep it for now, but add prerender/SSR before the guide library grows. A real 404 status is a technical SEO gap, recorded in the AI search audit.
- **Sitemap and canonical:** blocked on the domain. Add both at deployment, with absolute URLs.

## 10. Page templates

| Page | Required blocks |
| --- | --- |
| `/guides` | One-sentence definition, group headings, 8 cards with the question each answers |
| Guide | Query-shaped H1, 40–60 word answer, real code sample, rule id and consequence, fix or refusal, limits, 2 related guides, CTA |
| `/pricing` | Current status, Free / Pro / Team table, "not for sale" labels, no fake checkout, link to security |
| `/security` | Data flow, what is sent, what is not sent, retention, backup and rollback, how to report a vulnerability, GitHub security model |
| `/about` | Who builds Codle, why, current stage, GitHub link, contact. No invented team or funding |
| `/changelog` | Dated rule and product changes, each linked to a guide or doc |

## 11. Build phases

| Phase | Work | Output |
| --- | --- | --- |
| **Phase 1** (3–4 weeks) | Extract a shared marketing header/footer. Add `/pricing`, `/security`, `/guides`, `/about`. Publish 2 guides: SQL injection and safe autofix. Add a mobile menu. Link the homepage sections to the new pages. | A coherent 7-page marketing site |
| **Phase 2** (4–6 weeks) | Add 4 guides, `/changelog`, breadcrumbs and `BreadcrumbList` schema. Add canonical and sitemap at deployment. Link `/scan` from the footer. | 12-page site with a content hub |
| **Phase 3** (Q3) | Add the last 2 guides. Add tested comparison pages only when the claims are fair. Add privacy and terms before hosted accounts. Add the Marketplace link. | Complete 14-page first-year site |

## 12. Open decisions

| # | Decision | Needed by | Default |
| --- | --- | --- | --- |
| 1 | Production domain | Phase 1 | No canonical or sitemap |
| 2 | Sign-in readiness | Before any launch traffic | Use a waitlist CTA |
| 3 | Docs stay on GitHub or move to `/docs` | Phase 2 | Stay on GitHub |
| 4 | Legal pages and entity | Before hosted accounts | Do not publish placeholders |
| 5 | Comparison pages | Q3 | Only after tested claims |
| 6 | Content owner for 8 guides | Phase 1 | Founder writes; contractor edits |
| 7 | Analytics provider | Phase 2 | No page-level measurement |
| 8 | `/about` level of personal detail | Phase 1 | Founder name and GitHub only |

## 13. Limits of this plan

- No page was built and no route was changed. This is an architecture plan.
- The skill's reference files (`site-type-templates.md`, `navigation-patterns.md`, `platforms-and-migration.md`, `mermaid-templates.md`) were not present in this workspace. The plan uses the core templates from the skill.
- No user interviews, analytics or Search Console data were available. Priorities come from the marketing plan and the current app.
- The site is not deployed. URL, canonical, sitemap and redirect behavior cannot be verified against a production host.
- The `/login` flow exists but a complete external GitHub callback has not been verified. The CTA is conditional until it is.

## Sources

- `web/src/App.tsx`, `web/src/pages/LandingPage.tsx`, `web/src/pages/ScanPage.tsx`
- `marketing-plans/codle/final_plan.md`
- `marketing-plans/codle/ai-seo-audit.md`
- `README.md`
- `docs/VSCODE-EXTENSION-ROADMAP.md`
