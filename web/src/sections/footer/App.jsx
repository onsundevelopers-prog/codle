import { CodleMark } from "@/codle/CodleMark";

const columns = [
  {
    title: "Product",
    links: [
      ["Review", "#review"],
      ["Inline suggestions", "#review"],
      ["Codebase understanding", "#codebase"],
      ["Explanations", "#explain"],
      ["Review workflow", "#workflow"],
    ],
  },
  {
    title: "Plans",
    links: [
      ["Codle Free", "#pricing"],
      ["Codle Pro", "#pricing"],
      ["Compare plans", "#pricing"],
    ],
  },
  {
    title: "Use cases",
    links: [
      ["Reviewing a change", "#review"],
      ["Learning a codebase", "#codebase"],
      ["Improving an implementation", "#examples"],
      ["Interview preparation", "#usecases"],
    ],
  },
  {
    title: "Why Codle",
    links: [
      ["Principles", "#principles"],
      ["Manifesto", "#manifesto"],
      ["Trust", "#trust"],
      ["Review examples", "#examples"],
    ],
  },
  {
    title: "Start",
    links: [
      ["Start free", "/login"],
      ["Sign in", "/login"],
      ["How it works", "#context"],
      ["See the plans", "#pricing"],
    ],
  },
];

export default function App() {
  return (
    <footer className="footer">
      <div className="wrap footer-main">
        <div className="footer-brand">
          <a className="brand" href="#top" aria-label="Codle home">
            <CodleMark size={24} />
            <span>Codle</span>
          </a>
          <p className="tagline">
            AI code review and inline suggestions that explain the reason behind every change.
          </p>
          <a className="footer-start" href="/login">
            Start free <span aria-hidden="true">→</span>
          </a>
        </div>

        <nav className="columns" aria-label="Footer">
          {columns.map((col) => (
            <div key={col.title}>
              <p className="column-title">{col.title}</p>
              <ul>
                {col.links.map(([text, href]) => (
                  <li key={text}>
                    <a href={href}>{text}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="wrap footer-bottom">
        <p>© 2026 Codle. Built for developers.</p>
        <div className="footer-meta">
          <span className="footer-status">
            <i aria-hidden="true" /> Code review, explained
          </span>
          <a href="#top">Back to top ↑</a>
        </div>
      </div>
    </footer>
  );
}
