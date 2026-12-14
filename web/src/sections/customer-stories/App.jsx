import Silk from "./Silk.jsx";

function Arrow() {
  return (
    <svg
      className="arrow"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 12H4M15 17s5-3.682 5-5-5-5-5-5" />
    </svg>
  );
}

export default function App() {
  return (
    <main>
      <section className="customer-stories" aria-labelledby="stories-title">
        <div className="wrap">
          <div className="section-head">
            <div className="head-copy">
              <p className="cd-eyebrow">Use cases</p>
              <h2 id="stories-title">
                One assistant. <span>The whole workflow.</span>
              </h2>
            </div>
            <a className="discover" href="#pricing">
              Compare Free and Pro
              <Arrow />
            </a>
          </div>

          <div className="story-grid">
            <a className="case-card case-review" href="#review">
              <span className="case-top">
                <span className="case-index">01</span>
                <span className="case-kicker">Review</span>
              </span>
              <span className="case-body">
                <span className="case-title">Review a change</span>
                <span className="case-copy">
                  Codle reads the diff against the codebase. It shows the issue, the risk, and the
                  fix at the line that needs it.
                </span>
              </span>
              <span className="case-foot">
                <span className="case-cta">See the review workspace</span>
                <span className="case-arrow">
                  <Arrow />
                </span>
              </span>
            </a>

            <a className="case-card case-small" href="#codebase">
              <span className="case-top">
                <span className="case-index">02</span>
                <span className="case-kicker">Context</span>
              </span>
              <span className="case-body">
                <span className="case-title">Learn a codebase</span>
                <span className="case-copy">
                  Follow callers, types and tests until unfamiliar code makes sense.
                </span>
              </span>
              <span className="case-foot">
                <span className="case-cta">Open the map</span>
                <span className="case-arrow">
                  <Arrow />
                </span>
              </span>
            </a>

            <a className="case-card case-small" href="#examples">
              <span className="case-top">
                <span className="case-index">03</span>
                <span className="case-kicker">Craft</span>
              </span>
              <span className="case-body">
                <span className="case-title">Improve an implementation</span>
                <span className="case-copy">
                  Go past working code. See the trade-off before you commit.
                </span>
              </span>
              <span className="case-foot">
                <span className="case-cta">See examples</span>
                <span className="case-arrow">
                  <Arrow />
                </span>
              </span>
            </a>

            <a className="case-card case-small" href="#pricing">
              <span className="case-top">
                <span className="case-index">04</span>
                <span className="case-kicker">Pro</span>
              </span>
              <span className="case-body">
                <span className="case-title">
                  Prepare for an interview <span className="pro">Pro</span>
                </span>
                <span className="case-copy">
                  Practise explaining your decisions to a review that asks why.
                </span>
              </span>
              <span className="case-foot">
                <span className="case-cta">Plans</span>
                <span className="case-arrow">
                  <Arrow />
                </span>
              </span>
            </a>

            <a className="case-card case-small case-silk" href="#pricing">
              <Silk />
              <span className="case-top">
                <span className="case-index">05</span>
                <span className="case-kicker">Team</span>
              </span>
              <span className="case-body">
                <span className="case-title">
                  Review as a team <span className="pro pro-dark">Pro</span>
                </span>
                <span className="case-copy">
                  One standard for findings, shared across the team.
                </span>
              </span>
              <span className="case-foot">
                <span className="case-cta">Plans</span>
                <span className="case-arrow">
                  <Arrow />
                </span>
              </span>
            </a>

            <a className="case-card case-explain" href="#explain">
              <span className="case-top">
                <span className="case-index">06</span>
                <span className="case-kicker">Why</span>
              </span>
              <span className="case-body">
                <span className="case-title">Explain a decision</span>
                <span className="case-copy">
                  Codle states the evidence and the trade-off. The decision stays yours.
                </span>
              </span>
              <span className="case-foot">
                <span className="case-cta">See how explanations read</span>
                <span className="case-arrow">
                  <Arrow />
                </span>
              </span>
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
