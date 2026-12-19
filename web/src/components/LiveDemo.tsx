import { useCallback, useEffect, useRef, useState } from "react";
import { API_URL } from "@/lib/api";
import "./LiveDemo.css";

type Severity = "critical" | "warning" | "suggestion" | "opportunity" | "vibe";
type Language = "python" | "javascript" | "typescript" | "html" | "css" | "json";

type DemoSolution = {
  title: string;
  summary: string;
  pros: string[];
  cons: string[];
  effort: string;
  recommended?: boolean;
};

type DemoIssue = {
  id: string;
  severity: Severity;
  title: string;
  message: string;
  line: number;
  impact: string;
  explanation: string;
  suggested_fix?: string | null;
  fix_code?: string | null;
  solutions?: DemoSolution[] | null;
  rule_id: string;
};

type DemoResponse = {
  issues: DemoIssue[];
  analyzed_at: string;
};

type DemoResult = {
  issues: DemoIssue[];
  file: string;
  language: Language;
  checkedContent: string;
};

type Sample = {
  id: string;
  label: string;
  file: string;
  language: Language;
  content: string;
};

const MAX_CHARS = 20_000;
const MAX_LINES = 500;
const MAX_HOURLY = 60;

const LANGUAGE_EXT: Record<Language, string> = {
  python: "py",
  javascript: "js",
  typescript: "ts",
  html: "html",
  css: "css",
  json: "json",
};

const LANGUAGES: { id: Language; label: string }[] = [
  { id: "python", label: "Python" },
  { id: "javascript", label: "JavaScript" },
  { id: "typescript", label: "TypeScript" },
  { id: "html", label: "HTML" },
  { id: "css", label: "CSS" },
  { id: "json", label: "JSON" },
];

const PYTHON_SAMPLE = [
  "# Sample file — open in VS Code with Codle extension to see issues",
  "",
  'api_key = "sk-live-abc123supersecretkey"',
  "",
  "def get_user(user_id):",
  '    query = f"SELECT * FROM users WHERE id = {user_id}"',
  "    return db.execute(query)",
  "",
  "async def fetch_data():",
  "    time.sleep(2)  # blocking in async",
  "    return data",
  "",
  "# TODO: fix this before launch",
  "",
  "for item in items:",
  "    for other in others:",
  "        print(item, other)",
  "",
  'console.log("debugging");',
].join("\n");

const TYPESCRIPT_SAMPLE = [
  'export const apiToken = "sk-live-abc123supersecretkey";',
  "",
  "export async function getUser(db: any, userId: string) {",
  "  const query = `SELECT * FROM users WHERE id = ${userId}`;",
  "  const user = await db.query(query); // TODO: validate the userId first",
  '  console.log("debug user", user);',
  "  return user;",
  "}",
  "",
  "for (let i = 0; i < rows.length; i++) {",
  "  for (let j = 0; j < cols.length; j++) {",
  "    console.log(rows[i], cols[j]);",
  "  }",
  "}",
].join("\n");

const SAMPLES: Sample[] = [
  {
    id: "python",
    label: "Python sample",
    file: "buggy_example.py",
    language: "python",
    content: PYTHON_SAMPLE,
  },
  {
    id: "typescript",
    label: "TypeScript sample",
    file: "sync_user.ts",
    language: "typescript",
    content: TYPESCRIPT_SAMPLE,
  },
];

function sampleFor(id: string): Sample {
  return SAMPLES.find((sample) => sample.id === id) ?? SAMPLES[0];
}

export function LiveDemo() {
  const [sampleId, setSampleId] = useState(SAMPLES[0].id);
  const [language, setLanguage] = useState<Language>(SAMPLES[0].language);
  const [content, setContent] = useState(SAMPLES[0].content);
  const [edited, setEdited] = useState(false);
  const [result, setResult] = useState<DemoResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const abortRef = useRef<AbortController | null>(null);

  const runCheck = useCallback(async (lang: Language, text: string, file: string) => {
    if (!text.trim()) {
      setError("Paste a code snippet first.");
      setResult(null);
      setLoading(false);
      return;
    }
    if (text.length > MAX_CHARS) {
      setError(
        `The demo accepts up to ${MAX_CHARS.toLocaleString("en-US")} characters per check.`
      );
      setResult(null);
      setLoading(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch(`${API_URL}/analyze/demo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: lang, content: text }),
        signal: controller.signal,
      });
      if (!response.ok) {
        let message = `The demo could not run the check (${response.status}).`;
        try {
          const body = (await response.json()) as { detail?: unknown };
          if (typeof body.detail === "string") message = body.detail;
        } catch {
          // Keep the status message when the body is not JSON.
        }
        throw new Error(message);
      }
      const data = (await response.json()) as DemoResponse;
      if (controller.signal.aborted) return;
      setResult({
        issues: data.issues,
        file,
        language: lang,
        checkedContent: text,
      });
    } catch (caught) {
      if (controller.signal.aborted) return;
      if (caught instanceof TypeError) {
        setError(
          "Could not reach the demo server. Check your connection, or download Codle to run checks locally."
        );
      } else if (caught instanceof Error && caught.message) {
        setError(caught.message);
      } else {
        setError("The demo is unavailable right now.");
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  }, []);

  // Run the first sample on its own, so a visitor sees real findings with no click.
  useEffect(() => {
    void runCheck(SAMPLES[0].language, SAMPLES[0].content, SAMPLES[0].file);
    return () => abortRef.current?.abort();
  }, [runCheck]);

  function fileForRun(): string {
    const sample = sampleFor(sampleId);
    if (!edited && language === sample.language) return sample.file;
    return `demo.${LANGUAGE_EXT[language]}`;
  }

  function handleRun() {
    void runCheck(language, content, fileForRun());
  }

  function loadSample(sample: Sample) {
    setSampleId(sample.id);
    setLanguage(sample.language);
    setContent(sample.content);
    setEdited(false);
    void runCheck(sample.language, sample.content, sample.file);
  }

  function onEdit(value: string) {
    setContent(value);
    setEdited(value !== sampleFor(sampleId).content || language !== sampleFor(sampleId).language);
  }

  const lines = content.split("\n").length;
  const stale =
    !loading &&
    result !== null &&
    (content !== result.checkedContent || language !== result.language);

  return (
    <section className="lp-section lp-demo" id="demo" aria-labelledby="demo-title">
      <div className="lp-head">
        <p className="cd-eyebrow">Try it now · no sign-in</p>
        <h2 id="demo-title">
          Paste code. See real findings.
          <span>Then decide if it is worth installing.</span>
        </h2>
        <p className="lp-head-note">
          This is the real Codle rule engine, not a mock-up. The sample runs on its own. Edit it,
          paste your own snippet, or switch to the TypeScript sample.
        </p>
      </div>

      <div className="lp-demo-panel">
        <div className="lp-demo-editor">
          <div className="lp-demo-tabs" role="group" aria-label="Sample snippets">
            {SAMPLES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className="lp-demo-tab"
                aria-pressed={sampleId === sample.id}
                onClick={() => loadSample(sample)}
              >
                <span className="lp-demo-tab-dot" aria-hidden="true" />
                {sample.label}
              </button>
            ))}
            <span className="lp-demo-tabs-hint">
              {edited || language !== sampleFor(sampleId).language
                ? "Edited · run the check again"
                : sampleFor(sampleId).file}
            </span>
          </div>

          <textarea
            className="lp-demo-textarea"
            aria-label="Code snippet"
            value={content}
            onChange={(event) => onEdit(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                handleRun();
              }
            }}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            wrap="off"
            placeholder="Paste a function or a file here, then run the check."
          />

          <div className="lp-demo-bar">
            <select
              className="lp-demo-select"
              aria-label="Language"
              value={language}
              onChange={(event) => {
                const next = event.target.value as Language;
                setLanguage(next);
                setEdited(true);
              }}
            >
              {LANGUAGES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <span className="lp-demo-count">
              {lines} lines · {content.length.toLocaleString("en-US")} /{" "}
              {MAX_CHARS.toLocaleString("en-US")} chars
            </span>
            <button
              type="button"
              className="cd-btn cd-btn--signal cd-btn--sm lp-demo-run"
              onClick={handleRun}
              disabled={loading}
            >
              {loading ? "Checking…" : "Check this snippet"}
            </button>
          </div>
        </div>

        <div className="lp-demo-results" role="region" aria-label="Demo results">
          {loading ? (
            <div className="lp-demo-state" role="status">
              <span className="lp-demo-spinner" aria-hidden="true" />
              <h3>Checking your snippet…</h3>
              <p>
                The rules take milliseconds. The first check after a quiet spell can take a little
                longer while the server wakes up.
              </p>
            </div>
          ) : error ? (
            <div className="lp-demo-state lp-demo-state--error" role="alert">
              <span className="lp-demo-state-tag">Demo unavailable</span>
              <h3>The check did not run.</h3>
              <p>{error}</p>
              <div className="lp-demo-state-actions">
                <button
                  type="button"
                  className="cd-btn cd-btn--ink cd-btn--sm"
                  onClick={handleRun}
                >
                  Try again
                </button>
                <a className="cd-btn cd-btn--ghost cd-btn--sm" href="#install">
                  Download Codle
                </a>
              </div>
            </div>
          ) : result ? (
            <>
              <div className="lp-demo-results-head">
                <div>
                  <span className="lp-demo-kicker">{result.file}</span>
                  <h3>
                    {result.issues.length === 0
                      ? "No findings in this snippet."
                      : `${result.issues.length} ${
                          result.issues.length === 1 ? "finding" : "findings"
                        }`}
                  </h3>
                </div>
                <span className="lp-demo-time">Rules only · no AI</span>
              </div>

              {stale && (
                <p className="lp-demo-stale">
                  The snippet changed. Run the check again for new results.
                </p>
              )}

              {result.issues.length === 0 ? (
                <p className="lp-demo-empty">
                  The rules found nothing here. Try a sample, or paste code with a secret, raw SQL,
                  a debug log, a TODO or a nested loop.
                </p>
              ) : (
                <div className="lp-demo-findings">
                  {result.issues.map((issue, index) => (
                    <article
                      key={issue.id || `${issue.rule_id}-${issue.line}-${index}`}
                      className="lp-demo-finding"
                      data-severity={issue.severity}
                    >
                      <div className="lp-demo-finding-top">
                        <span className="lp-demo-sev">{issue.severity}</span>
                        <code>{issue.rule_id}</code>
                        <span className="lp-demo-loc">
                          {result.file}:{issue.line}
                        </span>
                      </div>
                      <h4>{issue.title}</h4>
                      <p className="lp-demo-msg">{issue.message}</p>
                      <dl className="lp-demo-facts">
                        {issue.impact && (
                          <div>
                            <dt>Why it matters</dt>
                            <dd>{issue.impact}</dd>
                          </div>
                        )}
                        {issue.suggested_fix && (
                          <div>
                            <dt>What to do</dt>
                            <dd>{issue.suggested_fix}</dd>
                          </div>
                        )}
                      </dl>
                      {Array.isArray(issue.solutions) && issue.solutions.length > 0 && (
                        <details className="lp-demo-fix lp-demo-solutions">
                          <summary>
                            Compare {issue.solutions.length} ways to fix this
                          </summary>
                          <ul className="lp-demo-solution-list">
                            {issue.solutions.map((solution) => (
                              <li key={solution.title}>
                                <div className="lp-demo-solution-head">
                                  <strong>{solution.title}</strong>
                                  {solution.recommended && <span>Recommended</span>}
                                </div>
                                <p>{solution.summary}</p>
                                <p className="lp-demo-solution-trade">
                                  Pro: {solution.pros.join(" ")}
                                </p>
                                <p className="lp-demo-solution-trade">
                                  Con: {solution.cons.join(" ")}
                                </p>
                                <span className="lp-demo-solution-effort">Effort: {solution.effort}</span>
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                      {issue.fix_code && (
                        <details className="lp-demo-fix">
                          <summary>Preview suggested fix</summary>
                          <pre>
                            <code>{issue.fix_code}</code>
                          </pre>
                        </details>
                      )}
                    </article>
                  ))}
                </div>
              )}

              <div className="lp-demo-cta">
                <a className="cd-btn cd-btn--ink cd-btn--sm" href="#install">
                  Download Codle
                </a>
                <a
                  className="cd-btn cd-btn--ghost cd-btn--sm"
                  href="/downloads/codle-0.1.0.vsix"
                  download
                >
                  VS Code / Cursor extension (.vsix)
                </a>
              </div>
              <p className="lp-demo-note">
                Same rules as the app. No sign-in and no AI on this demo. For checks that never
                leave your computer, use the desktop app.
              </p>
            </>
          ) : null}
        </div>
      </div>

      <div className="lp-demo-foot">
        <p>
          <strong>What happens to pasted code:</strong> the demo sends your snippet to Codle&apos;s
          server and runs the rules there. It is not saved to a database, and it is not used for
          AI training. The desktop app runs the same rules on your computer.
        </p>
        <p>
          <strong>Limits:</strong> {MAX_LINES} lines and {MAX_CHARS.toLocaleString("en-US")}{" "}
          characters per check, {MAX_HOURLY} checks per hour. The rule engine is rules-only; AI
          explanations are optional in the desktop app.
        </p>
      </div>
    </section>
  );
}

export default LiveDemo;
