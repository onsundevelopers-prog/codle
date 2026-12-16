import Background from "@/sections/hero-and-product-preview/Background";
import { CodleMark } from "@/codle/CodleMark";
import { ShinyButton } from "@/components/ui/shiny-button";
import { DownloadMenu } from "@/components/DownloadMenu";
import "@/codle/codle.css";

const nav = [
  ["What it does", "#what"],
  ["A real finding", "#finding"],
  ["Limits", "#limits"],
  ["Plans", "#plans"],
];

const facts = [
  ["Local first", "The desktop app checks projects on your computer. Hosted scans read only the GitHub repository you authorize."],
  ["Rules", "Each finding names a rule, a file and a line. No AI required."],
  ["Checked", "A fix is written only after a syntax check. It rolls back on failure."],
  ["Wide", "VS Code, a desktop app and the web dashboard with GitHub repository scans."],
];

const capabilities = [
  {
    n: "01",
    title: "Finds specific defects",
    text: "Hardcoded keys, SQL built from strings, eval, empty exception handlers, blocking calls in async code, nested loops, leftover console.log and TODO markers.",
    tag: "Rule-backed",
  },
  {
    n: "02",
    title: "Shows them in the editor",
    text: "An underline at the line, an entry in the Problems panel, the rule id, hover text, a status-bar count and a code action. You stay in the file.",
    tag: "VS Code",
  },
  {
    n: "03",
    title: "Applies a fix with checks",
    text: "Accept shows the patch. Codle refuses unsafe edits, writes a backup, checks the syntax and restores the file if the check fails.",
    tag: "Safe repair",
  },
  {
    n: "04",
    title: "Scans more than one file",
    text: "Scan a project folder in the desktop app or VS Code, or scan an authorized GitHub repository and parse SQL migrations in the web dashboard.",
    tag: "Local and web",
  },
];

const limits = [
  {
    title: "No billing or team features",
    text: "Pro and Team are not for sale. There is no checkout, shared rule set, team dashboard or review history shared between people.",
  },
  {
    title: "Scan limits",
    text: "Hosted repository scans read at most 300 source files, 12 MB and stop after 240 seconds. A scan that reaches a limit says it is partial.",
  },
  {
    title: "No call graph or test coverage view",
    text: "Codle does not trace callers or measure which tests cover a change. It reads the file and runs its rules.",
  },
  {
    title: "AI is optional, not the product",
    text: "The rules work with no AI. If you turn on AI explanations, they use your own key, a server key or a local model.",
  },
];

const steps = [
  {
    n: "01",
    title: "Open a file",
    text: "The extension sends the open file to the Codle backend you choose: the hosted API by default, or a local API. It checks the text against the rule set as you type.",
  },
  {
    n: "02",
    title: "Read the finding",
    text: "The Problems panel lists the rule, the line and what can go wrong. Hover shows the same in the editor.",
  },
  {
    n: "03",
    title: "Apply or dismiss",
    text: "Apply shows the patch, writes it with a backup, then checks the syntax. A broken result is rolled back. Dismiss leaves the file alone.",
  },
];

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
          <a className="cd-btn cd-btn--ink cd-btn--sm" href="/login">
            Find issues for free
          </a>
        </div>
      </div>
    </header>
  );
}

function CodeSample() {
  const rows: [number, string][] = [
    [1, "# buggy_example.py"],
    [2, ""],
    [3, 'api_key = "sk-live-abc123supersecretkey"'],
    [4, ""],
    [5, "def get_user(user_id):"],
    [6, '    query = f"SELECT * FROM users WHERE id = {user_id}"'],
    [7, "    return db.execute(query)"],
  ];

  return (
    <div className="lp-code" aria-label="Code from buggy_example.py">
      <div className="lp-code-bar">
        <span className="lp-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="lp-code-name">samples/buggy_example.py</span>
        <span className="lp-code-lang">Python</span>
      </div>
      <div className="lp-code-body">
        {rows.map(([n, line]) => (
          <div key={n} className={`lp-line${n === 6 ? " is-hit" : ""}`}>
            <span className="lp-ln">{n}</span>
            <code>{line}</code>
          </div>
        ))}
      </div>
    </div>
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
            <p className="cd-eyebrow">Rule-backed code review for VS Code, desktop and web</p>
            <h1 id="lp-title">
              See the problem.
              <br />
              Understand the rule.
              <br />
              <span>Apply the fix.</span>
            </h1>
            <p className="lp-lede">
              Codle checks the code you are working on. It shows each finding with a rule id and
              says what can go wrong in one sentence. A fix is applied only after the result passes
              a syntax check.
            </p>
            <div className="lp-hero-actions">
              <ShinyButton
                size="lg"
                className="lp-primary"
                onClick={() => window.location.assign("/login")}
              >
                Find issues for free
              </ShinyButton>
              <DownloadMenu />
            </div>
            <p className="lp-fine">
              Local-first · No card · AI explanations are optional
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
              <b>Real capture.</b> VS Code in the browser, running the Codle 0.1.0 extension. Six
              findings in a 19-line file, each with a rule id.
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

        <section className="lp-section" id="what" aria-labelledby="what-title">
          <div className="lp-head">
            <p className="cd-eyebrow">What it does today</p>
            <h2 id="what-title">
              Four things work now.
              <span>Everything else is marked as a plan.</span>
            </h2>
            <p className="lp-head-note">
              This page describes the build in this repository. It does not describe a roadmap.
            </p>
          </div>

          <div className="lp-grid">
            {capabilities.map((item) => (
              <article className="lp-card" key={item.n}>
                <div className="lp-card-top">
                  <span className="lp-num">{item.n}</span>
                  <span className="lp-tag">{item.tag}</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="lp-finding" id="finding" aria-labelledby="finding-title">
          <div className="lp-finding-inner">
            <div className="lp-finding-head">
              <p className="cd-eyebrow">A real finding</p>
              <h2 id="finding-title">
                This is what Codle says.
                <span>No summary. The rule, the line, the consequence.</span>
              </h2>
            </div>

            <div className="lp-finding-grid">
              <CodeSample />

              <article className="lp-report">
                <div className="lp-report-top">
                  <span className="lp-sev">Critical</span>
                  <code>code(sql-injection)</code>
                  <span className="lp-loc">buggy_example.py:6</span>
                </div>
                <h3>Possible SQL injection</h3>
                <p className="lp-report-msg">String interpolation in SQL query detected.</p>

                <dl className="lp-report-fields">
                  <div>
                    <dt>Why it matters</dt>
                    <dd>Attackers can manipulate queries to read, modify, or delete database data.</dd>
                  </div>
                  <div>
                    <dt>What to do</dt>
                    <dd>Replace string interpolation with parameterized queries.</dd>
                  </div>
                </dl>

                <div className="lp-report-actions">
                  <span className="lp-accept">Apply fix</span>
                  <span className="lp-dismiss">Dismiss</span>
                  <span className="lp-report-note">A fix is checked before it is written.</span>
                </div>
              </article>
            </div>

            <div className="lp-more">
              <p>
                <b>The same file, five more findings:</b> hardcoded credential · blocking I/O in an
                async function · unresolved TODO · nested loop · console statement in Python.
              </p>
            </div>
          </div>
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
                <span className="lp-limit-flag">Not built</span>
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
              <span>Pro is not for sale.</span>
            </h2>
          </div>

          <div className="lp-plans">
            <article className="lp-plan">
              <div className="lp-plan-top">
                <span className="lp-tag">Free</span>
                <h3>$0</h3>
                <p>For one developer, on their own machine.</p>
              </div>
              <ul>
                <li>Findings on the open file, in VS Code</li>
                <li>Workspace scan with a set file limit</li>
                <li>Fixes with syntax check and rollback</li>
                <li>Desktop app and hosted dashboard</li>
              </ul>
              <a className="cd-btn cd-btn--ink" href="/login">
                Find issues for free
              </a>
            </article>

            <article className="lp-plan lp-plan--next">
              <div className="lp-plan-top">
                <span className="lp-tag">Pro · planned</span>
                <h3>Not for sale</h3>
                <p>For teams that share one review standard.</p>
              </div>
              <ul>
                <li>Shared rules and team review history</li>
                <li>Hosted scans for private repositories</li>
                <li>Priority support</li>
                <li>Billing is not connected; nothing is charged</li>
              </ul>
              <a className="cd-btn cd-btn--ghost" href="mailto:onsundevelopers@gmail.com">
                Ask about it
              </a>
            </article>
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
              <ShinyButton
                size="lg"
                className="lp-primary"
                onClick={() => window.location.assign("/login")}
              >
                Find issues for free
              </ShinyButton>
              <a className="cd-btn cd-btn--onDark" href="mailto:onsundevelopers@gmail.com">
                Email the founder
              </a>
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
            <p>Rule-backed code review and safe repair, in development.</p>
          </div>
          <div className="lp-footer-cols">
            <div>
              <h4>Product</h4>
              <a href="#what">What it does</a>
              <a href="#finding">A real finding</a>
              <a href="#how">How it works</a>
              <a href="#plans">Plans</a>
            </div>
            <div>
              <h4>Status</h4>
              <a href="#limits">What is not built</a>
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
