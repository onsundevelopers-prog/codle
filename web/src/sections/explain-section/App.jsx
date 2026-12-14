import { useEffect, useRef, useState } from "react";
import { CodleMark } from "@/codle/CodleMark";

function Row({ n, sign = " ", cls = "", children }) {
  return (
    <div className={`cd-row ${cls}`.trim()}>
      <span className="cd-ln">{n}</span>
      <span className="cd-sign">{sign}</span>
      <span>{children}</span>
    </div>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 12H4" />
      <path d="M15 17s5-3.682 5-5-5-5-5-5" />
    </svg>
  );
}

const reasons = [
  {
    label: "Context",
    text: "total() runs on every order page. Line 4 asks the database for one product on each pass of the loop.",
  },
  {
    label: "Evidence",
    text: "A 20-line order makes 21 queries, one after another. The response waits for all of them.",
  },
  {
    label: "Trade-off",
    text: "One IN query and a lookup map replace the loop. It holds this order's products in memory; it removes the per-line round trip.",
  },
];

const points = [
  {
    title: "Evidence, not opinion",
    text: "Every claim points to a line, a value, or a caller you can open and check.",
  },
  {
    title: "Trade-offs stated",
    text: "Codle names what the change costs, not only what it fixes.",
  },
  {
    title: "You keep the decision",
    text: "Accept, edit, or dismiss. The file changes only when you say so.",
  },
];

export default function App() {
  const section = useRef(null);
  const [armed, setArmed] = useState(false);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const el = section.current;
    if (!el) return;
    setArmed(true);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold: 0.16 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <main>
      <section
        ref={section}
        className={`explain-section${armed ? " is-armed" : ""}${seen ? " is-on" : ""}`}
        aria-labelledby="explain-title"
      >
        <div className="section-wrap">
          <header className="section-header">
            <div className="section-intro">
              <p className="cd-eyebrow">Explanations</p>
              <h2 id="explain-title">
                Every suggestion comes with a reason.
                <span>The why, next to the code.</span>
              </h2>
            </div>
            <div className="section-aside">
              <p>
                A suggestion you cannot check is a guess. Codle shows the context it read, the
                evidence it found, and what the change costs before you apply it.
              </p>
              <a className="cd-link" href="#examples">
                See a review example <Arrow />
              </a>
            </div>
          </header>

          <div className="demo">
            <figure className="explain-visual">
              <div className="cd-window explain-code">
                <div className="cd-bar">
                  <span className="cd-traffic">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="cd-bar-title">
                    src/orders/total.ts <b>· review</b>
                  </span>
                  <span className="cd-bar-tabs">
                    <span className="cd-bar-tab is-on">3 findings</span>
                    <span className="cd-bar-tab">Explain</span>
                  </span>
                </div>

                <div className="cd-code">
                  <Row n={1}>
                    <span className="cd-key">export async function</span>{" "}
                    <span className="cd-fn">total</span>(order:{" "}
                    <span className="cd-typ">Order</span>) {"{"}
                  </Row>
                  <Row n={2}>{"  let sum = 0"}</Row>
                  <Row n={3} cls="hl">
                    {"  for (const line of order.lines) {"}
                  </Row>
                  <Row n={4} cls="hl" sign="!">
                    {"    const p = await db.products.find(line.productId)"}
                  </Row>
                  <Row n={5} cls="hl">
                    {"    sum += p.price * line.qty"}
                  </Row>
                  <Row n={6} cls="hl">
                    {"  }"}
                  </Row>
                  <Row n={7}>{"  return sum"}</Row>
                  <Row n={8}>{"}"}</Row>
                </div>

                <div className="explain-suggest">
                  <div className="explain-suggest-head">
                    <span className="cd-sev performance">Performance</span>
                    <span>One query instead of one per line</span>
                  </div>
                  <code>{`const ids = order.lines.map((l) => l.productId)`}</code>
                  <code>{`const products = await db.products.findMany({ ids })`}</code>
                </div>
              </div>

              <div className="explain-why">
                <div className="explain-why-head">
                  <span className="explain-why-brand">
                    <CodleMark size={18} />
                    <b>Codle</b>
                    <span>explanation</span>
                  </span>
                  <span className="cd-tag is-signal">You decide</span>
                </div>

                <div className="explain-question">
                  <span>You</span>
                  Why this change?
                </div>

                <ol className="explain-reasons">
                  {reasons.map((reason, index) => (
                    <li className="explain-reason" key={reason.label} style={{ "--i": index }}>
                      <span className="explain-num">{String(index + 1).padStart(2, "0")}</span>
                      <div>
                        <b>{reason.label}</b>
                        <p>{reason.text}</p>
                      </div>
                    </li>
                  ))}
                </ol>

                <div className="explain-decision">
                  <span className="cd-accept">Apply suggestion</span>
                  <span className="cd-soft">Not now</span>
                  <span className="explain-decision-note">
                    <span className="cd-dot mint" /> No file changes yet
                  </span>
                </div>
              </div>

              <figcaption className="explain-caption">
                Example review · illustrative output
              </figcaption>
            </figure>

            <div className="explain-side">
              <ol className="points">
                {points.map((point, index) => (
                  <li key={point.title}>
                    <span className="points-num">{String(index + 1).padStart(2, "0")}</span>
                    <div>
                      <b>{point.title}</b>
                      <p>{point.text}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <figure className="explain-quote">
                <blockquote>
                  “A review should answer the question the developer is already asking.”
                </blockquote>
                <figcaption>
                  <CodleMark size={16} />
                  Codle · review principle
                </figcaption>
              </figure>
            </div>
          </div>

          <div className="explain-foot">
            <p>
              <b>Every Codle review includes an explanation.</b> Pro adds deeper codebase context
              to each one.
            </p>
            <a className="cd-link" href="#pricing">
              Compare plans <Arrow />
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
