const principles = [
  {
    title: "Scoped by you",
    copy: "You decide which files and context Codle reads. The review stays inside that scope.",
    icon: (
      <>
        <circle cx="12" cy="12" r="8.2" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.5" />
        <path d="M12 3.8v2.4M12 17.8v2.4M3.8 12h2.4M17.8 12h2.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </>
    ),
  },
  {
    title: "Explained, not hidden",
    copy: "Every finding shows its evidence: the line, the path and the reason behind it.",
    icon: (
      <>
        <path d="M2.8 12s3.4-6.2 9.2-6.2S21.2 12 21.2 12s-3.4 6.2-9.2 6.2S2.8 12 2.8 12Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <circle cx="12" cy="12" r="2.6" stroke="currentColor" strokeWidth="1.5" />
      </>
    ),
  },
  {
    title: "No silent edits",
    copy: "Codle proposes a change and shows the diff. Your action applies it.",
    icon: (
      <>
        <path d="M5 4.5h9l5 5V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V4.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="m9 13 2.2 2.2L15.5 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },
];

export default function App() {
  return (
    <main>
      <section className="security" aria-labelledby="security-title">
        <div className="security-band">
          <div className="security-copy">
            <p className="cd-eyebrow">Trust</p>
            <h2 id="security-title">Your code stays yours.</h2>
            <p className="security-lede">
              Codle works on the context you choose, shows its evidence, and leaves every change in
              your hands.
            </p>
            <div className="security-actions">
              <a className="cd-btn cd-btn--ink" href="#principles">
                Read the principles
              </a>
              <a className="cd-btn cd-btn--ghost" href="#pricing">
                See the plans
              </a>
            </div>
          </div>
          <ul className="principles" aria-label="Codle trust principles">
            {principles.map((p) => (
              <li className="principle" key={p.title}>
                <span className="principle-icon">
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    {p.icon}
                  </svg>
                </span>
                <h3>{p.title}</h3>
                <p>{p.copy}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
