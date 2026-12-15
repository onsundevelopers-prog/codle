import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileCode2,
  FolderOpen,
  Maximize2,
  Pin,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Wand2,
  X,
} from "lucide-react";
import { ThinkingOrb, type OrbState } from "thinking-orbs";

import type {
  AppPage,
  Bootstrap,
  Diagnostic,
  ScanProgress,
} from "../../shared/types";
import {
  confidenceLabel,
  fileName,
  providerLabel,
  relativeTime,
  severityCounts,
  severityLabel,
  shorten,
  sourceLabel,
} from "../format";
import { BrandMark } from "./Shell";

type PanelMessage =
  | { role: "user"; text: string }
  | {
      role: "assistant";
      text: string;
      provider: string;
      model: string;
      hasChange: boolean;
    }
  | { role: "error"; text: string };

const ORB_COLOR = "#5be3b0";
const SEVERITY_RANK: Record<Diagnostic["severity"], number> = {
  critical: 0,
  warning: 1,
  suggestion: 2,
  info: 3,
};

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "The action failed.";
}

function PanelHeader({
  pinned,
  onPin,
  onOpenFull,
  onHide,
}: {
  pinned: boolean;
  onPin: () => void;
  onOpenFull: () => void;
  onHide: () => void;
}) {
  return (
    <header className="side-head">
      <div className="side-brand">
        <BrandMark small />
        <span>Codle</span>
        <span className="side-build">side panel</span>
      </div>
      <div className="side-head-actions">
        <button
          className={`side-icon ${pinned ? "is-on" : ""}`}
          onClick={onPin}
          title={pinned ? "Unpin from the top" : "Keep this panel on top"}
          aria-label={pinned ? "Unpin from the top" : "Keep this panel on top"}
          aria-pressed={pinned}
        >
          <Pin size={13} />
        </button>
        <button
          className="side-icon"
          onClick={onOpenFull}
          title="Open the full Codle window"
          aria-label="Open the full Codle window"
        >
          <Maximize2 size={13} />
        </button>
        <button
          className="side-icon"
          onClick={onHide}
          title="Hide the side panel"
          aria-label="Hide the side panel"
        >
          <X size={14} />
        </button>
      </div>
    </header>
  );
}

export function SidePanel() {
  const [bootstrap, setBootstrap] = useState<Bootstrap | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [findingIndex, setFindingIndex] = useState(0);
  const [query, setQuery] = useState("");
  const [messages, setMessages] = useState<PanelMessage[]>([]);
  const [pinned, setPinned] = useState(true);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4600);
  }, []);

  const refresh = useCallback(async () => {
    try {
      setBootstrap(await window.codle.bootstrap());
    } catch (error) {
      showToast(errorMessage(error));
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    window.codle
      .bootstrap()
      .then((state) => {
        if (active) setBootstrap(state);
      })
      .catch((error) => showToast(errorMessage(error)));

    const unsubs = [
      window.codle.onState((state) => {
        if (active) setBootstrap(state);
      }),
      window.codle.onDiagnostics((diagnostics) => {
        if (!active) return;
        setBootstrap((current) => (current ? { ...current, diagnostics } : current));
      }),
      window.codle.onChanges((changes) => {
        if (!active) return;
        setBootstrap((current) => (current ? { ...current, changes } : current));
      }),
      window.codle.onScanProgress((next) => {
        if (!active) return;
        setProgress(next);
        if (progressTimer.current) clearTimeout(progressTimer.current);
        if (next.phase === "done" || next.phase === "error") {
          progressTimer.current = setTimeout(() => setProgress(null), 1800);
        }
      }),
      window.codle.onToast((message) => {
        if (active) showToast(message);
      }),
    ];

    return () => {
      active = false;
      for (const unsubscribe of unsubs) unsubscribe();
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (progressTimer.current) clearTimeout(progressTimer.current);
    };
  }, [showToast]);

  useEffect(() => {
    setFindingIndex(0);
  }, [bootstrap?.activeProjectId, bootstrap?.diagnostics.length]);

  async function action<T>(label: string, run: () => Promise<T>): Promise<T | null> {
    setBusy(label);
    try {
      const result = await run();
      await refresh();
      return result;
    } catch (error) {
      showToast(errorMessage(error));
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function openFull(page?: AppPage) {
    try {
      await window.codle.openFullWindow(page);
    } catch (error) {
      showToast(errorMessage(error));
    }
  }

  async function hidePanel() {
    try {
      await window.codle.hideSidePanel();
    } catch (error) {
      showToast(errorMessage(error));
    }
  }

  async function togglePinned() {
    const next = !pinned;
    setPinned(next);
    try {
      await window.codle.setSidePanelPinned(next);
    } catch (error) {
      setPinned(!next);
      showToast(errorMessage(error));
    }
  }

  async function handleChooseProject() {
    const project = await action("choose", () => window.codle.chooseProject());
    if (project) showToast(`${project.name} connected. Codle is scanning it now.`);
  }

  async function handleScan() {
    const project = bootstrap?.projects.find(
      (item) => item.id === bootstrap.activeProjectId,
    );
    if (!project) return;
    setProgress({ projectId: project.id, phase: "scanning", message: "Reading project" });
    await action("scan", () => window.codle.scanProject(project.id));
  }

  async function handleSelectProject(projectId: string) {
    await action("select", () => window.codle.setActiveProject(projectId));
  }

  async function handleOpenDiagnostic(diagnostic?: Diagnostic) {
    if (!diagnostic) return;
    await action("open", () => window.codle.openDiagnostic(diagnostic.id));
  }

  async function handlePrepareFix(diagnostic: Diagnostic) {
    const change = await action(`fix:${diagnostic.id}`, () =>
      window.codle.prepareFix(diagnostic.id),
    );
    if (change) {
      showToast("Diff ready. Review it before you apply it.");
      await openFull("changes");
    }
  }

  async function handleOpenVSCode() {
    const project = bootstrap?.projects.find(
      (item) => item.id === bootstrap.activeProjectId,
    );
    if (!project) return;
    await action("vscode", () => window.codle.openProjectInVSCode(project.id));
  }

  async function handleAsk() {
    const project = bootstrap?.projects.find(
      (item) => item.id === bootstrap.activeProjectId,
    );
    if (!project || !bootstrap || !query.trim()) return;
    if (!bootstrap.ai.configured) {
      showToast(bootstrap.ai.error || "Set up an AI provider first.");
      return;
    }
    const filePath =
      findings[Math.min(findingIndex, Math.max(0, findings.length - 1))]?.file ||
      bootstrap.intelligence?.sourceFiles[0]?.path;
    if (!filePath) {
      showToast("Scan the project before asking about it.");
      return;
    }
    const prompt = query.trim();
    setMessages((current) => [...current, { role: "user", text: prompt }]);
    setQuery("");
    const answer = await action("assistant", () =>
      window.codle.askAssistant({
        projectId: project.id,
        task: "explain",
        filePath,
        instruction: prompt,
        includeDiagnostics: true,
      }),
    );
    if (answer) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          text: answer.answer,
          provider: answer.provider,
          model: answer.model,
          hasChange: Boolean(answer.change),
        },
      ]);
    } else {
      setMessages((current) => [
        ...current,
        { role: "error", text: "The assistant did not answer. Check AI settings." },
      ]);
    }
  }

  if (!bootstrap) {
    return (
      <div className="side-panel">
        <PanelHeader
          pinned={pinned}
          onPin={() => void togglePinned()}
          onOpenFull={() => void openFull()}
          onHide={() => void hidePanel()}
        />
        <div className="side-loading">
          <ThinkingOrb
            state="working"
            size={64}
            theme="dark"
            color={ORB_COLOR}
            aria-label="Starting Codle"
          />
          <strong>Starting Codle</strong>
          <p>The local core is warming up.</p>
        </div>
        {toast && <div className="side-toast">{toast}</div>}
      </div>
    );
  }

  const project = bootstrap.projects.find(
    (item) => item.id === bootstrap.activeProjectId,
  );
  const counts = severityCounts(bootstrap.diagnostics);
  const pending = bootstrap.changes.find((change) => change.status === "pending");
  const findings = [...bootstrap.diagnostics].sort(
    (left, right) => SEVERITY_RANK[left.severity] - SEVERITY_RANK[right.severity],
  );
  const selected = findings[Math.min(findingIndex, Math.max(0, findings.length - 1))];
  const activeProgress =
    progress && progress.projectId === bootstrap.activeProjectId ? progress : null;

  let orbState: OrbState = "listening";
  let statusTitle = project ? "Watching this project" : "Ready to connect";
  let statusDetail = project
    ? `Last scan ${relativeTime(project.lastScanAt)}. Codle checks changes in the background.`
    : "Connect a project folder to start.";
  let statusTone = "ok";

  if (bootstrap.core.state === "starting") {
    orbState = "working";
    statusTitle = "Starting the local core";
    statusDetail = "Scanning and checks will be ready in a moment.";
    statusTone = "warn";
  } else if (bootstrap.core.state === "failed") {
    orbState = "breathing";
    statusTitle = "The local core is offline";
    statusDetail = bootstrap.core.error || "Open the full window to read the error.";
    statusTone = "bad";
  } else if (activeProgress?.phase === "scanning") {
    orbState = "searching";
    statusTitle = "Reading the project";
    statusDetail = activeProgress.message;
    statusTone = "warn";
  } else if (activeProgress?.phase === "analyzing") {
    orbState = "solving";
    statusTitle = "Running code checks";
    statusDetail = activeProgress.message;
    statusTone = "warn";
  } else if (busy === "assistant") {
    orbState = "composing";
    statusTitle = "Thinking about the file";
    statusDetail = "Only the selected file and its diagnostics are sent.";
    statusTone = "warn";
  } else if (busy === "scan") {
    orbState = "searching";
    statusTitle = "Scanning this project";
    statusDetail = "Reading files and running the configured checks.";
    statusTone = "warn";
  } else if (counts.critical > 0) {
    orbState = "solving";
    statusTitle =
      counts.critical === 1 ? "1 error needs attention" : `${counts.critical} errors need attention`;
    statusDetail = "Review the finding below. No file changes without a diff.";
    statusTone = "bad";
  } else if (counts.warning > 0) {
    orbState = "listening";
    statusTitle = `${counts.warning} warning${counts.warning === 1 ? "" : "s"} found`;
    statusDetail = "The project is running, but these are worth a look.";
    statusTone = "warn";
  } else if (bootstrap.diagnostics.length === 0) {
    orbState = "breathing";
    statusTitle = "No problems in this scan";
    statusDetail = "Codle is watching for the next file change.";
  }

  return (
    <div className="side-panel">
      <PanelHeader
        pinned={pinned}
        onPin={() => void togglePinned()}
        onOpenFull={() => void openFull()}
        onHide={() => void hidePanel()}
      />

      {!project ? (
        <div className="side-empty">
          <div className="side-empty-orb">
            <ThinkingOrb
              state="connecting"
              size={64}
              theme="dark"
              color={ORB_COLOR}
              aria-label="Codle is ready to connect"
            />
          </div>
          <p className="eyebrow">A companion, not a dashboard</p>
          <h1>Codle sits beside your code.</h1>
          <p>
            Connect a folder. Codle reads it, finds real problems and offers a fix
            without taking over your editor.
          </p>
          <button
            className="side-primary side-primary--wide"
            onClick={() => void handleChooseProject()}
            disabled={busy !== null}
          >
            <FolderOpen size={15} />
            {busy === "choose" ? "Choosing..." : "Connect a project"}
          </button>
          <button className="side-link" onClick={() => void openFull()}>
            <Maximize2 size={13} />
            Open full setup
          </button>
          <div className="side-privacy">
            <ShieldCheck size={14} />
            <span>Files stay on this computer. Only a file you ask about is sent to AI.</span>
          </div>
        </div>
      ) : (
        <>
          <div className="side-scroll">
            <section className="side-project">
              <div className="side-project-main">
                <span className="side-project-icon">
                  <FileCode2 size={16} />
                </span>
                <div>
                  <strong>{project.name}</strong>
                  <span title={project.root}>{shorten(project.root, 42)}</span>
                </div>
              </div>
              {bootstrap.projects.length > 1 ? (
                <select
                  className="side-project-select"
                  value={bootstrap.activeProjectId ?? ""}
                  onChange={(event) => void handleSelectProject(event.target.value)}
                  aria-label="Active project"
                >
                  {bootstrap.projects.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="side-scan-time">{relativeTime(project.lastScanAt)}</span>
              )}
            </section>

            <section className={`side-status side-status--${statusTone}`}>
              <span className="side-orb">
                <ThinkingOrb
                  state={orbState}
                  size={32}
                  theme="dark"
                  color={ORB_COLOR}
                  aria-label={statusTitle}
                />
              </span>
              <div className="side-status-text">
                <p className="side-label">Codle</p>
                <strong>{statusTitle}</strong>
                <span>{statusDetail}</span>
              </div>
              {activeProgress?.phase === "scanning" || activeProgress?.phase === "analyzing" ? (
                <span className="side-pulse" aria-hidden="true" />
              ) : (
                <button
                  className="side-icon side-scan"
                  onClick={() => void handleScan()}
                  disabled={busy !== null}
                  title="Scan this project"
                  aria-label="Scan this project"
                >
                  <RefreshCw size={13} className={busy === "scan" ? "spin" : ""} />
                </button>
              )}
            </section>

            <div className="side-counts" aria-label="Current diagnostic counts">
              <div className={counts.critical > 0 ? "is-bad" : ""}>
                <strong>{counts.critical}</strong>
                <span>errors</span>
              </div>
              <div className={counts.warning > 0 ? "is-warn" : ""}>
                <strong>{counts.warning}</strong>
                <span>warnings</span>
              </div>
              <div>
                <strong>{counts.suggestion}</strong>
                <span>suggestions</span>
              </div>
            </div>

            <section className={`side-suggestion ${selected ? "has-finding" : "is-clear"}`}>
              <div className="side-suggestion-head">
                <span className="side-suggestion-label">
                  {selected ? <Sparkles size={13} /> : <CheckCircle2 size={13} />}
                  {selected ? "Codle found this" : "This scan is clear"}
                </span>
                {findings.length > 1 && (
                  <span className="side-pager">
                    <button
                      onClick={() =>
                        setFindingIndex((current) =>
                          current === 0 ? findings.length - 1 : current - 1,
                        )
                      }
                      aria-label="Previous finding"
                    >
                      <ChevronLeft size={13} />
                    </button>
                    <span>
                      {Math.min(findingIndex + 1, findings.length)}/{findings.length}
                    </span>
                    <button
                      onClick={() =>
                        setFindingIndex((current) => (current + 1) % findings.length)
                      }
                      aria-label="Next finding"
                    >
                      <ChevronRight size={13} />
                    </button>
                  </span>
                )}
              </div>

              {selected ? (
                <>
                  <div className="side-suggestion-title">
                    <span className={`badge badge--${selected.severity}`}>
                      {severityLabel(selected.severity)}
                    </span>
                    <strong>{selected.title}</strong>
                  </div>
                  <p className="side-suggestion-message">{selected.message}</p>
                  <div className="side-suggestion-file">
                    <FileCode2 size={12} />
                    <code>
                      {selected.file}:{selected.line}
                    </code>
                  </div>
                  <div className="side-suggestion-actions">
                    {selected.fixAvailable ? (
                      <button
                        className="side-primary"
                        onClick={() => void handlePrepareFix(selected)}
                        disabled={busy !== null}
                      >
                        <Wand2 size={14} />
                        {busy === `fix:${selected.id}` ? "Preparing..." : "Review fix"}
                      </button>
                    ) : (
                      <button
                        className="side-primary"
                        onClick={() => void handleOpenDiagnostic(selected)}
                        disabled={busy !== null}
                      >
                        <ExternalLink size={14} />
                        Open in VS Code
                      </button>
                    )}
                    {selected.fixAvailable && (
                      <button
                        className="side-secondary"
                        onClick={() => void handleOpenDiagnostic(selected)}
                        disabled={busy !== null}
                      >
                        <ExternalLink size={14} />
                        Open
                      </button>
                    )}
                  </div>
                  <div className="side-suggestion-meta">
                    <span>{sourceLabel(selected.source)}</span>
                    <span>{confidenceLabel(selected.confidence)}</span>
                  </div>
                </>
              ) : (
                <>
                  <p className="side-suggestion-message">
                    Codle checked TypeScript, JavaScript, Python, markup and JSON in
                    this project. Nothing needs your attention right now.
                  </p>
                  <div className="side-suggestion-actions">
                    <button
                      className="side-secondary"
                      onClick={() => void handleScan()}
                      disabled={busy !== null}
                    >
                      <RefreshCw size={13} className={busy === "scan" ? "spin" : ""} />
                      Scan again
                    </button>
                    <button
                      className="side-secondary"
                      onClick={() => void handleOpenVSCode()}
                      disabled={busy !== null}
                    >
                      <ExternalLink size={13} />
                      Open VS Code
                    </button>
                  </div>
                </>
              )}
            </section>

            {pending && (
              <button
                className="side-change"
                onClick={() => void openFull("changes")}
                title="Review this change in the full window"
              >
                <span className="side-change-icon">
                  <Wand2 size={14} />
                </span>
                <span className="side-change-text">
                  <strong>{pending.title}</strong>
                  <small>
                    {pending.files.length} file{pending.files.length === 1 ? "" : "s"}{" "}
                    ready · review the diff
                  </small>
                </span>
                <ChevronRight size={14} />
              </button>
            )}

            <section className="side-ask">
              <div className="side-ask-head">
                <span>
                  <Sparkles size={13} />
                  Ask about this file
                </span>
                <code title={selected?.file || bootstrap.intelligence?.sourceFiles[0]?.path}>
                  {fileName(selected?.file || bootstrap.intelligence?.sourceFiles[0]?.path || "") ||
                    "no file yet"}
                </code>
              </div>

              {messages.length > 0 && (
                <div className="side-messages">
                  {messages.slice(-4).map((message, index) =>
                    message.role === "user" ? (
                      <div key={index} className="side-message side-message--user">
                        <span className="side-message-mark">You</span>
                        <p>{message.text}</p>
                      </div>
                    ) : message.role === "error" ? (
                      <div key={index} className="side-message side-message--error">
                        <span className="side-message-mark">!</span>
                        <p>{message.text}</p>
                      </div>
                    ) : (
                      <div key={index} className="side-message side-message--assistant">
                        <span className="side-message-mark">
                          <Sparkles size={11} />
                        </span>
                        <div>
                          <p className="side-message-role">
                            {providerLabel(message.provider)} · {message.model}
                          </p>
                          <p className="side-message-text">{message.text}</p>
                          {message.hasChange && (
                            <button
                              className="side-link"
                              onClick={() => void openFull("changes")}
                            >
                              Review proposed change <ArrowRight size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    ),
                  )}
                </div>
              )}

              <div className="side-ask-box">
                <textarea
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void handleAsk();
                    }
                  }}
                  rows={2}
                  placeholder={
                    bootstrap.ai.configured
                      ? "Explain this finding or ask for a safer fix..."
                      : "Set up an AI provider to ask about this file"
                  }
                  disabled={!bootstrap.ai.configured || busy !== null}
                  aria-label="Ask Codle about this file"
                />
                <button
                  className="side-send"
                  onClick={() => void handleAsk()}
                  disabled={!bootstrap.ai.configured || !query.trim() || busy !== null}
                  title="Send to Codle"
                  aria-label="Send to Codle"
                >
                  <ArrowRight size={14} />
                </button>
              </div>
              <div className="side-ask-foot">
                {bootstrap.ai.configured ? (
                  <span>{providerLabel(bootstrap.ai.provider)}</span>
                ) : (
                  <button className="side-link" onClick={() => void openFull("settings")}>
                    <Settings size={11} />
                    Set up AI
                  </button>
                )}
                <span>Only the named file is sent.</span>
              </div>
            </section>

            <div className="side-secondary-actions">
              <button className="side-link" onClick={() => void handleOpenVSCode()}>
                <ExternalLink size={12} />
                Open project in VS Code
              </button>
              <button className="side-link" onClick={() => void openFull("diagnostics")}>
                <TriangleAlert size={12} />
                All diagnostics
              </button>
            </div>
          </div>

          <footer className="side-footer">
            <div className="side-connections">
              <span className={`status-dot status-dot--${bootstrap.core.state === "ready" ? "ok" : bootstrap.core.state === "failed" ? "bad" : "warn"}`} />
              Core {bootstrap.core.state}
              <span className="side-dot-sep">·</span>
              <span className={`status-dot status-dot--${bootstrap.vscode.found ? "ok" : "warn"}`} />
              VS Code {bootstrap.vscode.found ? "ready" : "missing"}
            </div>
            <button className="side-icon" onClick={() => void openFull("settings")} title="Settings" aria-label="Settings">
              <Settings size={13} />
            </button>
          </footer>
        </>
      )}

      {toast && (
        <div className="side-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
