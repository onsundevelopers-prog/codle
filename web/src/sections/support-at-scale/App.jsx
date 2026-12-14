import { useEffect, useRef, useState } from "react";

const metrics = [
  { label: "Every change", value: "Reviewed in context" },
  { label: "Every caller", value: "Kept in view" },
  { label: "Every finding", value: "Explained" },
  { label: "Every decision", value: "Yours" },
];

// A sampled power curve keeps the chart crisp and editable at every viewport size.
const curve = Array.from({ length: 73 }, (_, i) => {
  const x = (i * 1200) / 72;
  return `${i ? "L" : "M"}${x.toFixed(1)},${(534 - 414 * Math.pow(x / 1200, 2.2)).toFixed(1)}`;
}).join(" ");

export default function App() {
  const chart = useRef(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(chart.current);
    return () => observer.disconnect();
  }, []);

  return (
    <main>
      <section className="support-section" aria-labelledby="support-title">
        <div ref={chart} className={`growth-chart ${started ? "is-on" : ""}`}>
          <svg
            className="growth-curve"
            viewBox="0 0 1200 600"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="codle-context-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#0e7a5a" stopOpacity=".1" />
                <stop offset="1" stopColor="#0e7a5a" stopOpacity=".015" />
              </linearGradient>
            </defs>
            <path
              className="growth-area"
              d={`${curve} L1200,600 L0,600 Z`}
              fill="url(#codle-context-area)"
            />
            <path className="growth-line" d={curve} />
          </svg>

          <span className="chart-tag" aria-hidden="true">
            <i />
            Context retained
          </span>

          <div className="chart-copy">
            <p className="cd-eyebrow">Context at scale</p>
            <h2 id="support-title">
              Codebases grow. <span>Review has to keep up.</span>
            </h2>
            <p className="chart-lede">
              Codle reads the files around a change, not just the change. Callers, types and tests stay
              in view, so the review is about the system, not one line of it.
            </p>
          </div>

          <dl className="metrics">
            {metrics.map((metric, index) => (
              <div className="metric" key={metric.label}>
                <dt>
                  <span aria-hidden="true">{`0${index + 1}`}</span>
                  {metric.label}
                </dt>
                <dd>{metric.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </main>
  );
}
