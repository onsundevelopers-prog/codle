import { useEffect, useRef, useState } from "react";
import Background from "./Background";
import { CodleMark } from "@/codle/CodleMark";
import {
  ReviewScene,
  InlineScene,
  CodebaseScene,
  ExplainScene,
  SceneIcon,
} from "./Scenes";

const products = [
  {
    name: "Review",
    icon: "review",
    anchor: "#review",
    text: "Diff-aware findings, with the evidence behind them.",
  },
  {
    name: "Inline",
    icon: "inline",
    anchor: "#review",
    text: "The fix appears where the problem is, inside the file.",
  },
  {
    name: "Codebase",
    icon: "map",
    anchor: "#codebase",
    text: "Callers, types and tests, kept in the same view.",
  },
  {
    name: "Explain",
    icon: "explain",
    anchor: "#explain",
    text: "The reason, the trade-off, and what to check next.",
  },
];

const menus = {
  Product: [
    {
      heading: "PRODUCT",
      items: [
        ["Review", "Diff-aware code review", "#review"],
        ["Inline suggestions", "The fix, in place", "#inline"],
        ["Codebase understanding", "Context across files", "#codebase"],
        ["Explanations", "The why, not just the what", "#explain"],
      ],
    },
    {
      heading: "WORKFLOW",
      items: [
        ["Review workflow", "From local change to merge", "#workflow"],
        ["Review examples", "How findings read", "#examples"],
      ],
    },
  ],
  "Use cases": [
    {
      heading: "FOR DEVELOPERS",
      items: [
        ["Reviewing a change", "Catch issues before they land", "#review"],
        ["Learning a codebase", "Understand unfamiliar code", "#codebase"],
        ["Improving an implementation", "Go beyond what works", "#examples"],
      ],
    },
    {
      heading: "FOR TEAMS",
      items: [
        ["Professional workflows", "Review with a shared standard", "#pricing"],
        ["Interview preparation", "Practise the reasoning, Pro", "#usecases"],
      ],
    },
  ],
  "Why Codle": [
    {
      heading: "THE APPROACH",
      items: [
        ["Principles", "What a review should tell you", "#principles"],
        ["How it works", "Context before suggestion", "#context"],
        ["Trust", "Your code stays yours", "#trust"],
      ],
    },
    {
      heading: "PROOF",
      items: [
        ["Codebase context", "See the graph", "#codebase"],
        ["Review examples", "Read real finding shapes", "#examples"],
      ],
    },
  ],
};

const validHref = (href) => (href.startsWith("#") || href.startsWith("/") ? href : "/");

function Header() {
  const [open, setOpen] = useState(null);
  const [mobile, setMobile] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const close = useRef(0);

  useEffect(() => {
    function key(e) {
      if (e.key === "Escape") {
        setOpen(null);
        setMobile(false);
      }
    }
    function scroll() {
      setScrolled(window.scrollY > 18);
      setOpen(null);
    }
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", scroll, { passive: true });
    scroll();
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", scroll);
    };
  }, []);

  return (
    <header
      className={"site-header " + (scrolled ? "scrolled" : "")}
      onMouseLeave={() => {
        close.current = window.setTimeout(() => setOpen(null), 160);
      }}
      onMouseEnter={() => window.clearTimeout(close.current)}
    >
      <div className="nav-inner">
        <a className="brand" href="/" aria-label="Codle home">
          <span className="logo-tile">
            <CodleMark size={22} />
          </span>
          <b>Codle</b>
        </a>

        <nav aria-label="Main">
          <div className="nav-links">
            {Object.keys(menus).map((name) => (
              <button
                key={name}
                type="button"
                onMouseEnter={() => setOpen(name)}
                onFocus={() => setOpen(name)}
                onClick={() => setOpen(open === name ? null : name)}
                aria-expanded={open === name}
              >
                {name}
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="m7 10 5 5 5-5"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            ))}
            <a href="#pricing" onMouseEnter={() => setOpen(null)}>
              Plans
            </a>
          </div>

          {open && (
            <div className={`nav-dropdown nav-${open.toLowerCase().replace(/\s+/g, "-")}`}>
              <div className="menu-cols">
                {menus[open].map((col) => (
                  <div className="menu-col" key={col.heading}>
                    <small>{col.heading}</small>
                    {col.items.map(([name, text, href]) => (
                      <a key={name} href={validHref(href)} onClick={() => setOpen(null)}>
                        <span>
                          <b>{name}</b>
                          {text ? <p>{text}</p> : null}
                        </span>
                      </a>
                    ))}
                  </div>
                ))}
                <a
                  className="menu-feature"
                  href={open === "Product" ? "#review" : "#pricing"}
                  onClick={() => setOpen(null)}
                >
                  <span className="menu-feature-mark">
                    <CodleMark size={18} />
                  </span>
                  <small>{open === "Product" ? "SEE IT IN CONTEXT" : "TWO PLANS"}</small>
                  <b>{open === "Product" ? "See a Codle review →" : "Free and Pro →"}</b>
                  <p>
                    {open === "Product"
                      ? "A finding, the evidence behind it, and the fix."
                      : "Start free. Move to Pro for professional workflows."}
                  </p>
                </a>
              </div>
            </div>
          )}
        </nav>

        <div className="nav-actions">
          <a className="login" href="/login">
            Sign in
          </a>
          <a className="black-pill" href="/login">
            Start free
          </a>
          <button
            type="button"
            className="nav-toggle"
            aria-label={mobile ? "Close menu" : "Open menu"}
            aria-expanded={mobile}
            onClick={() => {
              setMobile(!mobile);
              setOpen(null);
            }}
          >
            <span className={mobile ? "is-x" : ""} />
            <span className={mobile ? "is-x" : ""} />
          </button>
        </div>
      </div>

      {mobile && (
        <div className="mobile-menu">
          <div className="mobile-group">
            <small>PRODUCT</small>
            {menus.Product.flatMap((c) => c.items).map(([name, , href]) => (
              <a key={name} href={validHref(href)} onClick={() => setMobile(false)}>
                {name}
                <span>→</span>
              </a>
            ))}
          </div>
          <div className="mobile-group">
            <small>USE CASES</small>
            {menus["Use cases"].flatMap((c) => c.items).map(([name, , href]) => (
              <a key={name} href={validHref(href)} onClick={() => setMobile(false)}>
                {name}
                <span>→</span>
              </a>
            ))}
          </div>
          <div className="mobile-group">
            <small>WHY CODLE</small>
            {menus["Why Codle"].flatMap((c) => c.items).map(([name, , href]) => (
              <a key={name} href={validHref(href)} onClick={() => setMobile(false)}>
                {name}
                <span>→</span>
              </a>
            ))}
            <a href="#pricing" onClick={() => setMobile(false)}>
              Plans
              <span>→</span>
            </a>
          </div>
          <a className="cd-btn cd-btn--signal mobile-cta" href="/login">
            Start free
          </a>
        </div>
      )}
    </header>
  );
}

const prompts = [
  {
    q: "Why does this function fail?",
    a: "db.charges.find() returns null for an unknown id. Line 40 reads charge.status right after that, so the handler throws a TypeError before it can return a 404.",
  },
  {
    q: "Review my last change",
    a: "One correctness issue: the new guard is missing. The other two files are consistent with the callers. No new type errors.",
  },
  {
    q: "Explain this module",
    a: "retry.ts owns three things: the retry call, the stored status, and the error path. Three callers pass user input into it, which is why the null case matters.",
  },
];

function Assistant() {
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState(null);

  return (
    <>
      <button
        type="button"
        className="messenger-launch"
        aria-label={open ? "Close the Codle demo" : "Open the Codle demo"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? (
          <span className="close-x" aria-hidden="true">
            ×
          </span>
        ) : (
          <CodleMark size={26} />
        )}
      </button>
      {open && (
        <div className="messenger codle-assistant" role="dialog" aria-label="Codle demo assistant">
          <div className="messenger-body">
            <div className="cd-assistant-head">
              <CodleMark size={20} />
              <div>
                <b>Ask Codle</b>
                <span>Local demo · nothing leaves this page</span>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close">
                ×
              </button>
            </div>
            {answer ? (
              <div className="cd-assistant-answer">
                <p className="cd-kicker">EXAMPLE ANSWER</p>
                <p>{answer}</p>
                <button type="button" className="cd-soft" onClick={() => setAnswer(null)}>
                  Ask another
                </button>
                <span className="cd-assistant-note">
                  Demo preview. Answers are illustrative, not a live model.
                </span>
              </div>
            ) : (
              <>
                <p className="cd-assistant-intro">Ask about the example change in the preview.</p>
                {prompts.map((p) => (
                  <button
                    type="button"
                    className="cd-assistant-q"
                    key={p.q}
                    onClick={() => setAnswer(p.a)}
                  >
                    {p.q}
                    <span aria-hidden="true">→</span>
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export default function App() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const tabs = useRef([]);

  useEffect(() => {
    if (!auto) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setActive((a) => (a + 1) % products.length), 9000);
    return () => window.clearInterval(id);
  }, [auto]);

  function choose(index, focus = false) {
    setAuto(false);
    setActive(index);
    if (focus) tabs.current[index]?.focus();
  }

  function onKey(e) {
    const next =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? (active + 1) % products.length
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? (active + products.length - 1) % products.length
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? products.length - 1
              : -1;
    if (next >= 0) {
      e.preventDefault();
      choose(next, true);
    }
  }

  const p = products[active];
  const scenes = [<ReviewScene key="review" />, <InlineScene key="inline" />, <CodebaseScene key="codebase" />, <ExplainScene key="explain" />];

  return (
    <main className="codle-hero">
      <section className="hero" aria-labelledby="hero-title">
        <Background />
        <Header />
        <div className="hero-copy">
          <p className="hero-kicker">Code intelligence for developers</p>
          <h1 id="hero-title">
            Understand the code.
            <br />{" "}
            <span>Improve the change.</span>
          </h1>
          <p className="hero-sub">
            Codle reviews your work with the whole codebase in view. It finds the issue, explains the
            risk, and suggests the fix — inline, where you write.
          </p>
          <div className="hero-actions">
            <a className="pill white" href="/login">
              Start free
            </a>
            <a className="pill glass" href="#review">
              See how it works
            </a>
          </div>
          <p className="hero-fine">Free to start · Pro for professional review workflows</p>
        </div>

        <div className="product-preview">
          <div className="product-tabs" role="tablist" aria-label="Codle product views" onKeyDown={onKey}>
            {products.map((product, index) => (
              <button
                key={product.name}
                ref={(el) => {
                  tabs.current[index] = el;
                }}
                type="button"
                role="tab"
                id={`tab-${product.icon}`}
                aria-selected={active === index}
                aria-controls={`panel-${product.icon}`}
                tabIndex={active === index ? 0 : -1}
                onClick={() => choose(index)}
              >
                <SceneIcon name={product.icon} />
                {product.name}
              </button>
            ))}
          </div>
          <div
            className="preview-stage codle-stage"
            role="tabpanel"
            id={`panel-${p.icon}`}
            aria-labelledby={`tab-${p.icon}`}
          >
            {scenes[active]}
            <div className="preview-caption">
              <span className="caption-icon">
                <SceneIcon name={p.icon} size={16} />
              </span>
              <div>
                <b>{p.name}</b>
                <p>{p.text}</p>
              </div>
              <a href={p.anchor}>Explore</a>
            </div>
          </div>
        </div>
      </section>
      <Assistant />
    </main>
  );
}
