import { useEffect, useState } from "react";
import {
  Check,
  CircleAlert,
  FilePlus2,
  GitPullRequestArrow,
  Play,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";

import type {
  Bootstrap,
  ChangeRecord,
  ProjectCheckResult,
} from "../../shared/types";
import {
  changeStatusLabel,
  confidenceLabel,
  diffStats,
  relativeTime,
} from "../format";
import { Button, Card, EmptyState, Notice, StatusBadge } from "../ui";
import { DiffView } from "./DiffView";
import { PageHead } from "./Shell";

export function Changes({
  bootstrap,
  busy,
  onApply,
  onReject,
  onRollback,
  onRunCheck,
}: {
  bootstrap: Bootstrap;
  busy: string | null;
  onApply: (change: ChangeRecord) => Promise<ChangeRecord | null>;
  onReject: (change: ChangeRecord) => Promise<void>;
  onRollback: (change: ChangeRecord) => Promise<void>;
  onRunCheck: (script: string) => Promise<ProjectCheckResult | null>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(
    bootstrap.changes[0]?.id ?? null,
  );
  const [script, setScript] = useState("");
  const [check, setCheck] = useState<ProjectCheckResult | null>(null);
  const project = bootstrap.projects.find((item) => item.id === bootstrap.activeProjectId);
  const intelligence = bootstrap.intelligence;
  const changes = bootstrap.changes;
  const selected = changes.find((item) => item.id === selectedId) ?? changes[0] ?? null;

  useEffect(() => {
    if (selectedId && changes.some((item) => item.id === selectedId)) return;
    setSelectedId(changes[0]?.id ?? null);
  }, [changes, selectedId]);

  useEffect(() => {
    setCheck(null);
    const first = Object.keys(intelligence?.scripts ?? {})[0];
    setScript(first || (intelligence?.languages.some((item) => item.name === "Python") ? "python-syntax" : ""));
  }, [selectedId, intelligence]);

  const scripts = [
    ...Object.keys(intelligence?.scripts ?? {}),
    ...(intelligence?.languages.some((item) => item.name === "Python")
      ? ["python-syntax"]
      : []),
  ];

  async function runCheck() {
    if (!script) return;
    const result = await onRunCheck(script);
    if (result) setCheck(result);
  }

  async function apply(change: ChangeRecord) {
    await onApply(change);
    setCheck(null);
  }

  return (
    <div className="page changes-page">
      <PageHead
        eyebrow="Diff, approval, backup, verification"
        title="Changes"
        detail="No file is written until you approve the diff. Codle keeps a backup and rolls back a failed verification."
      />

      {changes.length === 0 ? (
        <Card>
          <EmptyState
            icon={<GitPullRequestArrow size={24} />}
            title="No proposed changes"
            detail="Prepare a fix from Diagnostics, or ask the AI assistant for a change. The diff will appear here first."
          />
        </Card>
      ) : (
        <div className="changes-layout">
          <div className="change-list">
            {changes.map((change) => {
              const stats = diffStats(change.diff);
              return (
                <button
                  key={change.id}
                  className={`change-list-item ${selected?.id === change.id ? "is-active" : ""}`}
                  onClick={() => setSelectedId(change.id)}
                >
                  <span className={`change-dot change-dot--${change.status}`} />
                  <span className="change-list-main">
                    <strong>{change.title}</strong>
                    <small>
                      {change.files.length} file{change.files.length === 1 ? "" : "s"} ·{" "}
                      {relativeTime(change.createdAt)}
                    </small>
                    <small className="diff-count">
                      <span className="add">+{stats.added}</span>
                      <span className="del">-{stats.removed}</span>
                    </small>
                  </span>
                  <StatusBadge change={change} />
                </button>
              );
            })}
          </div>

          {selected && (
            <div className="change-detail">
              <Card className="change-head-card">
                <div className="change-head">
                  <div>
                    <p className="eyebrow">
                      {selected.source.replace("-", " ")} · {confidenceLabel(selected.confidence)}
                    </p>
                    <h2>{selected.title}</h2>
                    <p>{selected.summary || "No summary supplied."}</p>
                  </div>
                  <StatusBadge change={selected} />
                </div>
                <div className="change-meta">
                  <span>Created {relativeTime(selected.createdAt)}</span>
                  {selected.appliedAt && <span>Applied {relativeTime(selected.appliedAt)}</span>}
                  <span>
                    {selected.files.length} file{selected.files.length === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="file-pills">
                  {selected.files.map((file) => (
                    <span key={file.path} className="file-pill">
                      {file.created ? <FilePlus2 size={12} /> : null}
                      <code>{file.path}</code>
                      {file.created && <em>new</em>}
                    </span>
                  ))}
                </div>
              </Card>

              {selected.error && (
                <Notice tone="danger">
                  <strong>Verification failed.</strong> {selected.error}
                </Notice>
              )}

              <Card
                title="Proposed diff"
                eyebrow="Before → after"
                action={
                  <div className="diff-legend">
                    <span className="add">added</span>
                    <span className="del">removed</span>
                  </div>
                }
              >
                <DiffView diff={selected.diff} />
              </Card>

              <div className="split-grid">
                <Card title="Verification" eyebrow="Run after writing">
                  <div className="verification-row">
                    <span
                      className={`status-orb ${selected.status === "applied" ? "is-ok" : selected.status === "failed" ? "is-bad" : "is-neutral"}`}
                    >
                      {selected.status === "failed" ? (
                        <CircleAlert size={16} />
                      ) : (
                        <ShieldCheck size={16} />
                      )}
                    </span>
                    <div>
                      <strong>{changeStatusLabel(selected.status)}</strong>
                      <p>{selected.verification}</p>
                    </div>
                  </div>
                  {selected.status === "pending" && (
                    <p className="fine">
                      Codle writes a backup of every file, checks the current content has
                      not changed since the preview, writes the new content, and verifies
                      syntax and TypeScript errors. A failed check restores the backup.
                    </p>
                  )}
                  {selected.status === "applied" && (
                    <div className="check-runner">
                      <label className="field">
                        <span>Project check</span>
                        <select value={script} onChange={(event) => setScript(event.target.value)}>
                          {scripts.length === 0 && <option value="">No script found</option>}
                          {scripts.map((item) => (
                            <option key={item} value={item}>
                              {item === "python-syntax" ? "Python syntax check" : item}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Button
                        size="sm"
                        icon={<Play size={13} />}
                        onClick={() => void runCheck()}
                        loading={busy === "check"}
                        disabled={!script}
                      >
                        Run check
                      </Button>
                      {check && (
                        <div className={`check-result ${check.ok ? "is-ok" : "is-bad"}`}>
                          <div className="check-result-head">
                            <strong>
                              {check.ok ? "Check passed" : "Check failed"} · {check.durationMs}ms
                            </strong>
                            <span>{check.script}</span>
                          </div>
                          <pre>{check.output}</pre>
                        </div>
                      )}
                    </div>
                  )}
                </Card>

                <Card title="Approve or roll back" eyebrow="Your decision">
                  <div className="change-actions">
                    {selected.status === "pending" && (
                      <>
                        <Button
                          variant="primary"
                          icon={<Check size={15} />}
                          onClick={() => void apply(selected)}
                          loading={busy === "apply"}
                        >
                          Approve & apply
                        </Button>
                        <Button
                          variant="secondary"
                          icon={<X size={15} />}
                          onClick={() => void onReject(selected)}
                          loading={busy === "reject"}
                        >
                          Reject
                        </Button>
                        <p className="fine">
                          Approving writes the files shown above. It does not run generated
                          code or install packages.
                        </p>
                      </>
                    )}
                    {selected.status === "applied" && (
                      <>
                        <Button
                          variant="danger"
                          icon={<RotateCcw size={15} />}
                          onClick={() => void onRollback(selected)}
                          loading={busy === "rollback"}
                          disabled={!project}
                        >
                          Roll back this change
                        </Button>
                        <p className="fine">
                          Rollback restores the backup only if the files still match what
                          Codle wrote. It will not overwrite newer edits.
                        </p>
                      </>
                    )}
                    {selected.status === "failed" && (
                      <p className="muted">
                        This change was not kept. The backup was restored and the error is
                        shown above. Prepare a new fix if you want to try again.
                      </p>
                    )}
                    {selected.status === "rejected" && (
                      <p className="muted">
                        This diff was rejected. No files were written.
                      </p>
                    )}
                    {selected.status === "rolled-back" && (
                      <p className="muted">
                        The backup was restored. No files from this change remain.
                      </p>
                    )}
                  </div>
                </Card>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
