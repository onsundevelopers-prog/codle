import { useEffect, useMemo, useState } from "react";
import type {
  AppConfig,
  ExtensionInfo,
  RepairPreview,
  ScanFinding,
  ScanProgress,
  ScanResult,
  Severity,
} from "@codle/core";
import type { AppInfo, GithubPending, GithubStatus, SecretStatus } from "./types";

type View = "scan" | "findings" | "extensions" | "settings";
type Filter = "all" | Severity;

const EMPTY_PROGRESS: ScanProgress = { scanned: 0, total: 0, file: "", findings: 0 };
const DEFAULT_SETTINGS: AppConfig = { backendUrl: "https://codle-snowy.vercel.app", xaiModel: "grok-4" };

const VIEW_TITLES: Record<View, string> = {
  scan: "Project scan",
  findings: "Findings",
  extensions: "VS Code extensions",
  settings: "Settings",
};

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function wasOnboarded(): boolean {
  try {
    return localStorage.getItem("codle.onboarded") === "1";
  } catch {
    return false;
  }
}

function markOnboarded(): void {
  try {
    localStorage.setItem("codle.onboarded", "1");
  } catch {
    // The welcome screen still works when storage is unavailable.
  }
}

function duration(result: ScanResult): string {
  const ms = new Date(result.finishedAt).getTime() - new Date(result.startedAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) {
    return "unknown";
  }
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

function shortPath(value: string, max = 48): string {
  if (value.length <= max) {
    return value;
  }
  return `...${value.slice(-(max - 3))}`;
}

function severityClass(severity: Severity): string {
  return `badge badge-${severity}`;
}

function countBySeverity(findings: ScanFinding[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const finding of findings) {
    counts[finding.severity] = (counts[finding.severity] || 0) + 1;
  }
  return counts;
}

function Onboarding({ onStart }: { onStart: () => void }) {
  return (
    <div className="welcome">
      <div className="welcome-card">
        <div className="brand large">
          <span className="mark">C</span>
          <div>
            <strong>Codle</strong>
            <div className="muted small">Desktop code intelligence</div>
          </div>
        </div>
        <h1>Hey, welcome to Codle.</h1>
        <p className="lede">
          Let&apos;s inspect your development environment and show you what we can help improve.
        </p>
        <div className="welcome-grid">
          <div>
            <h3>What Codle does</h3>
            <p>Scans your own project folders, shows evidence-backed findings and prepares precise repairs for your review.</p>
          </div>
          <div>
            <h3>What it inspects</h3>
            <p>Source files in the project you choose, plus the manifest files of VS Code extensions installed on this device.</p>
          </div>
          <div>
            <h3>Your control</h3>
            <p>Codle does not modify files without your confirmation. It does not scan folders you did not select.</p>
          </div>
          <div>
            <h3>Grok is optional</h3>
            <p>Deterministic analysis works without AI. If you add your own xAI key, it is stored with your operating system&apos;s secure storage.</p>
          </div>
        </div>
        <div className="notice">
          Sign in with GitHub from Settings to connect your account. Codle keeps the session in your operating system&apos;s secure storage and never stores a GitHub token in the app.
        </div>
        <button className="btn primary" onClick={onStart}>
          Get started
        </button>
      </div>
    </div>
  );
}

export function App() {
  const api = window.codle;
  const [onboarded, setOnboarded] = useState(wasOnboarded);
  const [view, setView] = useState<View>("scan");
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [settings, setSettings] = useState<AppConfig>(DEFAULT_SETTINGS);
  const [project, setProject] = useState<string | null>(null);
  const [projectInput, setProjectInput] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<ScanProgress>(EMPTY_PROGRESS);
  const [error, setError] = useState<string | null>(null);
  const [backendOnline, setBackendOnline] = useState(false);
  const [secretStatus, setSecretStatus] = useState<SecretStatus>({ available: false, hasKey: false });
  const [selected, setSelected] = useState<ScanFinding | null>(null);
  const [preview, setPreview] = useState<RepairPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [repairMessage, setRepairMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [extensions, setExtensions] = useState<ExtensionInfo[]>([]);
  const [extensionLoading, setExtensionLoading] = useState(false);
  const [extensionMessage, setExtensionMessage] = useState<string | null>(null);
  const [keyInput, setKeyInput] = useState("");
  const [keyMessage, setKeyMessage] = useState<string | null>(null);
  const [keyBusy, setKeyBusy] = useState(false);
  const [aiText, setAiText] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [github, setGithub] = useState<GithubStatus | null>(null);
  const [githubPending, setGithubPending] = useState<GithubPending | null>(null);
  const [githubBusy, setGithubBusy] = useState(false);
  const [githubError, setGithubError] = useState<string | null>(null);
  const [githubMessage, setGithubMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!api) {
      setError("This page must be opened inside the Codle desktop application.");
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const [appInfo, config, status, online] = await Promise.all([
          api.appInfo(),
          api.getSettings(),
          api.secretStatus(),
          api.backendHealth().catch(() => false),
        ]);
        if (!cancelled) {
          setInfo(appInfo);
          setSettings(config);
          setSecretStatus(status);
          setBackendOnline(online);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(messageOf(loadError));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api]);

  useEffect(() => {
    const unsubscribe = api?.onScanProgress((next) => setProgress(next));
    return () => unsubscribe?.();
  }, [api]);

  useEffect(() => {
    if (!api) return;
    let cancelled = false;
    void api
      .githubStatus()
      .then((status) => {
        if (!cancelled) setGithub(status);
      })
      .catch(() => undefined);
    const unsubscribe = api.onGithubPending((info) => setGithubPending(info));
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [api]);

  const counts = useMemo(() => countBySeverity(result?.findings || []), [result]);
  const visibleFindings = useMemo(() => {
    const findings = result?.findings || [];
    return filter === "all" ? findings : findings.filter((finding) => finding.severity === filter);
  }, [result, filter]);

  async function chooseProject() {
    if (!api) return;
    try {
      const root = await api.chooseProject();
      if (root) {
        setProject(root);
        setProjectInput(root);
        setResult(null);
        setSelected(null);
        setPreview(null);
        setError(null);
      }
    } catch (chooseError) {
      setError(messageOf(chooseError));
    }
  }

  function useProjectPath() {
    const value = projectInput.trim();
    if (!value) {
      setError("Enter a project folder path.");
      return;
    }
    setProject(value);
    setProjectInput(value);
    setResult(null);
    setSelected(null);
    setPreview(null);
    setRepairMessage(null);
    setError(null);
  }

  async function startScan() {
    if (!api || scanning) return;
    let root: string | null = project || projectInput.trim() || null;
    if (!root) {
      root = await api.chooseProject();
      if (!root) return;
      setProject(root);
      setProjectInput(root);
    } else if (!project) {
      setProject(root);
    }
    setScanning(true);
    setError(null);
    setRepairMessage(null);
    setAiText(null);
    setProgress(EMPTY_PROGRESS);
    try {
      const scan = await api.scan(root);
      setResult(scan);
      setSelected(scan.findings[0] || null);
      setPreview(null);
      setView("findings");
      if (scan.errors.length > 0) {
        const first = scan.errors[0];
        setError(
          `Analysis failed for ${scan.errors.length} file(s). ${first.file}: ${first.error}. Backend: ${settings.backendUrl}. Check the backend URL in Settings.`
        );
      }
    } catch (scanError) {
      setError(messageOf(scanError));
    } finally {
      setScanning(false);
    }
  }

  async function cancelScan() {
    if (!api) return;
    await api.cancelScan();
  }

  async function refreshHealth() {
    if (!api) return;
    try {
      setBackendOnline(await api.backendHealth());
    } catch {
      setBackendOnline(false);
    }
  }

  function openFinding(finding: ScanFinding) {
    setSelected(finding);
    setPreview(null);
    setRepairMessage(null);
    setAiText(null);
    setView("findings");
  }

  async function previewRepair() {
    if (!api || !project || !selected) return;
    setPreviewing(true);
    setRepairMessage(null);
    try {
      setPreview(await api.previewRepair(project, selected));
    } catch (previewError) {
      setPreview(null);
      setRepairMessage(`Could not prepare a preview: ${messageOf(previewError)}`);
    } finally {
      setPreviewing(false);
    }
  }

  async function applyRepair() {
    if (!api || !project || !selected || !preview?.verified) return;
    if (!window.confirm("Apply this patch to the file? Codle creates a backup first.")) return;
    setApplying(true);
    setRepairMessage(null);
    try {
      const applied = await api.applyRepair(project, selected, preview.originalHash);
      setRepairMessage(
        applied.ok
          ? `Applied and verified. Backup: ${applied.backup || "not reported"}. Run a new scan to confirm the finding is gone.`
          : `Not applied: ${applied.error || "the patch did not pass verification"}`
      );
    } catch (applyError) {
      setRepairMessage(`Not applied: ${messageOf(applyError)}`);
    } finally {
      setApplying(false);
    }
  }

  async function explainFinding() {
    if (!api || !selected || !secretStatus.hasKey) return;
    setAiBusy(true);
    setAiText(null);
    try {
      const explained = await api.explain(selected);
      setAiText(explained.ok ? explained.text || "No explanation returned." : `Grok error: ${explained.error || "unknown error"}`);
    } catch (explainError) {
      setAiText(`Grok error: ${messageOf(explainError)}`);
    } finally {
      setAiBusy(false);
    }
  }

  async function loadExtensions() {
    if (!api) return;
    setExtensionLoading(true);
    setExtensionMessage(null);
    try {
      const found = await api.extensions();
      setExtensions(found);
      setExtensionMessage(
        found.length === 0
          ? "No extensions were found in the standard VS Code, Insiders, Server, Cursor, Windsurf or VSCodium extension folders."
          : null
      );
    } catch (extensionError) {
      setExtensionMessage(messageOf(extensionError));
    } finally {
      setExtensionLoading(false);
    }
  }

  async function saveSettings() {
    if (!api) return;
    try {
      const saved = await api.saveSettings(settings);
      setSettings(saved);
      setKeyMessage("Settings saved.");
      await refreshHealth();
    } catch (settingsError) {
      setKeyMessage(messageOf(settingsError));
    }
  }

  async function saveKey() {
    if (!api) return;
    setKeyBusy(true);
    setKeyMessage(null);
    try {
      await api.saveKey(keyInput);
      setKeyInput("");
      setSecretStatus(await api.secretStatus());
      setKeyMessage("Key stored with OS secure storage.");
    } catch (keyError) {
      setKeyMessage(messageOf(keyError));
    } finally {
      setKeyBusy(false);
    }
  }

  async function testKey() {
    if (!api) return;
    setKeyBusy(true);
    setKeyMessage(null);
    try {
      const tested = await api.testKey();
      setKeyMessage(
        tested.ok
          ? `Grok connection works. ${tested.models?.length || 0} models reported.`
          : `Grok test failed: ${tested.error || "unknown error"}`
      );
    } catch (testError) {
      setKeyMessage(messageOf(testError));
    } finally {
      setKeyBusy(false);
    }
  }

  async function clearKey() {
    if (!api) return;
    setKeyBusy(true);
    setKeyMessage(null);
    try {
      await api.clearKey();
      setSecretStatus(await api.secretStatus());
      setKeyMessage("Key removed from this device.");
    } catch (clearError) {
      setKeyMessage(messageOf(clearError));
    } finally {
      setKeyBusy(false);
    }
  }

  async function signInWithGithub() {
    if (!api || githubBusy) return;
    setGithubBusy(true);
    setGithubError(null);
    setGithubMessage(null);
    try {
      const result = await api.githubLogin();
      if (result.signedIn) {
        setGithub({ available: true, signedIn: true, user: result.user || null });
        setGithubMessage(
          `Signed in as ${result.user?.login || result.user?.name || "your GitHub account"}.`
        );
      } else if (result.cancelled) {
        setGithubMessage("GitHub sign-in was cancelled.");
      }
    } catch (loginError) {
      setGithubError(messageOf(loginError));
    } finally {
      setGithubPending(null);
      setGithubBusy(false);
    }
  }

  async function cancelGithubSignIn() {
    if (!api) return;
    await api.githubCancel();
  }

  async function signOutGithub() {
    if (!api || githubBusy) return;
    setGithubBusy(true);
    setGithubError(null);
    setGithubMessage(null);
    try {
      await api.githubLogout();
      setGithub((current) => ({ available: current?.available ?? true, signedIn: false, user: null }));
      setGithubMessage("Signed out of GitHub.");
    } catch (logoutError) {
      setGithubError(messageOf(logoutError));
    } finally {
      setGithubBusy(false);
    }
  }

  function openExternal(url: string) {
    if (!api || !/^https:\/\//i.test(url)) return;
    void api.openExternal(url);
  }

  if (!onboarded) {
    return (
      <Onboarding
        onStart={() => {
          markOnboarded();
          setOnboarded(true);
        }}
      />
    );
  }

  if (!api) {
    return (
      <div className="standalone">
        <h1>Codle desktop</h1>
        <p>This renderer must run inside the Codle desktop application. Start it with <code>npm run dev</code>.</p>
      </div>
    );
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="mark">C</span>
          <div>
            <strong>Codle</strong>
            <div className="muted small">desktop {info ? `v${info.version}` : ""}</div>
          </div>
        </div>

        <div className="project-summary">
          <div className="eyebrow">Project</div>
          <div title={project || ""}>{project ? shortPath(project, 30) : "No folder selected"}</div>
          <button className="link" onClick={chooseProject}>
            {project ? "Change folder" : "Choose folder"}
          </button>
        </div>

        <nav>
          {(["scan", "findings", "extensions", "settings"] as View[]).map((item) => (
            <button
              key={item}
              className={view === item ? "nav active" : "nav"}
              onClick={() => setView(item)}
            >
              <span className="nav-label">{VIEW_TITLES[item]}</span>
              {item === "findings" && result ? <span className="count">{result.findings.length}</span> : null}
              {item === "extensions" && extensions.length > 0 ? <span className="count">{extensions.length}</span> : null}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="status-line">
            <span className={backendOnline ? "dot ok" : "dot bad"} />
            Backend {backendOnline ? "online" : "offline"}
          </div>
          <div className="status-line">
            <span className={secretStatus.hasKey ? "dot ok" : "dot idle"} />
            Grok {secretStatus.hasKey ? "configured" : "not configured"}
          </div>
          <div className="status-line">
            <span className={github?.signedIn ? "dot ok" : "dot idle"} />
            GitHub {github?.signedIn ? github.user?.login || "connected" : "not connected"}
          </div>
          <div className="muted small">No automatic startup. No silent file changes.</div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <div className="eyebrow">Codle</div>
            <h1>{VIEW_TITLES[view]}</h1>
          </div>
          <div className="top-actions">
            <button className="btn ghost" onClick={refreshHealth}>
              Check backend
            </button>
            <button className="btn primary" onClick={startScan} disabled={scanning}>
              {scanning ? "Scanning..." : "Scan project"}
            </button>
          </div>
        </header>

        {error ? <div className="notice error">{error}</div> : null}

        {view === "scan" ? (
          <section className="page">
            <div className="hero">
              <div>
                <div className="eyebrow">Local-first analysis</div>
                <h2>{project ? "Ready to inspect this project" : "Choose a project to inspect"}</h2>
                <p className="muted">
                  Codle reads source files from the folder you select. Deterministic rules run through your configured backend. No source code is uploaded by the desktop itself.
                </p>
              </div>
              <div className="hero-actions">
                <button className="btn" onClick={chooseProject}>
                  {project ? "Change folder" : "Choose folder"}
                </button>
                <button className="btn primary" onClick={startScan} disabled={scanning}>
                  {scanning ? "Scanning..." : "Start scan"}
                </button>
              </div>
            </div>

            <div className="card path-card">
              <label className="field">
                <span>Project path</span>
                <input
                  className="input"
                  value={projectInput}
                  onChange={(event) => setProjectInput(event.target.value)}
                  placeholder="/path/to/project"
                  spellCheck={false}
                  aria-label="Project path"
                />
              </label>
              <button className="btn" onClick={useProjectPath}>
                Use path
              </button>
            </div>

            {project ? (
              <div className="card project-card">
                <div>
                  <div className="eyebrow">Selected folder</div>
                  <div className="mono wrap">{project}</div>
                </div>
                <div className="muted small">Files: .py .js .jsx .ts .tsx .css .scss .less .html .json</div>
              </div>
            ) : null}

            {scanning ? (
              <div className="card">
                <div className="row between">
                  <strong>Scanning</strong>
                  <button className="btn ghost small" onClick={cancelScan}>
                    Cancel
                  </button>
                </div>
                <div className="progress" aria-label="Scan progress">
                  <span
                    style={{ width: progress.total ? `${Math.min(100, (progress.scanned / progress.total) * 100)}%` : "0%" }}
                  />
                </div>
                <div className="muted small">
                  {progress.scanned} / {progress.total || "?"} files · {progress.findings} findings
                  {progress.file ? ` · ${shortPath(progress.file, 60)}` : ""}
                </div>
              </div>
            ) : null}

            {result ? (
              <>
                <div className="stats">
                  <div className="stat">
                    <span className="stat-value">{result.files}</span>
                    <span className="muted small">files scanned</span>
                  </div>
                  <div className="stat">
                    <span className="stat-value">{result.findings.length}</span>
                    <span className="muted small">findings</span>
                  </div>
                  <div className="stat">
                    <span className="stat-value">{counts.critical || 0}</span>
                    <span className="muted small">critical</span>
                  </div>
                  <div className="stat">
                    <span className="stat-value">{counts.warning || 0}</span>
                    <span className="muted small">warnings</span>
                  </div>
                  <div className="stat">
                    <span className="stat-value">{duration(result)}</span>
                    <span className="muted small">duration</span>
                  </div>
                </div>

                {result.errors.length > 0 ? (
                  <div className="notice warn">
                    {result.errors.length} file(s) could not be analyzed. The first error: {result.errors[0].file}:{" "}
                    {result.errors[0].error}
                  </div>
                ) : null}

                {result.skipped > 0 ? (
                  <div className="notice">Skipped {result.skipped} item(s) by folder, size or symbol-link rules.</div>
                ) : null}

                <div className="section-head">
                  <h2>Top findings</h2>
                  <button className="link" onClick={() => setView("findings")}>
                    View all
                  </button>
                </div>
                {result.findings.length === 0 ? (
                  <div className="empty">No findings in the scanned files.</div>
                ) : (
                  <div className="finding-list">
                    {result.findings.slice(0, 8).map((finding) => (
                      <button key={finding.id} className="finding-row" onClick={() => openFinding(finding)}>
                        <span className={severityClass(finding.severity)}>{finding.severity}</span>
                        <span className="finding-title">{finding.title}</span>
                        <span className="mono muted small">
                          {finding.file}:{finding.line}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="empty">
                {project
                  ? "No scan yet. Start a scan to see real findings from this folder."
                  : "Select a folder. Codle will not read a folder you did not choose."}
              </div>
            )}
          </section>
        ) : null}

        {view === "findings" ? (
          <section className="page">
            <div className="section-head">
              <div>
                <h2>{result ? `${result.findings.length} findings` : "No scan results"}</h2>
                <div className="muted small">{result ? `Scanned ${result.files} files in ${duration(result)}` : "Run a project scan first."}</div>
              </div>
              <select className="input select" value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
                <option value="all">All severities</option>
                <option value="critical">Critical</option>
                <option value="warning">Warning</option>
                <option value="suggestion">Suggestion</option>
                <option value="opportunity">Opportunity</option>
                <option value="vibe">Vibe</option>
              </select>
            </div>

            {!result ? (
              <div className="empty">Nothing to show. Scan a project to populate findings.</div>
            ) : (
              <div className="findings-layout">
                <div className="finding-list scroll">
                  {visibleFindings.length === 0 ? (
                    <div className="empty">No findings at this severity.</div>
                  ) : (
                    visibleFindings.map((finding) => (
                      <button
                        key={finding.id}
                        className={selected?.id === finding.id ? "finding-row selected" : "finding-row"}
                        onClick={() => openFinding(finding)}
                      >
                        <span className={severityClass(finding.severity)}>{finding.severity}</span>
                        <span className="finding-title">{finding.title}</span>
                        <span className="mono muted small">
                          {finding.file}:{finding.line}
                        </span>
                      </button>
                    ))
                  )}
                </div>

                <div className="detail">
                  {selected ? (
                    <>
                      <div className="card">
                        <div className="row between gap">
                          <span className={severityClass(selected.severity)}>{selected.severity}</span>
                          <span className="mono muted small">
                            {selected.file}:{selected.line}
                          </span>
                        </div>
                        <h2>{selected.title}</h2>
                        <p>{selected.message}</p>
                        {selected.explanation ? <p className="muted">{selected.explanation}</p> : null}
                        {selected.suggested_fix ? (
                          <div className="suggested">
                            <div className="eyebrow">Suggested action</div>
                            <p>{selected.suggested_fix}</p>
                          </div>
                        ) : null}
                        <div className="row gap wrap">
                          <button className="btn" onClick={previewRepair} disabled={previewing}>
                            {previewing ? "Preparing..." : "Preview repair"}
                          </button>
                          <button className="btn ghost" onClick={explainFinding} disabled={!secretStatus.hasKey || aiBusy}>
                            {aiBusy ? "Asking Grok..." : "Explain with Grok"}
                          </button>
                        </div>
                        {!secretStatus.hasKey ? (
                          <div className="muted small">Add your own Grok key in Settings to use AI explanations.</div>
                        ) : (
                          <div className="muted small">Only this finding&apos;s title, message and suggested fix are sent to xAI.</div>
                        )}
                      </div>

                      {aiText ? (
                        <div className="card">
                          <div className="eyebrow">Grok explanation</div>
                          <pre className="ai-text">{aiText}</pre>
                        </div>
                      ) : null}

                      {preview ? (
                        <div className="card">
                          <div className="row between gap">
                            <div>
                              <div className="eyebrow">Proposed patch</div>
                              <div className="muted small">
                                {preview.strategy} replacement at line {preview.startLine} - {preview.endLine}
                              </div>
                            </div>
                            <span className={preview.verified ? "pill ok" : "pill bad"}>
                              {preview.verified ? "syntax verified" : "not applicable"}
                            </span>
                          </div>
                          <pre className="diff">{preview.diff || "No textual difference."}</pre>
                          {!preview.verified ? <div className="notice warn">{preview.verifyError}</div> : null}
                          <button className="btn primary" onClick={applyRepair} disabled={!preview.verified || applying}>
                            {applying ? "Applying..." : "Apply patch"}
                          </button>
                          {repairMessage ? (
                            <div className={repairMessage.startsWith("Applied") ? "notice ok" : "notice warn"}>{repairMessage}</div>
                          ) : null}
                        </div>
                      ) : repairMessage ? (
                        <div className="notice warn">{repairMessage}</div>
                      ) : null}
                    </>
                  ) : (
                    <div className="empty">Select a finding to inspect it.</div>
                  )}
                </div>
              </div>
            )}
          </section>
        ) : null}

        {view === "extensions" ? (
          <section className="page">
            <div className="hero">
              <div>
                <div className="eyebrow">Local device inspection</div>
                <h2>Installed VS Code extensions</h2>
                <p className="muted">
                  Codle reads extension manifests from the standard VS Code, Insiders, Server, Cursor, Windsurf and VSCodium folders. It does not uninstall, disable or change any extension.
                </p>
              </div>
              <button className="btn primary" onClick={loadExtensions} disabled={extensionLoading}>
                {extensionLoading ? "Inspecting..." : "Inspect extensions"}
              </button>
            </div>

            {extensionMessage ? <div className="notice">{extensionMessage}</div> : null}

            {extensions.length > 0 ? (
              <div className="card table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Editor</th>
                      <th>Extension</th>
                      <th>Publisher</th>
                      <th>Version</th>
                      <th>Repository</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extensions.map((extension) => (
                      <tr key={`${extension.editor}:${extension.id}:${extension.version}`}>
                        <td>{extension.editor}</td>
                        <td>
                          <div>{extension.name}</div>
                          <div className="mono muted small">{extension.id}</div>
                        </td>
                        <td>{extension.publisher}</td>
                        <td className="mono">{extension.version}</td>
                        <td>
                          {extension.repository && /^https:\/\//i.test(extension.repository) ? (
                            <button className="link" onClick={() => openExternal(extension.repository!)}>
                              Open declared repo
                            </button>
                          ) : (
                            <span className="muted small">Not declared</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">
                No local extensions loaded yet. Use Inspect extensions. Codle does not invent repositories, advisories or vulnerabilities.
              </div>
            )}

            <div className="notice">
              GitHub repository inspection, advisory lookup and version comparison are not active in this build. Only the repository URL declared in each local manifest is shown.
            </div>
          </section>
        ) : null}

        {view === "settings" ? (
          <section className="page">
            <div className="settings-grid">
              <div className="card">
                <div className="eyebrow">Backend</div>
                <h2>Local analysis service</h2>
                <p className="muted">
                  Codle sends file content to this backend for deterministic rule analysis. Use a backend you trust.
                </p>
                <label className="field">
                  <span>Backend URL</span>
                  <input
                    className="input"
                    value={settings.backendUrl}
                    onChange={(event) => setSettings({ ...settings, backendUrl: event.target.value })}
                    spellCheck={false}
                  />
                </label>
                <div className="row gap wrap">
                  <button className="btn primary" onClick={saveSettings}>
                    Save settings
                  </button>
                  <button className="btn ghost" onClick={refreshHealth}>
                    Test connection
                  </button>
                </div>
                <div className={backendOnline ? "status-line ok-text" : "status-line bad-text"}>
                  Backend is {backendOnline ? "reachable" : "not reachable"}.
                </div>
              </div>

              <div className="card">
                <div className="eyebrow">Bring your own key</div>
                <h2>Grok / xAI</h2>
                <p className="muted">
                  Codle never supplies a shared AI key. Your key is stored with the operating system&apos;s secure storage and sent only to api.x.ai.
                </p>
                <div className="status-line">
                  <span className={secretStatus.available ? "dot ok" : "dot bad"} />
                  OS secure storage {secretStatus.available ? "available" : "unavailable"}
                </div>
                <div className="status-line">
                  <span className={secretStatus.hasKey ? "dot ok" : "dot idle"} />
                  {secretStatus.hasKey ? "A key is stored on this device." : "No key is stored."}
                </div>
                {!secretStatus.available ? (
                  <div className="notice warn">
                    Secure storage is unavailable in this session, so Codle will not save a plaintext key. Enable a system keyring and restart Codle.
                  </div>
                ) : null}
                <label className="field">
                  <span>{secretStatus.hasKey ? "Replace key" : "API key"}</span>
                  <input
                    className="input"
                    type="password"
                    autoComplete="off"
                    value={keyInput}
                    onChange={(event) => setKeyInput(event.target.value)}
                    placeholder="xai-..."
                  />
                </label>
                <div className="row gap wrap">
                  <button className="btn primary" onClick={saveKey} disabled={!secretStatus.available || keyBusy || !keyInput.trim()}>
                    {keyBusy ? "Working..." : "Save key"}
                  </button>
                  <button className="btn ghost" onClick={testKey} disabled={!secretStatus.hasKey || keyBusy}>
                    Test connection
                  </button>
                  <button className="btn danger" onClick={clearKey} disabled={!secretStatus.hasKey || keyBusy}>
                    Remove key
                  </button>
                </div>
                {keyMessage ? <div className="notice">{keyMessage}</div> : null}
                <label className="field">
                  <span>Model</span>
                  <input
                    className="input"
                    value={settings.xaiModel}
                    onChange={(event) => setSettings({ ...settings, xaiModel: event.target.value })}
                    spellCheck={false}
                  />
                </label>
                <div className="muted small">
                  The model is used only for explanations you request. Deterministic analysis does not need AI.
                </div>
              </div>

              <div className="card">
                <div className="eyebrow">GitHub account</div>
                <h2>GitHub sign-in</h2>
                <p className="muted">
                  Sign in with GitHub to authorize Codle. The browser shows a one-time code. Codle keeps the
                  session in your operating system&apos;s secure storage. The GitHub token stays on the Codle backend.
                </p>
                <div className="status-line">
                  <span className={github?.signedIn ? "dot ok" : "dot idle"} />
                  {github?.signedIn
                    ? `Signed in as ${github.user?.login || github.user?.name || "your GitHub account"}.`
                    : "Not signed in."}
                </div>
                {github && !github.available ? (
                  <div className="notice warn">
                    OS secure storage is unavailable, so GitHub sign-in is disabled on this device.
                  </div>
                ) : null}
                {githubPending ? (
                  <div className="notice">
                    <div className="eyebrow">Enter this code on GitHub</div>
                    <div className="mono" style={{ fontSize: 24, letterSpacing: "0.18em", userSelect: "all" }}>
                      {githubPending.user_code}
                    </div>
                    <p className="muted small">
                      If the browser did not open, go to {githubPending.verification_uri} and enter the code. The
                      code expires in about {Math.max(1, Math.round(githubPending.expires_in / 60))} minutes. This
                      screen waits for approval.
                    </p>
                  </div>
                ) : null}
                <div className="row gap wrap">
                  {github?.signedIn ? (
                    <button className="btn danger" onClick={signOutGithub} disabled={githubBusy}>
                      {githubBusy ? "Working..." : "Sign out"}
                    </button>
                  ) : githubPending ? (
                    <button className="btn ghost" onClick={cancelGithubSignIn}>
                      Cancel sign-in
                    </button>
                  ) : (
                    <button className="btn primary" onClick={signInWithGithub} disabled={githubBusy || !github?.available}>
                      {githubBusy ? "Waiting for GitHub..." : "Sign in with GitHub"}
                    </button>
                  )}
                </div>
                {githubError ? <div className="notice warn">{githubError}</div> : null}
                {githubMessage ? <div className="notice">{githubMessage}</div> : null}
              </div>
            </div>

            <div className="card">
              <div className="eyebrow">Application</div>
              <h2>Diagnostics</h2>
              <div className="kv">
                <span>Version</span>
                <span>{info?.version || "unknown"}</span>
                <span>Platform</span>
                <span>{info?.platform || "unknown"}</span>
                <span>User data</span>
                <span className="mono wrap">{info?.userData || "unknown"}</span>
                <span>Project</span>
                <span className="mono wrap">{project || "none"}</span>
              </div>
              <p className="muted small">
                Codle does not launch at startup and does not install updates silently. Installer signing and verified auto-updates are not configured in this build.
              </p>
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
