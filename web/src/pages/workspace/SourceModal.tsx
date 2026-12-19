import { useEffect, useRef } from "react";
import { ExternalLink, FileCode2, X } from "lucide-react";
import type { SourceModalState } from "@/pages/workspace/useWorkspaceEditor";

export function SourceModal({
  state,
  onClose,
}: {
  state: SourceModalState;
  onClose: () => void;
}) {
  const targetRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!state?.data) return;
    const timer = window.setTimeout(() => {
      targetRef.current?.scrollIntoView({ block: "center" });
    }, 40);
    return () => window.clearTimeout(timer);
  }, [state?.data]);

  if (!state) return null;
  const data = state.data;
  const targetLine = state.line ?? data?.line ?? undefined;
  const lines = data ? data.content.split("\n") : [];

  return (
    <div
      className="wpc-modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="wpc-modal" role="dialog" aria-modal="true" aria-label={`Source: ${state.path}`}>
        <header className="wpc-modal-head">
          <div className="wpc-modal-title">
            <FileCode2 size={14} />
            <code title={state.path}>{state.path}</code>
            {data && (
              <span className="wpc-when">
                {data.total_lines} line{data.total_lines === 1 ? "" : "s"}
                {data.truncated ? " (first part only)" : ""}
                {" · "}
                {data.language}
              </span>
            )}
          </div>
          <div className="wpc-modal-actions">
            {data?.github_url && (
              <a className="wpc-btn wpc-btn--sm" href={data.github_url} target="_blank" rel="noreferrer">
                <ExternalLink size={12} /> Open on GitHub
              </a>
            )}
            <button type="button" className="wpc-icon-btn" onClick={onClose} aria-label="Close code viewer">
              <X size={16} />
            </button>
          </div>
        </header>
        <div className="wpc-modal-body">
          {state.loading ? (
            <p className="wpc-hint">Loading source…</p>
          ) : state.error ? (
            <div className="wpc-callout wpc-callout--error" role="alert">
              <p>{state.error}</p>
            </div>
          ) : data ? (
            <pre className="wpc-code">
              <code>
                {lines.map((line, index) => {
                  const number = index + 1;
                  const active = number === targetLine;
                  return (
                    <span
                      key={number}
                      ref={active ? targetRef : undefined}
                      className={`wpc-code-line${active ? " is-target" : ""}`}
                    >
                      <span className="wpc-ln" aria-hidden="true">
                        {number}
                      </span>
                      <span className="wpc-lc">{line || " "}</span>
                    </span>
                  );
                })}
              </code>
            </pre>
          ) : null}
        </div>
      </section>
    </div>
  );
}
