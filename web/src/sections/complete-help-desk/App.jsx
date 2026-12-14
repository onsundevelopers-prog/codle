import { useEffect, useState } from "react";

const files = [
  { name: "billing/retry.ts", meta: "1", tone: "red", on: true },
  { name: "billing/dunning.ts", meta: "1", tone: "amber" },
  { name: "api/charges.ts", meta: "", tone: "mint" },
  { name: "tests/retry.test.ts", meta: "", tone: "dim" },
];

const features = [
  {
    title: "Diff-aware review",
    copy: "Codle reads the change, not only the file. It knows what moved, what broke, and what the diff leaves out.",
    label: "See the workflow",
    href: "#workflow",
  },
  {
    title: "Findings with evidence",
    copy: "Every finding names the file, the line and the reason. No unexplained warnings, no guessing.",
    label: "Read examples",
    href: "#examples",
  },
  {
    title: "The fix, in place",
    copy: "One suggestion at the line that needs it. Accept it in the file, or read the trade-off first.",
    label: "Inline suggestions",
    href: "#explain",
  },
];

const IND = "  ";

function FeatureIcon({ index }) {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {index === 0 ? (
        <>
          <rect x="3.5" y="4" width="17" height="16" rx="3" stroke="currentColor" strokeWidth="1.5" />
          <path d="M7.5 9h9M7.5 13h5M7.5 17h7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path d="m14.5 15.6 1.5 1.5 2.6-2.7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : index === 1 ? (
        <>
          <circle cx="11" cy="11" r="6.3" stroke="currentColor" strokeWidth="1.5" />
          <path d="m15.7 15.7 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M8.4 11h5.2M11 8.4v5.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M4 6.5h7M4 12h5M4 17.5h7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M15.5 14v6.2l1.8-1.6 1.4 2.6 2.2-1.2-1.4-2.6 2.3-.4z" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

function Row({ n, sign, cls = "", children }) {
  return (
    <div className={`cd-row ${cls}`.trim()}>
      <span className="cd-ln">{n}</span>
      <span className="cd-sign">{sign ?? " "}</span>
      <span>{children}</span>
    </div>
  );
}

function Finding({ view }) {
  return (
    <div
      className={`cd-finding review-finding${view === 1 ? " show-evidence" : ""}`}
      key={`finding-${view}`}
    >
      <div className="cd-finding-top">
        <span className="cd-sev correctness">Correctness</span>
        <span className="review-loc">billing/retry.ts · line 40</span>
      </div>
      <h4>charge can be null before the status check.</h4>
      <p>
        find() returns null for an unknown id. The next line reads charge.status, so this route
        throws a TypeError instead of a 404.
      </p>
      <div className="review-evidence">
        <div>
          <span>01</span>
          <b>Contract</b>
          find(id) returns Charge | null
        </div>
        <div>
          <span>02</span>
          <b>Input</b>
          the id comes from the request path
        </div>
        <div>
          <span>03</span>
          <b>Impact</b>
          a 500 for 3 callers, not a 404
        </div>
      </div>
      <div className="cd-actions">
        <span className="cd-accept">Apply fix</span>
        <span className="cd-soft">Explain</span>
        <span className="cd-kbd">⌘⏎</span>
        <span className="review-decide">You decide</span>
      </div>
    </div>
  );
}

function Applied() {
  return (
    <div className="review-applied" key="applied">
      <span className="review-applied-icon" aria-hidden="true">
        ✓
      </span>
      <div>
        <b>Suggestion applied</b>
        <p>Unknown ids now return a 404. Undo is one step.</p>
      </div>
      <span className="cd-soft">Undo</span>
    </div>
  );
}

function Workspace({ view }) {
  const applied = view === 2;
  return (
    <div className="cd-window review-window" aria-hidden="true">
      <div className="cd-bar">
        <span className="cd-traffic">
          <i />
          <i />
          <i />
        </span>
        <span className="cd-bar-title">
          codle <b>review</b> · PR #184
        </span>
        <span className="cd-bar-tabs">
          <span className={`cd-bar-tab${view === 0 ? " is-on" : ""}`}>Diff</span>
          <span className={`cd-bar-tab${view === 1 ? " is-on" : ""}`}>Evidence</span>
          <span className={`cd-bar-tab${applied ? " is-on" : ""}`}>Applied</span>
        </span>
      </div>
      <div className="review-scan">
        <span />
      </div>

      <div className="review-body">
        <div className="review-files">
          <p className="cd-side-title">Changed files</p>
          {files.map((file) => (
            <div className={`cd-file${file.on ? " is-on" : ""}`} key={file.name}>
              <span className={`cd-dot ${file.tone}`} />
              <span>{file.name}</span>
              {file.meta ? <em className="review-file-count">{file.meta}</em> : null}
            </div>
          ))}
          <p className="cd-side-title review-rail-title">Symbols</p>
          <div className="review-symbols">
            <span>
              <i className="cd-dot mint" /> retryCharge
            </span>
            <span>
              <i className="cd-dot dim" /> gateway.retry
            </span>
            <span>
              <i className="cd-dot dim" /> NotFoundError
            </span>
          </div>
          <div className="review-file-foot">
            <span>3 files</span>
            <span>2 findings</span>
          </div>
        </div>

        <div className="review-main">
          <div className="review-filebar">
            <span>
              <b>billing/retry.ts</b>
              <i>modified</i>
            </span>
            <span className="review-diffstat">
              <b>+18</b>
              <em>−3</em>
            </span>
          </div>

          <div className="cd-code review-code">
            <Row n={35}>
              <span className="cd-key">type</span> <span className="cd-fn">RetryOutcome</span> ={" "}
              <span className="cd-str">'settled'</span> | <span className="cd-str">'retrying'</span>
            </Row>
            <Row n={36}> </Row>
            <Row n={37}>
              <span className="cd-com">// Retry one charge. An unknown id must stay a 404.</span>
            </Row>
            <Row n={38}>
              <span className="cd-key">export async function</span> <span className="cd-fn">retryCharge</span>
              (id: <span className="cd-typ">string</span>) {"{"}
            </Row>
            <Row n={39}>
              {IND}
              <span className="cd-key">const</span> charge = <span className="cd-key">await</span> db.charges.
              <span className="cd-fn">find</span>(id)
            </Row>
            {applied ? (
              <Row n={40} sign="+" cls="add">
                {IND}
                <span className="cd-key">if</span> (!charge) <span className="cd-key">throw new</span>{" "}
                <span className="cd-fn">NotFoundError</span>(<span className="cd-str">'charge'</span>, id)
              </Row>
            ) : (
              <div className="cd-ghost">
                <span className="cd-ln">+</span>
                <span className="cd-sign"> </span>
                <span>
                  {IND}
                  <span className="cd-key">if</span> (!charge) <span className="cd-key">throw new</span>{" "}
                  <span className="cd-fn">NotFoundError</span>(<span className="cd-str">'charge'</span>, id)
                </span>
              </div>
            )}
            <Row n={41}>
              {IND}
              <span className="cd-key">if</span> (charge.status === <span className="cd-str">'settled'</span>){" "}
              <span className="cd-key">return</span> charge
            </Row>
            <Row n={42}>
              {IND}
              <span className="cd-key">const</span> result = <span className="cd-key">await</span> gateway.
              <span className="cd-fn">retry</span>(charge)
            </Row>
            <Row n={43}>
              {IND}
              <span className="cd-key">await</span> db.charges.<span className="cd-fn">update</span>(id, {"{ "}
              status: result.status {" }"})
            </Row>
            <Row n={44}>
              {IND}
              <span className="cd-key">return</span> result
            </Row>
            <Row n={45}>{"}"}</Row>
            <div className="review-code-foot">
              <span>End of diff</span>
              <span>billing/retry.ts</span>
            </div>
          </div>

          {applied ? <Applied /> : <Finding view={view} />}
        </div>
      </div>

      <div className="review-statusbar">
        <span>
          <i className="cd-dot" /> Codle read 4 files · 12 symbols
        </span>
        <span>3 files · 2 findings · 1 suggestion</span>
        <span className="review-you">You decide</span>
      </div>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState(0);
  const [auto, setAuto] = useState(true);

  useEffect(() => {
    if (!auto) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setView((v) => (v + 1) % 3), 7600);
    return () => window.clearInterval(id);
  }, [auto]);

  function choose(index) {
    setAuto(false);
    setView(index);
  }

  return (
    <main>
      <section className="helpdesk" aria-labelledby="review-title">
        <div className="wrap">
          <div className="heading">
            <div>
              <p className="cd-eyebrow">Code review</p>
              <h2 id="review-title">
                A review that meets you at the diff.
                <span>The whole codebase in view.</span>
              </h2>
            </div>
            <a className="cd-link explore" href="#workflow">
              See the review workflow
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M20 12H4M15 17s5-3.682 5-5-5-5-5-5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </a>
          </div>

          <div className="layout">
            <div className="main-panel">
              <div className="well">
                <div className="well-art" />
                <Workspace view={view} />
              </div>

              <div className="feature-tabs" role="group" aria-label="What the review shows">
                {features.map((feature, index) => (
                  <div className={`feature${view === index ? " active" : ""}`} key={feature.title}>
                    <span className="feature-icon">
                      <FeatureIcon index={index} />
                    </span>
                    <button
                      type="button"
                      aria-pressed={view === index}
                      onClick={() => choose(index)}
                    >
                      {feature.title}
                    </button>
                    <p>{feature.copy}</p>
                    <a href={feature.href}>
                      {feature.label} <span aria-hidden="true">→</span>
                    </a>
                  </div>
                ))}
              </div>
            </div>

            <aside aria-label="Review context">
              <article className="side-card">
                <div className="side-art checks-art">
                  <div className="check-head">
                    <span className="cd-kicker">Review checks</span>
                    <span className="cd-tag is-signal">1 needs you</span>
                  </div>
                  <div className="check-list">
                    <div className="check-row">
                      <span className="check-icon">✓</span>
                      Types
                      <b>pass</b>
                    </div>
                    <div className="check-row">
                      <span className="check-icon">✓</span>
                      Tests
                      <b>pass</b>
                    </div>
                    <div className="check-row">
                      <span className="check-icon">✓</span>
                      Lint
                      <b>pass</b>
                    </div>
                    <div className="check-row is-finding">
                      <span className="check-icon warn">!</span>
                      Review
                      <b>2 findings</b>
                    </div>
                  </div>
                  <p className="check-note">
                    Checks run on the diff. Codle reads the files around it.
                  </p>
                </div>
                <div className="card-copy">
                  <h3>Review status, in one place</h3>
                  <p>
                    Types, tests and lint stay visible. So does the one finding that needs a person.
                  </p>
                </div>
              </article>

              <article className="side-card">
                <div className="side-art context-art">
                  <span className="cd-kicker">Attached context</span>
                  <div className="context-list">
                    <div>
                      <span>Callers</span>
                      <b>3</b>
                    </div>
                    <div>
                      <span>Tests on this path</span>
                      <b>2</b>
                    </div>
                    <div>
                      <span>Return contract</span>
                      <b>Charge | null</b>
                    </div>
                    <div>
                      <span>Last change</span>
                      <b>you · 2m</b>
                    </div>
                  </div>
                  <p className="context-note">
                    <i className="cd-dot" />
                    Codle follows every caller before it writes a suggestion.
                  </p>
                </div>
                <div className="card-copy">
                  <h3>Context that stays attached</h3>
                  <p>
                    A finding without callers is a guess. Codle keeps the call graph beside the diff.
                  </p>
                </div>
              </article>
            </aside>
          </div>
        </div>
      </section>
    </main>
  );
}
