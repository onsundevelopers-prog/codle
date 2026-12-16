import { useState } from "react";

const features = [
  [
    "Callers and dependencies",
    "See every path into a function before you change its contract. Codle reads the call graph, not just the open file.",
  ],
  [
    "Types and contracts",
    "Inputs, return types and thrown errors stay visible. A change that breaks a caller shows up as a break, not a surprise.",
  ],
  [
    "Tests that touch the change",
    "Codle finds the tests that exercise the code and shows which paths they cover. A gap is stated plainly.",
  ],
];

function EyebrowIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="6" cy="6" r="2.4" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="18" cy="9" r="2.4" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="10" cy="18" r="2.4" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M8.3 7.1c2.9.3 5.1.7 7.2 1.1M7.4 8.2c.4 2.8 1.4 5.2 2.2 7.3M16.7 11c-1.2 2.9-3 5.1-5 6.4"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

function FileTree({ active }) {
  const files = [
    "api/charges.ts",
    "billing/retry.ts",
    "jobs/dunning.ts",
    "admin/retry.ts",
    "tests/retry.test.ts",
    "lib/errors.ts",
  ];
  return (
    <div className="cd-files cb-tree">
      <span className="cd-side-title">billing-service</span>
      {files.map((file) => (
        <div className={`cd-file ${active === file ? "is-on" : ""}`} key={file}>
          <span className={`cd-dot ${active === file ? "" : "dim"}`} />
          <span>{file}</span>
        </div>
      ))}
    </div>
  );
}

function WindowBar({ tab }) {
  return (
    <div className="cd-bar">
      <span className="cd-traffic">
        <i />
        <i />
        <i />
      </span>
      <span className="cd-bar-title">
        codle <b>codebase</b> · billing-service
      </span>
      <span className="cd-bar-tabs">
        {["Map", "Callers", "Tests"].map((name) => (
          <span className={`cd-bar-tab ${tab === name ? "is-on" : ""}`} key={name}>
            {name}
          </span>
        ))}
      </span>
    </div>
  );
}

function MapView() {
  return (
    <>
      <WindowBar tab="Map" />
      <div className="cd-body">
        <FileTree active="billing/retry.ts" />
        <div className="cb-map">
          <div className="cd-map-head">
            <span>retryCharge</span>
            <span className="cd-chip">
              <b>3</b> callers
            </span>
          </div>
          <div className="cb-trace">
            <div className="cb-tier">
              <span className="cb-tier-label">CALLERS</span>
              <div className="cd-node">
                <span className="cd-dot mint" />
                <b>api/charges.ts</b>
                <span className="cd-node-meta">POST /charges/:id/retry</span>
              </div>
              <div className="cd-node">
                <span className="cd-dot mint" />
                <b>jobs/dunning.ts</b>
                <span className="cd-node-meta">nightly job</span>
              </div>
              <div className="cd-node">
                <span className="cd-dot mint" />
                <b>admin/retry.ts</b>
                <span className="cd-node-meta">internal action</span>
              </div>
            </div>
            <div className="cb-tier">
              <span className="cb-tier-label">FOCUS</span>
              <div className="cd-node is-on">
                <span className="cd-dot" />
                <b>billing/retry.ts</b>
                <span className="cd-node-meta">retryCharge(id: string)</span>
              </div>
            </div>
            <div className="cb-tier">
              <span className="cb-tier-label">CALLEES</span>
              <div className="cd-node">
                <span className="cd-dot dim" />
                <b>db.charges.find</b>
                <span className="cd-node-meta">Charge | null</span>
              </div>
              <div className="cd-node">
                <span className="cd-dot dim" />
                <b>gateway.retry</b>
                <span className="cd-node-meta">RetryResult</span>
              </div>
            </div>
          </div>
          <div className="cb-map-foot">
            <span className="cb-tier-label">CONTRACT</span>
            <div className="cd-chip-row">
              <span className="cd-chip">
                id: <b>string</b>
              </span>
              <span className="cd-chip">
                → <b>Promise&lt;Charge&gt;</b>
              </span>
              <span className="cd-chip">
                throws <b>NotFoundError</b>
              </span>
            </div>
            <div className="cd-callout">
              <b>Shared context:</b> every caller passes an id from outside the service. The null case is
              reachable from all three, so the guard belongs inside retryCharge.
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function Snippet({ file, line, children }) {
  return (
    <div className="cb-snippet">
      <div className="cb-filebar">
        <b>{file}</b>
        <span>{line}</span>
      </div>
      {children}
    </div>
  );
}

function CallersView() {
  return (
    <>
      <WindowBar tab="Callers" />
      <div className="cd-body">
        <FileTree active="api/charges.ts" />
        <div className="cd-code cb-callers">
          <Snippet file="billing/retry.ts" line="38">
            <div className="cd-row">
              <span className="cd-ln">38</span>
              <span className="cd-sign"> </span>
              <span>
                async function <span className="cd-fn">retryCharge</span>(id: <span className="cd-typ">string</span>) {"{"}
              </span>
            </div>
            <div className="cd-row">
              <span className="cd-ln">39</span>
              <span className="cd-sign"> </span>
              <span>  const charge = await db.charges.find(id)</span>
            </div>
          </Snippet>
          <Snippet file="api/charges.ts" line="88">
            <div className="cd-row">
              <span className="cd-ln">88</span>
              <span className="cd-sign"> </span>
              <span>
                const charge = await <span className="cd-fn">retryCharge</span>(req.params.id)
              </span>
            </div>
            <div className="cd-row">
              <span className="cd-ln">89</span>
              <span className="cd-sign"> </span>
              <span>res.json(charge)</span>
            </div>
          </Snippet>
          <Snippet file="jobs/dunning.ts" line="41">
            <div className="cd-row">
              <span className="cd-ln">41</span>
              <span className="cd-sign"> </span>
              <span>
                for (const id of dueIds) {"{"}
              </span>
            </div>
            <div className="cd-row">
              <span className="cd-ln">42</span>
              <span className="cd-sign"> </span>
              <span>
                {"  "}await <span className="cd-fn">retryCharge</span>(id)
              </span>
            </div>
          </Snippet>
          <Snippet file="admin/retry.ts" line="17">
            <div className="cd-row">
              <span className="cd-ln">17</span>
              <span className="cd-sign"> </span>
              <span>
                await <span className="cd-fn">retryCharge</span>(form.chargeId)
              </span>
            </div>
          </Snippet>
          <div className="cb-callers-foot">
            <span className="cb-tier-label">CONTRACT CHECK</span>
            <div className="cb-check-row">
              <span className="cd-dot mint" />
              id: string
              <b>accepted</b>
            </div>
            <div className="cb-check-row">
              <span className="cd-dot mint" />
              returns Promise&lt;Charge&gt;
              <b>unchanged</b>
            </div>
            <div className="cb-check-row is-gap">
              <span className="cd-dot amber" />
              throws NotFoundError
              <b>new path</b>
            </div>
            <div className="cd-callout">
              <b>What the types miss:</b> all three sites pass a string they did not create. The type is
              satisfied; the record may not exist.
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function TestsView() {
  return (
    <>
      <WindowBar tab="Tests" />
      <div className="cd-body">
        <FileTree active="tests/retry.test.ts" />
        <div className="cd-code cb-tests">
          <div className="cb-filebar">
            <b>tests/retry.test.ts</b>
            <span>2 pass · 1 todo</span>
          </div>
          <div className="cd-row">
            <span className="cd-ln">1</span>
            <span className="cd-sign"> </span>
            <span>
              <span className="cd-key">import</span> {"{"} describe, it, expect {"}"} <span className="cd-key">from</span> <span className="cd-str">'vitest'</span>
            </span>
          </div>
          <div className="cd-row">
            <span className="cd-ln">2</span>
            <span className="cd-sign"> </span>
            <span>
              <span className="cd-key">import</span> {"{"} retryCharge {"}"} <span className="cd-key">from</span> <span className="cd-str">'./retry'</span>
            </span>
          </div>
          <div className="cd-row">
            <span className="cd-ln">3</span>
            <span className="cd-sign"> </span>
            <span> </span>
          </div>
          <div className="cd-row">
            <span className="cd-ln">4</span>
            <span className="cd-sign"> </span>
            <span>
              describe(<span className="cd-str">'retryCharge'</span>, () =&gt; {"{"}
            </span>
          </div>
          <div className="cd-row">
            <span className="cd-ln">5</span>
            <span className="cd-sign"> </span>
            <span>
              {"  "}it(<span className="cd-str">'settles a charge'</span>, async () =&gt; {"{"}
            </span>
          </div>
          <div className="cd-row">
            <span className="cd-ln">6</span>
            <span className="cd-sign"> </span>
            <span className="cd-com">{"    // covers the settled path"}</span>
          </div>
          <div className="cd-row">
            <span className="cd-ln">7</span>
            <span className="cd-sign"> </span>
            <span>{"  })"}</span>
          </div>
          <div className="cd-row">
            <span className="cd-ln">8</span>
            <span className="cd-sign"> </span>
            <span> </span>
          </div>
          <div className="cd-row">
            <span className="cd-ln">9</span>
            <span className="cd-sign"> </span>
            <span>
              {"  "}it(<span className="cd-str">'retries a charge'</span>, async () =&gt; {"{"}
            </span>
          </div>
          <div className="cd-row">
            <span className="cd-ln">10</span>
            <span className="cd-sign"> </span>
            <span className="cd-com">{"    // covers the open path"}</span>
          </div>
          <div className="cd-row">
            <span className="cd-ln">11</span>
            <span className="cd-sign"> </span>
            <span>{"  })"}</span>
          </div>
          <div className="cd-row">
            <span className="cd-ln">12</span>
            <span className="cd-sign"> </span>
            <span> </span>
          </div>
          <div className="cd-row add">
            <span className="cd-ln">13</span>
            <span className="cd-sign">+</span>
            <span>
              {"  "}it.todo(<span className="cd-str">'throws for an unknown id'</span>)
            </span>
          </div>
          <div className="cd-row">
            <span className="cd-ln">14</span>
            <span className="cd-sign"> </span>
            <span>{"})"}</span>
          </div>
          <div className="cb-tests-foot">
            <span className="cb-tier-label">PATHS THIS CHANGE TOUCHES</span>
            <div className="cb-check-row">
              <span className="cd-dot mint" />
              Settled charge
              <b>covered</b>
            </div>
            <div className="cb-check-row">
              <span className="cd-dot mint" />
              Open charge
              <b>covered</b>
            </div>
            <div className="cb-check-row is-gap">
              <span className="cd-dot amber" />
              Unknown id
              <b>not covered</b>
            </div>
            <div className="cd-callout">
              <b>Coverage gap:</b> both tests stop at the settled and open paths. The new guard has no
              test yet, and Codle says so before you merge.
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

const summaries = [
  "Codebase map: retryCharge has three callers in api/charges.ts, jobs/dunning.ts and admin/retry.ts. It calls db.charges.find and gateway.retry. Its contract takes a string id and returns a charge, or throws NotFoundError.",
  "Caller view: all three call sites pass a string id that comes from outside the service. The type is valid, but the record may not exist.",
  "Test view: the settled and open paths are covered. No test reaches an unknown id, so the new guard is untested.",
];

export default function App() {
  const [active, setActive] = useState(0);
  const views = [<MapView key="map" />, <CallersView key="callers" />, <TestsView key="tests" />];

  return (
    <main className="insights">
      <div className="wrap">
        <header className="heading">
          <div>
            <div className="eyebrow">
              <EyebrowIcon />
              Codebase
            </div>
            <h2>
              Every module, connected. <span>Context that follows the call.</span>
            </h2>
          </div>
          <a className="discover" href="#workflow">
            See the review workflow <span>→</span>
          </a>
        </header>

        <div className="feature-layout">
          <ol className="tabs" role="tablist" aria-label="Codebase understanding">
            {features.map(([title, description], index) => (
              <li key={title} role="presentation" className={active === index ? "active" : ""}>
                <button
                  type="button"
                  role="tab"
                  id={`codebase-tab-${index}`}
                  aria-selected={active === index}
                  aria-controls="codebase-panel"
                  onClick={() => setActive(index)}
                >
                  <i aria-hidden="true" />
                  {title}
                </button>
                <p>{description}</p>
              </li>
            ))}
          </ol>

          <div
            className="well"
            id="codebase-panel"
            role="tabpanel"
            aria-labelledby={`codebase-tab-${active}`}
            tabIndex={0}
          >
            <p className="cb-sr">{summaries[active]}</p>
            <span className="well-grid" aria-hidden="true" />
            <span className="well-tag" aria-hidden="true">
              CODEBASE VIEW
            </span>
            <div className="codebase-demo" key={active} aria-hidden="true">
              <div className="cd-window codebase-window">{views[active]}</div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
