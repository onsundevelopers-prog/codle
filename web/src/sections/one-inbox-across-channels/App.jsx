import { useEffect, useRef, useState } from "react";

const files = [
  { token: "ts", label: "TypeScript" },
  { token: "tsx", label: "React components" },
  { token: "py", label: "Python" },
  { token: "go", label: "Go" },
  { token: "rs", label: "Rust" },
  { token: "sql", label: "SQL" },
  { token: "yml", label: "YAML" },
  { token: "js", label: "JavaScript" },
];
const labels = files.map((file) => file.label);

const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};

export default function App() {
  const section = useRef(null),
    heading = useRef(null),
    dock = useRef(null),
    centers = useRef([]),
    amount = useRef(0),
    goal = useRef(0),
    frame = useRef(0),
    virtualScroll = useRef(0);
  const [tx, setTx] = useState(0),
    [sizes, setSizes] = useState(null);

  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      amount.current = 1;
      goal.current = 1;
      setTx(1);
    }
    let previous = 0;
    const tick = (time) => {
      const dt = previous ? Math.min(0.05, (time - previous) / 1000) : 0.016;
      previous = time;
      amount.current +=
        Math.sign(goal.current - amount.current) *
        Math.min(Math.abs(goal.current - amount.current), dt / 0.7);
      setTx(smooth(amount.current));
      if (amount.current !== goal.current) frame.current = requestAnimationFrame(tick);
      else {
        frame.current = 0;
        previous = 0;
      }
    };
    const update = () => {
      const r = heading.current.getBoundingClientRect();
      const progress = clamp(
        (innerHeight * 0.8 - (r.top + r.height / 2 + 343 - virtualScroll.current)) / (innerHeight * 0.45)
      );
      if (progress >= 0.75) goal.current = 1;
      else if (progress <= 0.6) goal.current = 0;
      if (reduced) {
        amount.current = goal.current;
        setTx(goal.current);
      } else if (!frame.current) frame.current = requestAnimationFrame(tick);
    };
    const wheel = (e) => {
      virtualScroll.current = Math.max(0, Math.min(500, virtualScroll.current + e.deltaY));
      update();
    };
    const scroll = () => {
      virtualScroll.current = window.scrollY;
      update();
    };
    window.addEventListener("wheel", wheel, { passive: true });
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame.current);
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", update);
    };
  }, []);

  function enter(e) {
    if (
      tx > 0.5 ||
      e.pointerType === "touch" ||
      innerWidth < 900 ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    centers.current = [...dock.current.querySelectorAll(".tile")].map((el) => {
      const r = el.getBoundingClientRect();
      return r.left + r.width / 2;
    });
  }

  function move(e) {
    if (!centers.current.length) return;
    if (tx > 0.5) {
      leave();
      return;
    }
    const width = dock.current.querySelector(".tile").offsetWidth;
    const scales = centers.current.map(
      (c) => 1 + 0.55 * smooth(1 - Math.abs(e.clientX - c) / (width * 2.1))
    );
    const overlap = (centers.current[1] - centers.current[0]) / width;
    const growth = scales.map((s) => (s - 1) * width * Math.min(1, overlap));
    const total = growth.reduce((a, b) => a + b, 0);
    let used = 0;
    setSizes({
      pad: total / 2,
      items: scales.map((scale, i) => {
        const x = used + growth[i] / 2 - total / 2;
        used += growth[i];
        return { scale, x };
      }),
    });
  }

  function leave() {
    centers.current = [];
    setSizes(null);
  }

  return (
    <main>
      <section
        ref={section}
        className="channels"
        aria-label="Codebase context"
        style={{ "--tx": tx }}
      >
        <h2 ref={heading}>
          <span className="line first">
            Every file speaks
            <span
              ref={dock}
              className={"marks" + (sizes ? " hovering" : "")}
              role="img"
              aria-label={labels.join(", ")}
              onPointerEnter={enter}
              onPointerMove={move}
              onPointerLeave={leave}
              style={{ "--pad": `${sizes?.pad || 0}px` }}
            >
              {files.map((file, i) => (
                <span
                  className="tile"
                  key={file.token}
                  title={file.label}
                  style={{
                    zIndex: sizes ? 10 + Math.round((sizes.items[i].scale - 1) * 20) : i,
                    "--sc": sizes?.items[i].scale || 1,
                    "--dx": `${sizes?.items[i].x || 0}px`,
                  }}
                >
                  <span className="ftok" aria-hidden="true">
                    {file.token}
                  </span>
                </span>
              ))}
            </span>{" "}
            for itself.
          </span>
          <span className="line second">
            Codle reads them as
            <span className="pair">
              <span className="tile inbox">
                <span className="ftok glyph" aria-hidden="true">
                  {"{ }"}
                </span>
              </span>
            </span>{" "}
            one codebase.
          </span>
        </h2>
      </section>
    </main>
  );
}
