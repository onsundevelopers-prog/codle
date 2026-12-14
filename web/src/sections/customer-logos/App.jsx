const capabilities = [
  { name: "Diff review", detail: "The change, in context." },
  { name: "Inline fix", detail: "Edit where it happens." },
  { name: "Code context", detail: "Callers, types, tests." },
  { name: "Explanations", detail: "The reason, shown." },
  { name: "Test impact", detail: "What the change touches." },
  { name: "Team standards", detail: "One review bar.", pro: true },
  { name: "Interview prep", detail: "Reason out loud.", pro: true },
  { name: "Free plan", detail: "Start with the basics." },
  { name: "Pro plan", detail: "Advanced review." },
  { name: "Your decision", detail: "Nothing applied for you." },
];

export default function App() {
  return (
    <main>
      <section className="customer-logos" aria-labelledby="capabilities-title">
        <h2 className="sr-only" id="capabilities-title">
          What Codle does
        </h2>
        <div className="logo-container">
          <ul className="logo-grid">
            {capabilities.map((capability, index) => (
              <li className="logo-tile cap-tile" key={capability.name}>
                {capability.pro && <span className="cap-pro">Pro</span>}
                <span className="cap-index" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="cap-name">{capability.name}</span>
                <span className="cap-copy">{capability.detail}</span>
              </li>
            ))}
            <li className="logo-tile customer-link">
              <span className="cap-index" aria-hidden="true">
                11
              </span>
              <a href="#review">
                See how it works <span aria-hidden="true">→</span>
              </a>
              <span className="cap-copy">A finding, its evidence, the fix.</span>
            </li>
          </ul>
        </div>
      </section>
    </main>
  );
}
