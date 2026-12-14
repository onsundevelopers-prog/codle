const icons = {
  review: (
    <>
      <rect x="3" y="3.5" width="18" height="17" rx="3.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M7.5 9.5h6M7.5 13.5h9M7.5 17h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="m15 16.2 1.6 1.6 3-3.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  inline: (
    <>
      <path d="M4 6.5h10M4 12h6M4 17.5h9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M15.5 14.5v5.8l1.7-1.5 1.4 2.5 2.1-1.1-1.4-2.5 2.2-.4z" fill="currentColor" />
    </>
  ),
  map: (
    <>
      <circle cx="6" cy="6" r="2.4" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="18" cy="8" r="2.4" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="10.5" cy="18" r="2.4" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8.2 7c3.3.2 5.8.5 7.6 1M7.2 8.2c.4 3 1.3 5.4 2.2 7.4M16.9 10c-1.3 3.2-3.2 5.4-5.1 6.7" stroke="currentColor" strokeWidth="1.4" />
    </>
  ),
  explain: (
    <>
      <path d="M12 3.5l1.7 4.9 4.9 1.7-4.9 1.7-1.7 4.9-1.7-4.9L5.4 10l4.9-1.7z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M17.5 15.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z" fill="currentColor" />
    </>
  ),
};

export function SceneIcon({ name, size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {icons[name] ?? icons.review}
    </svg>
  );
}

function Row({
  n,
  sign,
  cls = "",
  children,
}) {
  return (
    <div className={`cd-row ${cls}`.trim()}>
      <span className="cd-ln">{n}</span>
      <span className="cd-sign">{sign ?? " "}</span>
      <span>{children}</span>
    </div>
  );
}

export function ReviewScene() {
  return (
    <div className="scene codle-scene" aria-hidden="true">
      <div className="cd-window cd-hero-window">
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
            <span className="cd-bar-tab is-on">Files 3</span>
            <span className="cd-bar-tab">Findings 2</span>
            <span className="cd-bar-tab">Checks</span>
          </span>
        </div>
        <div className="cd-body">
          <div className="cd-files">
            <div className="cd-file is-on">
              <span className="cd-dot red" />
              <span>billing/retry.ts</span>
            </div>
            <div className="cd-file">
              <span className="cd-dot amber" />
              <span>billing/dunning.ts</span>
            </div>
            <div className="cd-file">
              <span className="cd-dot mint" />
              <span>api/charges.ts</span>
            </div>
            <div className="cd-file">
              <span className="cd-dot dim" />
              <span>tests/retry.test.ts</span>
            </div>
          </div>
          <div className="cd-code">
            <Row n={38}>{`export async function `}<span className="cd-fn">retryCharge</span>{`(id: `}<span className="cd-typ">string</span>{`) {`}</Row>
            <Row n={39}>{`  const charge = await db.charges.find(id)`}</Row>
            <Row n={40} sign="+" cls="add">{`  if (!charge) throw new `}<span className="cd-fn">NotFoundError</span>{`('charge', id)`}</Row>
            <Row n={41}>{`  if (charge.status === `}<span className="cd-str">'settled'</span>{`) return charge`}</Row>
            <Row n={42}>{`  const result = await gateway.retry(charge)`}</Row>
            <Row n={43}>{`  await db.charges.update(id, { status: result.status })`}</Row>
            <Row n={44}>{`  return result`}</Row>
            <Row n={45}>{`}`}</Row>
            <div className="cd-finding">
              <div className="cd-finding-top">
                <span className="cd-sev correctness">Correctness</span>
                <span className="cd-bar-title">billing/retry.ts · 40</span>
              </div>
              <h4>charge can be null before the status check.</h4>
              <p>
                find() returns null for an unknown id. The route reads the id from the URL, so the next line
                throws a TypeError instead of a 404.
              </p>
              <div className="cd-actions">
                <span className="cd-accept">Apply fix</span>
                <span className="cd-soft">Explain</span>
                <span className="cd-kbd">⌘⏎</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function InlineScene() {
  return (
    <div className="scene codle-scene" aria-hidden="true">
      <div className="cd-window cd-hero-window">
        <div className="cd-bar">
          <span className="cd-traffic">
            <i />
            <i />
            <i />
          </span>
          <span className="cd-bar-title">
            billing/retry.ts <b>· src</b>
          </span>
          <span className="cd-bar-tabs">
            <span className="cd-bar-tab">TypeScript</span>
            <span className="cd-bar-tab is-on">Codle</span>
          </span>
        </div>
        <div className="cd-body">
          <div className="cd-files">
            <div className="cd-file is-on">
              <span className="cd-dot mint" />
              <span>retry.ts</span>
            </div>
            <div className="cd-file">
              <span className="cd-dot dim" />
              <span>charges.ts</span>
            </div>
            <div className="cd-file">
              <span className="cd-dot dim" />
              <span>errors.ts</span>
            </div>
            <div className="cd-file">
              <span className="cd-dot dim" />
              <span>retry.test.ts</span>
            </div>
          </div>
          <div className="cd-code">
            <Row n={39}>{`  const charge = await db.charges.find(id)`}</Row>
            <Row n={40} cls="sel">{`  if (charge.status === `}<span className="cd-str">'settled'</span>{`) return charge`}</Row>
            <div className="cd-ghost">
              <span className="cd-ln">+</span>
              <span className="cd-sign"> </span>
              <span>{`  if (!charge) throw new `}<span className="cd-fn">NotFoundError</span>{`('charge', id)`}<span className="cd-caret" /></span>
            </div>
            <Row n={41}>{`  const result = await gateway.retry(charge)`}</Row>
            <Row n={42}>{`  await db.charges.update(id, { status: result.status })`}</Row>
            <Row n={43}>{`  return result`}</Row>
            <div className="cd-inline-hint">
              <span className="cd-sev correctness">Correctness</span>
              This guard keeps the 404 path honest.
            </div>
            <div className="cd-inline-hint">
              <span className="cd-kbd">Tab</span> accept
              <span className="cd-kbd">Esc</span> dismiss
              <span className="cd-kbd">⌥]</span> next
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CodebaseScene() {
  return (
    <div className="scene codle-scene" aria-hidden="true">
      <div className="cd-window cd-hero-window">
        <div className="cd-bar">
          <span className="cd-traffic">
            <i />
            <i />
            <i />
          </span>
          <span className="cd-bar-title">
            codle <b>codebase</b> · billing
          </span>
          <span className="cd-bar-tabs">
            <span className="cd-bar-tab is-on">Context</span>
            <span className="cd-bar-tab">Callers 3</span>
          </span>
        </div>
        <div className="cd-body">
          <div className="cd-files">
            <div className="cd-file">
              <span className="cd-dot dim" />
              <span>api/</span>
            </div>
            <div className="cd-file">
              <span className="cd-dot dim" />
              <span>billing/</span>
            </div>
            <div className="cd-file is-on">
              <span className="cd-dot mint" />
              <span>retryCharge</span>
            </div>
            <div className="cd-file">
              <span className="cd-dot dim" />
              <span>jobs/</span>
            </div>
            <div className="cd-file">
              <span className="cd-dot dim" />
              <span>tests/</span>
            </div>
          </div>
          <div className="cd-map">
            <div className="cd-map-head">
              <span>retryCharge</span>
              <span className="cd-chip">
                <b>3</b> callers
              </span>
            </div>
            <div className="cd-map-nodes">
              <div className="cd-node is-on">
                <span className="cd-dot mint" />
                <b>api/charges.ts</b>
                <span className="cd-node-meta">POST /charges/:id/retry</span>
              </div>
              <div className="cd-node">
                <span className="cd-dot" />
                <b>jobs/dunning.ts</b>
                <span className="cd-node-meta">nightly</span>
              </div>
              <div className="cd-node">
                <span className="cd-dot" />
                <b>admin/retry.ts</b>
                <span className="cd-node-meta">internal</span>
              </div>
            </div>
            <div className="cd-chip-row" style={{ marginTop: 12 }}>
              <span className="cd-chip">
                <b>2</b> tests
              </span>
              <span className="cd-chip">
                <b>1</b> exported type
              </span>
              <span className="cd-chip">throws NotFoundError</span>
            </div>
            <div className="cd-callout">
              <b>Context found:</b> every caller passes a user-supplied id. The null case is reachable from all
              three paths.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ExplainScene() {
  return (
    <div className="scene codle-scene" aria-hidden="true">
      <div className="cd-window cd-hero-window">
        <div className="cd-bar">
          <span className="cd-traffic">
            <i />
            <i />
            <i />
          </span>
          <span className="cd-bar-title">
            codle <b>explain</b> · billing/retry.ts
          </span>
          <span className="cd-bar-tabs">
            <span className="cd-bar-tab is-on">Why</span>
            <span className="cd-bar-tab">Diff</span>
          </span>
        </div>
        <div className="cd-body is-three">
          <div className="cd-files">
            <div className="cd-file is-on">
              <span className="cd-dot red" />
              <span>line 40</span>
            </div>
            <div className="cd-file">
              <span className="cd-dot dim" />
              <span>callers</span>
            </div>
            <div className="cd-file">
              <span className="cd-dot dim" />
              <span>types</span>
            </div>
          </div>
          <div className="cd-code">
            <Row n={38}>{`export async function `}<span className="cd-fn">retryCharge</span>{`(id: `}<span className="cd-typ">string</span>{`) {`}</Row>
            <Row n={39}>{`  const charge = await db.charges.find(id)`}</Row>
            <Row n={40} cls="add" sign="+">{`  if (!charge) throw new `}<span className="cd-fn">NotFoundError</span>{`('charge', id)`}</Row>
            <Row n={41}>{`  if (charge.status === `}<span className="cd-str">'settled'</span>{`) return charge`}</Row>
            <Row n={42}>{`  const result = await gateway.retry(charge)`}</Row>
          </div>
          <div className="cd-shell-side">
            <span className="cd-side-title">Why this change</span>
            <div className="cd-reason">
              <b>Context</b>
              The id comes from the route. find() has no matching record for an unknown or deleted charge.
            </div>
            <div className="cd-reason">
              <b>Evidence</b>
              The next line reads charge.status. That read throws before the handler can return a response.
            </div>
            <div className="cd-reason">
              <b>Trade-off</b>
              A guard adds one branch. It turns a 500 into a 404 and keeps the error message specific.
            </div>
            <div className="cd-chip-row">
              <span className="cd-tag is-signal">You decide</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
