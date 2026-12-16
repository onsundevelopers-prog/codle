import { useState } from "react";

// A review is easier to judge from its notes than from a slogan. Each note
// keeps its place in the grid so the strip never changes height.
const notes = [
  {
    id: "correctness",
    tone: "correctness",
    severity: "Correctness",
    text: "This catch hides a failed write. Re-throw, or return a typed error.",
    where: "billing/retry.ts · line 40",
  },
  {
    id: "performance",
    tone: "performance",
    severity: "Performance",
    text: "This query runs inside a loop. Move it out, or batch the ids.",
    where: "api/invoices.ts · line 118",
  },
  {
    id: "clarity",
    tone: "clarity",
    severity: "Clarity",
    text: "The name says data, but the value is a parsed invoice. Name it for the reader.",
    where: "webhooks/stripe.ts · line 22",
  },
];

export default function App() {
  const [active, setActive] = useState(0);

  return (
    <main>
      <section className="testimonial" aria-labelledby="review-reads-title">
        <div className="quote-strip">
          <div className="quote-main">
            <h2 className="quote-kicker" id="review-reads-title">
              How a review reads
            </h2>
            <div className="quotes" aria-live="polite">
              {notes.map((note, index) => (
                <p
                  key={note.id}
                  className={`quote${active === index ? " is-active" : ""}`}
                  aria-hidden={active !== index}
                >
                  {note.text}
                  <span className="attribution">
                    <span className={`note-tag ${note.tone}`}>{note.severity}</span>
                    <span className="note-where">{note.where}</span>
                  </span>
                </p>
              ))}
            </div>
          </div>
          <div className="dots" role="group" aria-label="Review notes">
            {notes.map((note, index) => (
              <button
                key={note.id}
                type="button"
                className={`dot${active === index ? " is-active" : ""}`}
                aria-label={`${note.severity} note`}
                aria-pressed={active === index}
                onClick={() => setActive(index)}
              />
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
