import { CodleMark } from "@/codle/CodleMark";

export default function App() {
  return (
    <main>
      <section className="closing" aria-labelledby="closing-title">
        <div className="cta-card">
          <div className="cta-aurora" aria-hidden="true" />
          <div className="cta-grid" aria-hidden="true" />
          <div className="cta-copy">
            <span className="cta-mark">
              <CodleMark size={22} />
              <b>Codle</b>
            </span>
            <h2 id="closing-title">
              Ship changes you understand.
              <span>Not changes you hope will work.</span>
            </h2>
            <p>
              Start free with code reviews, inline suggestions and codebase context. Move to Pro when
              you need advanced review and professional workflows.
            </p>
            <div className="actions">
              <a className="pill primary" href="/login">
                Start free
              </a>
              <a className="pill secondary" href="#pricing">
                See the plans
              </a>
            </div>
            <p className="cta-note">Code review · Inline suggestions · Codebase understanding · Explanations</p>
          </div>
        </div>
      </section>
    </main>
  );
}
