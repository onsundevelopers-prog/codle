import Background from "@/sections/hero-and-product-preview/Background";
import { CodleMark } from "@/codle/CodleMark";
import { ShinyButton } from "@/components/ui/shiny-button";
import { DownloadMenu } from "@/components/DownloadMenu";
import { LiveDemo } from "@/components/LiveDemo";
import "@/codle/codle.css";
import "@/codle/landing.css";

const nav = [
  ["Try the demo", "#demo"],
  ["Surfaces", "#surfaces"],
  ["Limits", "#limits"],
  ["Plans", "#plans"],
];

const facts = [
  [
    "Local-first",
    "The desktop app checks code on your computer with its own local engine. Hosted scans read only the repository you authorize.",
  ],
  [
    "Rule-backed",
    "Each finding names a rule, a file and a line. The rules work with no AI and no API key.",
  ],
  [
    "Safe fixes",
    "Accept shows the patch. Codle saves a backup, checks the syntax and restores the file if the check fails.",
  ],
  [
    "Three surfaces",
    "VS Code and Cursor, a desktop app, and a web dashboard for GitHub scans. Start in your browser with no sign-in.",
  ],
];

const surfaces = [
  {
    id: "editor",
    tag: "In the editor",
    title: "VS Code and Cursor",
    text: "See an underline at the line, the rule id and the reason in hover, and apply a Quick Fix without leaving the file. The Problems panel lists every finding and the status bar keeps the count.",
    img: "/editor.png",
    alt: "VS Code with Codle running: six findings underlined in buggy_example.py, the Problems panel listing rule ids, and the status bar showing Codle: 6 issues.",
    caption: "Real capture: six findings in buggy_example.py.",
    note: "The extension reads findings from the local engine in the Codle desktop app today.",
  },
  {
    id: "desktop",
    tag: "On your machine",
    title: "Desktop app",
    text: "Open one file or scan a folder. Read each finding with its rule id and impact, preview the patch as a diff, then apply it with a backup and syntax check. The local engine starts with the app.",
    img: "/desktop-tour.png",
    alt: "Codle desktop app showing findings for buggy_example.py, a rule id, why it matters and a safe-fix preview button.",
    caption: "Real capture: findings and a safe-fix preview in the desktop app.",
    note: "Local engine. No account needed for local checks.",
  },
  {
    id: "web",
    tag: "On the web",
    title: "Web dashboard",
    text: "Sign in with GitHub to scan an authorized repository, read findings with file and line evidence, and parse SQL migrations into tables, columns and relationships. Optional: the local apps work without it.",
    img: "/dashboard-schema.png",
    alt: "Codle web dashboard showing SQL migration parsing with table matches and foreign keys.",
    caption: "Real capture: SQL schema parsing in the dashboard.",
    note: "GitHub sign-in is only for the hosted dashboard.",
    className: "lp-surface--web",
  },
];

const limits = [
  {
    title: "The editor extension needs the desktop app",
    text: "The VS Code and Cursor extension reads findings from the local engine inside the Codle desktop app today. Keep the app open while you use the extension. A standalone engine for the extension is in development.",
  },
  {
    title: "No billing or team features",
    text: "Pro and Team are not for sale. There is no checkout, shared rule set, team dashboard or review history shared between people.",
  },
  {
    title: "Rules, not a full audit",
    text: "Codle finds specific defects that rules can name. It does not trace call graphs, measure test coverage or replace human review.",
  },
  {
    title: "Scan limits",
    text: "Hosted repository scans read at most 300 source files and 12 MB, and stop after 240 seconds. A scan that reaches a limit says it is partial.",
  },
];

const steps = [
  {
    n: "01",
    title: "Open a file or folder",
    text: "Use the desktop app on your computer, or open a file in VS Code or Cursor with Codle running. The rules run on the local Codle engine, not in the cloud.",
  },
  {
    n: "02",
    title: "Read the finding",
    text: "Every finding gives the rule id, the line, why it matters and what to do. No vague score and no hidden model.",
  },
  {
    n: "03",
    title: "Apply or dismiss",
    text: "Accept shows the patch. Codle saves a backup, writes the change, checks the syntax and restores the file if the check fails. Dismiss leaves the file alone.",
  },
];

const installSteps = [
  {
    os: "Windows 10 / 11",
    text: "Download the 64-bit zip and unzip it. Run Codle.exe. If Windows shows “Windows protected your PC”, click More info, then Run anyway.",
  },
  {
    os: "macOS",
    text: "Download the Apple silicon or Intel zip and unzip it. Right-click Codle.app and choose Open. Click Open again if asked. Do not double-click the app the first time.",
  },
  {
    os: "Linux",
    text: "Download the 64-bit AppImage. Mark it executable with chmod +x, then run it.",
  },
];

const faqs = [
  {
    q: "Do I need an account to try Codle?",
    a: "No. The browser demo and the desktop app need no account. GitHub sign-in is only for the hosted web dashboard and its repository scans.",
  },
  {
    q: "Is my code uploaded?",
    a: "In the desktop app, checks run on your computer. The browser demo sends the snippet you paste to Codle's server to run the same rules; Codle does not save it to a database. Hosted repository scans read only the repository you authorize.",
  },
  {
    q: "Why do Windows and macOS show a warning?",
    a: "The current downloads are unsigned test builds. On Windows, click More info, then Run anyway. On macOS, right-click Codle.app and choose Open. Signed and notarized builds are the next release step.",
  },
  {
    q: "Which languages does Codle read?",
    a: "Python, JavaScript, JSX, TypeScript, TSX, CSS, SCSS, Less, HTML and JSON. Rules are pattern-based, so coverage varies by language.",
  },
  {
    q: "Does the extension work in VS Code and Cursor?",
    a: "Codle is built as a VS Code extension and ships as a .vsix file. Install it in VS Code, or in Cursor through Install from VSIX. Today it reads findings from the Codle desktop app's local engine.",
  },
  {
    q: "What does Pro include, and when can I buy it?",
    a: "Pro is planned, not for sale. The planned price is $9 per month when it ships, with more hosted scans, scan history and pull-request annotations. Nothing is charged today.",
  },
  {
    q: "What are the demo and scan limits?",
    a: "The browser demo accepts up to 500 lines or 20,000 characters per check and 60 checks per hour per visitor. Hosted repository scans read at most 300 files and 12 MB, and stop after 240 seconds. A scan that reaches a limit is marked partial.",
  },
];

function goToDemo() {
  const demo = document.getElementById("demo");
  if (!demo) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  demo.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

function Header() {
  return (
    <header className="lp-header">
      <div className="lp-header-inner">
        <a className="lp-brand" href="#top" aria-label="Codle home">
          <span className="lp-logo">
            <CodleMark size={20} />
          </span>
          <b>Codle</b>
          <span className="lp-build">Development build</span>
        </a>
        <nav className="lp-nav" aria-label="Main">
          {nav.map(([label, href]) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
        </nav>
        <div className="lp-actions">
          <a className="lp-login" href="/login">
            Sign in
          </a>
          <a className="cd-btn cd-btn--ink cd-btn--sm" href="#demo">
            Try the demo
          </a>
        </div>
      </div>
    </header>
  );
}

export function LandingPage() {
  return (
    <div className="codle-site lp" id="top">
      <div className="lp-field" aria-hidden="true">
        <Background />
      </div>

      <Header />

      <main>
        <section className="lp-hero" aria-labelledby="lp-title">
          <div className="lp-hero-copy">
            <p className="cd-eyebrow">Local-first code review for VS Code, Cursor and desktop</p>
            <h1 id="lp-title">
              See the problem.
              <br />
              Understand the rule.
              <br />
              <span>Apply the fix.</span>
            </h1>
            <p className="lp-lede">
              Codle checks the code you are working on. Every finding names the rule, the file and
              the line, and says what can go wrong. Fixes are written only after a syntax check,
              with a backup and rollback. Try the rules in your browser, or run Codle on your own
              machine.
            </p>
            <div className="lp-hero-actions">
              <ShinyButton size="lg" className="lp-primary" onClick={goToDemo}>
                Try it on your code
              </ShinyButton>
              <DownloadMenu />
            </div>
            <p className="lp-fine">
              Browser demo without sign-in · Free core · No card · AI is optional
            </p>
          </div>

          <figure className="lp-shot">
            <div className="lp-window">
              <div className="lp-window-bar">
                <span className="lp-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="lp-window-name">VS Code · Codle 0.1.0</span>
                <span className="lp-window-meta">buggy_example.py</span>
              </div>
              <div className="lp-shot-frame">
                <img
                  src="/editor.png"
                  alt="VS Code with Codle running: six findings underlined in buggy_example.py, the Problems panel listing rule ids, and the status bar reading Codle: 6 issues."
                  width={1600}
                  height={900}
                />
              </div>
            </div>
            <figcaption>
              <b>Real capture.</b> VS Code running the Codle 0.1.0 extension on buggy_example.py:
              six findings, each with a rule id.
            </figcaption>
          </figure>
        </section>

        <section className="lp-facts" aria-label="Codle in short">
          {facts.map(([title, text]) => (
            <div className="lp-fact" key={title}>
              <span>{title}</span>
              <p>{text}</p>
            </div>
          ))}
        </section>

        <LiveDemo />

        <section className="lp-section lp-surfaces" id="surfaces" aria-labelledby="surfaces-title">
          <div className="lp-head">
            <p className="cd-eyebrow">Three surfaces, one set of rules</p>
            <h2 id="surfaces-title">
              Stay in the editor.
              <span>Or review in the desktop app and on the web.</span>
            </h2>
            <p className="lp-head-note">
              The same findings appear where you work. The desktop app runs the engine locally, the
              extension shows it inline in VS Code and Cursor, and the dashboard covers hosted
              GitHub scans.
            </p>
          </div>

          <div className="lp-surface-grid">
            {surfaces.map((surface) => (
              <article className="lp-surface" key={surface.id}>
                <figure className={`lp-surface-shot${surface.className ? ` ${surface.className}` : ""}`}>
                  <img src={surface.img} alt={surface.alt} loading="lazy" />
                </figure>
                <div className="lp-surface-body">
                  <div className="lp-surface-top">
                    <span className="lp-tag">{surface.tag}</span>
                  </div>
                  <h3>{surface.title}</h3>
                  <p>{surface.text}</p>
                  <p className="lp-surface-note">{surface.note}</p>
                </div>
              </article>
            ))}
          </div>
          <p className="lp-caption-note">
            Real captures from the current development build. The desktop and VS Code captures
            use buggy_example.py from the samples folder.
          </p>
        </section>

        <section className="lp-section lp-limits" id="limits" aria-labelledby="limits-title">
          <div className="lp-head">
            <p className="cd-eyebrow">Read this before you try it</p>
            <h2 id="limits-title">
              What it does not do.
              <span>The list is short, and it is honest.</span>
            </h2>
            <p className="lp-head-note">
              A tool page that claims everything cannot be checked. These are the gaps.
            </p>
          </div>

          <div className="lp-limit-grid">
            {limits.map((item) => (
              <article className="lp-limit" key={item.title}>
                <span className="lp-limit-flag">Limit</span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="lp-section lp-how" id="how" aria-labelledby="how-title">
          <div className="lp-head">
            <p className="cd-eyebrow">How it works</p>
            <h2 id="how-title">
              One check. Three steps.
              <span>All inside the file.</span>
            </h2>
          </div>

          <ol className="lp-steps">
            {steps.map((step) => (
              <li key={step.n}>
                <span className="lp-step-num">{step.n}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="lp-section" id="plans" aria-labelledby="plans-title">
          <div className="lp-head">
            <p className="cd-eyebrow">Plans</p>
            <h2 id="plans-title">
              Free while it is a development build.
              <span>Pro is planned, not for sale.</span>
            </h2>
          </div>

          <div className="lp-plans">
            <article className="lp-plan">
              <div className="lp-plan-top">
                <span className="lp-tag">Free · available now</span>
                <h3>$0</h3>
                <p>For one developer, on their own machine. No card and no account needed.</p>
              </div>
              <ul>
                <li>Browser demo: up to 60 checks per hour</li>
                <li>Desktop app: single-file and folder scans on your computer</li>
                <li>VS Code and Cursor extension with inline findings and Quick Fix</li>
                <li>Fixes with diff, backup, syntax check and rollback</li>
                <li>Web dashboard with GitHub sign-in and repository scans within limits</li>
              </ul>
              <a className="cd-btn cd-btn--ink" href="#demo">
                Try the demo
              </a>
            </article>

            <article className="lp-plan lp-plan--next">
              <div className="lp-plan-top">
                <span className="lp-tag">Pro · planned</span>
                <h3>Not for sale</h3>
                <p>
                  Planned price: $9 per month when it ships. Nothing is charged today and there is
                  no checkout.
                </p>
              </div>
              <ul>
                <li>More hosted repository scans and scan history</li>
                <li>Pull-request annotations and scheduled rescans</li>
                <li>Shared rules and review history for small teams, later</li>
                <li>Priority rules and stack packs</li>
                <li>One flat price: no credits and no per-scan meter</li>
              </ul>
              <a
                className="cd-btn cd-btn--ghost"
                href="mailto:onsundevelopers@gmail.com?subject=Codle%20Pro"
              >
                Tell me what you need
              </a>
            </article>
          </div>
        </section>

        <section className="lp-section lp-install" id="install" aria-labelledby="install-title">
          <div className="lp-head">
            <p className="cd-eyebrow">Install</p>
            <h2 id="install-title">
              Download. Unzip. Open.
              <span>Unsigned test builds, with the steps to match.</span>
            </h2>
            <p className="lp-head-note">
              These builds are not signed yet. Follow the steps below to open them on the first
              try. Signed and notarized builds are the next release step.
            </p>
          </div>

          <div className="lp-install-grid">
            {installSteps.map((item, index) => (
              <article className="lp-install-card" key={item.os}>
                <span className="lp-install-num">0{index + 1}</span>
                <h3>{item.os}</h3>
                <p>{item.text}</p>
              </article>
            ))}
          </div>

          <div className="lp-install-extra">
            <p>
              <strong>VS Code and Cursor:</strong> download the .vsix, open the Extensions view,
              choose <em>Install from VSIX…</em> and pick the file. Keep the Codle desktop app open
              while you use the extension today.
            </p>
            <div className="lp-install-links">
              <a href="/downloads/codle-0.1.0.vsix" download>
                VS Code / Cursor extension (.vsix)
              </a>
              <a href="/downloads/SHA256SUMS.txt" target="_blank" rel="noreferrer">
                SHA-256 checksums
              </a>
              <a
                href="https://github.com/onsundevelopers-prog/codle"
                target="_blank"
                rel="noreferrer"
              >
                Source on GitHub
              </a>
            </div>
          </div>
        </section>

        <section className="lp-section lp-faq" id="faq" aria-labelledby="faq-title">
          <div className="lp-head">
            <p className="cd-eyebrow">Questions</p>
            <h2 id="faq-title">
              The short answers.
              <span>Before you download or paste code.</span>
            </h2>
          </div>

          <div className="lp-faq-list">
            {faqs.map((item) => (
              <details className="lp-faq-item" key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="lp-cta" aria-labelledby="cta-title">
          <div className="lp-cta-card">
            <div>
              <span className="lp-cta-mark">
                <CodleMark size={20} />
                <b>Codle</b>
              </span>
              <h2 id="cta-title">
                Check the line
                <br />
                before you ship it.
              </h2>
              <p>
                Open a file, read the finding, apply the fix. The decision stays with you, and the
                file changes only when you say so.
              </p>
            </div>
            <div className="lp-cta-actions">
              <ShinyButton size="lg" className="lp-primary" onClick={goToDemo}>
                Try it on your code
              </ShinyButton>
              <DownloadMenu />
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-main">
          <div className="lp-footer-brand">
            <a className="lp-brand" href="#top">
              <span className="lp-logo">
                <CodleMark size={20} />
              </span>
              <b>Codle</b>
              <span className="lp-build">Development build</span>
            </a>
            <p>Rule-backed code review and safe repair for VS Code, Cursor and the desktop app.</p>
          </div>
          <div className="lp-footer-cols">
            <div>
              <h4>Product</h4>
              <a href="#demo">Try the demo</a>
              <a href="#surfaces">Surfaces</a>
              <a href="#limits">Limits</a>
              <a href="#plans">Plans</a>
              <a href="#faq">Questions</a>
            </div>
            <div>
              <h4>Install</h4>
              <a href="#install">Install steps</a>
              <a href="/downloads/codle-0.1.0.vsix" download>
                VS Code / Cursor extension
              </a>
              <a href="/downloads/SHA256SUMS.txt" target="_blank" rel="noreferrer">
                SHA-256 checksums
              </a>
              <a
                href="https://github.com/onsundevelopers-prog/codle"
                target="_blank"
                rel="noreferrer"
              >
                Source on GitHub
              </a>
            </div>
            <div>
              <h4>More</h4>
              <a href="/login">Sign in</a>
              <a href="mailto:onsundevelopers@gmail.com">Contact</a>
            </div>
          </div>
        </div>
        <div className="lp-footer-bottom">
          <span>© 2026 Codle</span>
          <span>Local-first · Rules work without AI</span>
        </div>
      </footer>
    </div>
  );
}

export default LandingPage;
