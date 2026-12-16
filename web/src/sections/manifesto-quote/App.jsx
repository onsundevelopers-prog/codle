import { CodleMark } from "@/codle/CodleMark";

/** The Codle manifesto. Layout is deliberately quiet: one statement, one voice. */
export default function App() {
  return (
    <main>
      <section className="testimonial" aria-label="The Codle principle">
        <figure className="testimonial-content">
          <span className="codle-signature">
            <CodleMark size={30} />
            <b>Codle</b>
          </span>
          <blockquote>
            Most tools tell you what to type. Codle tells you <b>what your code is doing</b> — and
            why the next change should be different.
          </blockquote>
          <figcaption>
            <span className="author">
              <b>The Codle team</b>
              <span>Product principle</span>
            </span>
          </figcaption>
        </figure>
      </section>
    </main>
  );
}
