const plans = [
  {
    name: "Codle Free",
    tag: "FREE",
    price: "$0",
    cadence: "to start",
    description: "For developers who want a second read on their own changes.",
    features: [
      "Basic AI code reviews",
      "Basic inline suggestions",
      "Code understanding",
      "Developer assistance",
    ],
    cta: "Start free",
    note: "No card. Start with the basics.",
  },
  {
    name: "Codle Pro",
    tag: "PRO",
    price: "Pro",
    cadence: "access on request",
    description: "For developers and teams who review code as part of the job.",
    features: [
      "Advanced professional code review",
      "More powerful inline suggestions",
      "Advanced codebase understanding",
      "Professional developer workflows",
      "Interviewer and team capabilities",
    ],
    cta: "Start free",
    note: "Pro access is arranged with the Codle team.",
    featured: true,
  },
];

function Check() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
      <path
        d="m3 8.4 3.1 3.1L13 4.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function App() {
  return (
    <main>
      <section className="pricing" aria-labelledby="pricing-title">
        <div className="pricing-wrap">
          <div className="pricing-head">
            <div>
              <p className="cd-eyebrow">Plans</p>
              <h2 id="pricing-title">
                Two plans. One honest standard.
                <span>Start free. Move to Pro when the work asks for more.</span>
              </h2>
            </div>
            <a className="cd-link pricing-link" href="#start">
              Start here
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 12H4" />
                <path d="M15 17s5-3.682 5-5-5-5-5-5" />
              </svg>
            </a>
          </div>

          <div className="plans">
            {plans.map((plan) => (
              <article className={"plan" + (plan.featured ? " plan--pro" : "")} key={plan.name}>
                <div className="plan-top">
                  <span className="plan-tag">{plan.tag}</span>
                  <h3>{plan.name}</h3>
                  <div className="plan-price">
                    <b>{plan.price}</b>
                    <small>{plan.cadence}</small>
                  </div>
                  <p className="plan-desc">{plan.description}</p>
                </div>
                <ul className="plan-list">
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <span className="plan-check">
                        <Check />
                      </span>
                      {feature}
                    </li>
                  ))}
                </ul>
                <div className="plan-bottom">
                  <a className={"cd-btn " + (plan.featured ? "cd-btn--signal" : "cd-btn--ink")} href="/login">
                    {plan.cta}
                  </a>
                  <p className="plan-note">{plan.note}</p>
                </div>
              </article>
            ))}
          </div>

          <p className="pricing-foot">
            Both plans review code in context. Pro adds the depth and workflows that professional review
            needs.
          </p>
        </div>
      </section>
    </main>
  );
}
