import { useEffect, useRef, useState } from "react";

const steps = [
  { title: "Your change", sub: "The diff in front of you" },
  { title: "Codle review", sub: "One finding, with evidence" },
  { title: "Checks and context", sub: "Callers, types, tests" },
  { title: "You decide", sub: "Accept, revise or dismiss" },
];

const asides = [
  {
    title: "Start with the change",
    body: "Codle reads the diff in front of you, with the rest of the codebase in view. There is no hand-off and no new branch to manage.",
    items: [
      ["Local", "The working tree, read as it is."],
      ["Small", "Three added lines, one function."],
    ],
  },
  {
    title: "Read with the codebase",
    body: "The review pulls in the callers, types and tests that touch this function. The missing guard becomes visible in the diff.",
    items: [
      ["Reads", "The change, line by line."],
      ["Follows", "Three callers of retryCharge."],
      ["Checks", "The null path before the read."],
    ],
  },
  {
    title: "Show the evidence",
    body: "One finding, with the proof beside it. Each caller passes an id that can miss, and no test covers that path.",
    items: [
      ["Context", "Callers, types and tests."],
      ["Finding", "Correctness, with a reason."],
      ["Fix", "A guard that fits the handler."],
    ],
  },
  {
    title: "Leave the decision",
    body: "Codle proposes. You accept, revise or dismiss. The change is still yours, and the reason stays attached to it.",
    items: [
      ["Accepted", "One line, reviewed."],
      ["Reversible", "Undo or edit at any time."],
      ["Yours", "No silent writes."],
    ],
  },
];

function Row({ n, sign, cls = "", children }) {
  return (
    <div className={`cd-row ${cls}`.trim()}>
      <span className="cd-ln">{n}</span>
      <span className="cd-sign">{sign ?? " "}</span>
      <span>{children}</span>
    </div>
  );
}

function Bar({ title, tabs = ["Diff"], activeTab = 0 }) {
  return (
    <div className="cd-bar">
      <span className="cd-traffic">
        <i />
        <i />
        <i />
      </span>
      <span className="cd-bar-title">{title}</span>
      <span className="cd-bar-tabs">
        {tabs.map((tab, i) => (
          <span key={tab} className={"cd-bar-tab" + (i === activeTab ? " is-on" : "")}>
            {tab}
          </span>
        ))}
      </span>
    </div>
  );
}

function ChangeScene() {
  return (
    <div className="wf-scene">
      <Bar title={<>billing/retry.ts <b>· working tree</b></>} tabs={["Diff", "File"]} />
      <div className="wf-filehead">
        <span>1 file changed</span>
        <span className="wf-diffstat">
          <i>+4</i> <b>−0</b>
        </span>
      </div>
      <div className="cd-code wf-code">
        <Row n={34}>{`// Retry one charge. An unknown id must stay a 404.`}</Row>
        <Row n={35}>{`// Callers pass ids from the URL; a miss must not throw.`}</Row>
        <Row n={36}>{`//`}</Row>
        <Row n={37}>{`// The retry itself is idempotent.`}</Row>
        <Row n={38}>{`export async function `}<span className="cd-fn">retryCharge</span>{`(id: `}<span className="cd-typ">string</span>{`) {`}</Row>
        <Row n={39}>{`  const charge = await db.charges.find(id)`}</Row>
        <Row n={40} sign="+" cls="add">{`  if (charge.status === `}<span className="cd-str">'settled'</span>{`) return charge`}</Row>
        <Row n={41} sign="+" cls="add">{`  const result = await gateway.retry(charge)`}</Row>
        <Row n={42} sign="+" cls="add">{`  await db.charges.update(id, { status: result.status })`}</Row>
        <Row n={43} sign="+" cls="add">{`  return result`}</Row>
        <Row n={44}>{`}`}</Row>
        <Row n={45}> </Row>
        <Row n={46}>{`export async function `}<span className="cd-fn">refundCharge</span>{`(id: `}<span className="cd-typ">string</span>{`) {`}</Row>
        <Row n={47}>{`  const charge = await db.charges.find(id)`}</Row>
        <Row n={48}>{`  if (charge.status !== `}<span className="cd-str">'settled'</span>{`) return null`}</Row>
        <Row n={49}>{`  return gateway.refund(charge)`}</Row>
        <Row n={50}>{`}`}</Row>
      </div>
      <div className="wf-foot">
        <span className="cd-dot amber" />
        Not reviewed yet
      </div>
    </div>
  );
}

function ReviewScene() {
  return (
    <div className="wf-scene">
      <Bar title={<>codle <b>review</b> · retry.ts</>} tabs={["Findings 1", "Context"]} />
      <div className="cd-code wf-code">
        <Row n={39}>{`  const charge = await db.charges.find(id)`}</Row>
        <Row n={40} cls="sel">{`  if (charge.status === `}<span className="cd-str">'settled'</span>{`) return charge`}</Row>
        <Row n={41}>{`  const result = await gateway.retry(charge)`}</Row>
        <Row n={42}>{`  await db.charges.update(id, { status: result.status })`}</Row>
        <Row n={43}>{`  return result`}</Row>
        <div className="cd-finding">
          <div className="cd-finding-top">
            <span className="cd-sev correctness">Correctness</span>
            <span className="cd-bar-title">billing/retry.ts · 40</span>
          </div>
          <h4>charge can be null before the status check.</h4>
          <p>
            find() returns null for an unknown id. This line reads charge.status before the handler can
            return a 404.
          </p>
          <div className="cd-actions">
            <span className="cd-accept">Apply suggestion</span>
            <span className="cd-soft">Explain</span>
            <span className="cd-kbd">⌘⏎</span>
          </div>
        </div>
      </div>
      <div className="wf-foot">
        <span className="cd-dot red" />
        1 finding · 3 files of context read
      </div>
    </div>
  );
}

function ContextScene() {
  return (
    <div className="wf-scene">
      <Bar title={<>codle <b>context</b> · retryCharge</>} tabs={["Callers 3", "Checks"]} activeTab={0} />
      <div className="cd-map wf-map">
        <div className="cd-map-head">
          <span>retryCharge · id: string</span>
          <span className="cd-chip">
            <b>3</b> callers
          </span>
        </div>
        <div className="cd-map-nodes">
          <div className="cd-node is-on">
            <span className="cd-dot red" />
            <b>api/charges.ts</b>
            <span className="cd-node-meta">POST /charges/:id/retry</span>
          </div>
          <div className="cd-node">
            <span className="cd-dot amber" />
            <b>jobs/dunning.ts</b>
            <span className="cd-node-meta">stored id</span>
          </div>
          <div className="cd-node">
            <span className="cd-dot amber" />
            <b>admin/retry.ts</b>
            <span className="cd-node-meta">form input</span>
          </div>
        </div>
        <div className="wf-checks">
          <div className="wf-check">
            <span>Types</span>
            <span className="wf-ok">checked</span>
          </div>
          <div className="wf-check">
            <span>Tests for the settled path</span>
            <span className="wf-ok">2 pass</span>
          </div>
          <div className="wf-check">
            <span>Tests for an unknown id</span>
            <span className="wf-warn">not covered</span>
          </div>
        </div>
      </div>
      <div className="wf-foot">
        <span className="cd-dot amber" />
        Context kept with the finding
      </div>
    </div>
  );
}

function DecisionScene() {
  return (
    <div className="wf-scene">
      <Bar title={<>codle <b>review</b> · resolved</>} tabs={["Resolved", "History"]} />
      <div className="wf-accepted">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="m4.5 12.5 5 5L20 6.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>
          <b>Suggestion applied.</b> One line added.
        </span>
        <span className="cd-soft">Undo</span>
      </div>
      <div className="wf-filehead">
        <span>1 file changed</span>
        <span className="wf-diffstat">
          <i>+1</i> <b>−0</b>
        </span>
      </div>
      <div className="cd-code wf-code">
        <Row n={39}>{`  const charge = await db.charges.find(id)`}</Row>
        <Row n={40} sign="+" cls="add">{`  if (!charge) throw new `}<span className="cd-fn">NotFoundError</span>{`('charge', id)`}</Row>
        <Row n={41}>{`  if (charge.status === `}<span className="cd-str">'settled'</span>{`) return charge`}</Row>
        <Row n={42}>{`  const result = await gateway.retry(charge)`}</Row>
        <Row n={43}>{`  await db.charges.update(id, { status: result.status })`}</Row>
        <Row n={44}>{`  return result`}</Row>
      </div>
      <div className="wf-foot">
        <span className="cd-dot mint" />
        Decision recorded · you can still edit
      </div>
    </div>
  );
}

const scenes = [<ChangeScene key="change" />, <ReviewScene key="review" />, <ContextScene key="context" />, <DecisionScene key="decide" />];

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 12H4" />
      <path d="M15 17s5-3.682 5-5-5-5-5-5" />
    </svg>
  );
}

export default function App() {
  const [step, setStep] = useState(0);
  const reduced = useRef(
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  const [playing, setPlaying] = useState(!reduced.current);
  const [visible, setVisible] = useState(false);
  const stage = useRef(null);

  useEffect(() => {
    const el = stage.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      threshold: 0.25,
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !visible || reduced.current) return;
    const id = window.setTimeout(() => setStep((s) => (s + 1) % steps.length), 5200);
    return () => window.clearTimeout(id);
  }, [playing, visible, step]);

  const aside = asides[step];

  return (
    <main className="workflow">
      <div className="wf-head">
        <div>
          <p className="cd-eyebrow">Review workflow</p>
          <h2>
            Catch it before the pull request.
            <span>From local change to reviewed merge.</span>
          </h2>
        </div>
        <a className="cd-link" href="#review">
          See how Codle reviews <Arrow />
        </a>
      </div>

      <div className="wf-stage" ref={stage}>
        <div className="wf-rail" role="group" aria-label="Review workflow steps">
          <div className="wf-rail-head">
            <span className="wf-rail-label">Four steps</span>
            <button
              type="button"
              className="wf-play"
              aria-label={playing ? "Pause the workflow" : "Play the workflow"}
              aria-pressed={playing}
              onClick={() => setPlaying((p) => !p)}
            >
              {playing ? (
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <rect x="1" y="1" width="2.6" height="8" rx="1" fill="currentColor" />
                  <rect x="6.4" y="1" width="2.6" height="8" rx="1" fill="currentColor" />
                </svg>
              ) : (
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M2 1.2v7.6L8.6 5z" fill="currentColor" />
                </svg>
              )}
            </button>
          </div>
          {steps.map((item, i) => (
            <button
              key={item.title}
              type="button"
              className={
                "wf-step" + (i === step ? " is-on" : "") + (i < step ? " is-done" : "")
              }
              onClick={() => setStep(i)}
              aria-current={i === step ? "step" : undefined}
            >
              <span className="wf-num">0{i + 1}</span>
              <span className="wf-step-copy">
                <b>{item.title}</b>
                <small>{item.sub}</small>
              </span>
              <span className="wf-bar" aria-hidden="true">
                {i === step && (
                  <i
                    key={step}
                    style={{ animationPlayState: playing ? "running" : "paused" }}
                  />
                )}
              </span>
            </button>
          ))}
        </div>

        <div className="wf-canvas">
          <div className="wf-window-wrap">
            <div className="cd-window" role="img" aria-label={`Review workflow step ${step + 1}: ${steps[step].title}`}>
              {scenes[step]}
            </div>
          </div>
          <aside className="wf-aside" aria-live="polite">
            <p className="cd-kicker">Step 0{step + 1} / 04</p>
            <h3>{aside.title}</h3>
            <p>{aside.body}</p>
            <ul className="cd-steps">
              {aside.items.map(([title, text]) => (
                <li key={title}>
                  <b>{title}</b>
                  {text}
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>

      <div className="wf-points">
        <article className="wf-point">
          <p className="cd-kicker">01 / Before review</p>
          <h3>Before the review</h3>
          <p>
            Codle reads the diff with the callers, types and tests already in view. You see the issue
            while it is still cheap to fix.
          </p>
        </article>
        <article className="wf-point">
          <p className="cd-kicker">02 / Consistency</p>
          <h3>One standard for the team</h3>
          <p>
            Every change gets the same review, so findings stay consistent and the discussion stays on
            the code, not on who reviewed it.
          </p>
        </article>
        <article className="wf-point">
          <p className="cd-kicker">03 / Pro</p>
          <h3>
            Professional workflows <span className="cd-tag is-signal">Pro</span>
          </h3>
          <p>
            Pro adds advanced review, stronger inline suggestions and codebase understanding, plus team
            and interviewer workflows.
          </p>
        </article>
      </div>

      <div className="wf-note">
        <p>
          <b>Free</b> includes basic review, inline suggestions and code understanding. <b>Pro</b> adds
          advanced review, stronger suggestions and professional workflows.
        </p>
        <a className="cd-link" href="#pricing">
          Compare plans <Arrow />
        </a>
      </div>
    </main>
  );
}
