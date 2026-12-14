import { useState } from "react";
import { CodleMark } from "@/codle/CodleMark";

// Three product principles. Each one stays in the grid so the strip height is
// stable while the cross-fade runs.
const principles = [
  {
    id: "evidence",
    statement: (
      <>
        A suggestion without a reason is just a guess. Codle shows the{" "}
        <b>evidence, the trade-off and the change.</b>
      </>
    ),
  },
  {
    id: "code",
    statement: (
      <>
        A review should show you <b>the code</b>, not only the verdict.
      </>
    ),
  },
  {
    id: "decision",
    statement: (
      <>
        The developer keeps the decision. Codle makes that decision <b>informed.</b>
      </>
    ),
  },
];

export default function App() {
  const [selected, setSelected] = useState(0);

  return (
    <main className="testimonial-section" aria-label="Codle review principles">
      <div className="qst">
        <div className="qst-strip">
          <div className="qst-qs" aria-live="polite">
            {principles.map((item, index) => (
              <p
                key={item.id}
                className={`qst-q${selected === index ? " is-on" : ""}`}
                aria-hidden={selected !== index}
              >
                {item.statement}
                <span className="qst-by">
                  <i className="qst-av" aria-hidden="true">
                    <CodleMark size={26} />
                  </i>
                  <b>Codle</b>
                  <i className="qst-sep"> · </i>
                  <i>Review principle</i>
                </span>
              </p>
            ))}
          </div>
          <div className="qst-dots" role="group" aria-label="Review principles">
            {principles.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className={`qst-d${selected === index ? " is-on" : ""}`}
                aria-label={`Principle ${index + 1}`}
                aria-pressed={selected === index}
                onClick={() => setSelected(index)}
              />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
