import { useEffect, useMemo, useRef, useState } from "react";
import type { FileScanResult, RepairPreview, ScanFinding, ScanProgress } from "@codle/core";
import type { CodleApi, EditorApp, GithubStatus, SecretStatus } from "../types";
import {
  basenameOf,
  countBySeverity,
  cx,
  durationLabel,
  fileBadge,
  IconAlert,
  IconBlocks,
  IconCheck,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconExternal,
  IconFile,
  IconFolder,
  IconGithub,
  IconMap,
  IconSparkle,
  IconWrench,
  languageLabel,
  messageOf,
  severitySummary,
  type ProjectSummary,
} from "../ui";

export type Capabilities = {
  project: ProjectSummary | null;
  projectScanning: boolean;
  progress: ScanProgress;
  onScanProject: () => void;
  onCancelProject: () => void;
  onOpenProject: () => void;
  extensionsCount: number | null;
  extensionsLoading: boolean;
  onInspectExtensions: () => void;
  onOpenExtensions: () => void;
  github: GithubStatus | null;
  onOpenGithub: () => void;
  mapOpening: boolean;
  onOpenMap: () => void;
};

type TourProps = {
  api: CodleApi;
  result: FileScanResult;
  selectedId: string | null;
  onSelect: (finding: ScanFinding) => void;
  onResultChange: (result: FileScanResult) => void;
  onOpenFile: () => void;
  capabilities: Capabilities;
  editors: EditorApp[] | null;
  secretStatus: SecretStatus;
  onOpenSettings: () => void;
  shortcut: string;
};

const PREVIEW_LIMIT = 400;
const SEVERITY_WEIGHT: Record<string, number> = {
  critical: 0,
  warning: 1,
  suggestion: 2,
  opportunity: 3,
  vibe: 4,
};

function DiffView({ diff }: { diff: string }) {
  const lines = diff.split("\n").slice(0, 80);
  return (
    <div className="diff" role="group" aria-label="Proposed change">
      {lines.map((line, index) => {
        let kind = "diff-ctx";
        if (line.startsWith("+++") || line.startsWith("---")) {
          kind = "diff-meta";
        } else if (line.startsWith("@@")) {
          kind = "diff-hunk";
        } else if (line.startsWith("+")) {
          kind = "diff-add";
        } else if (line.startsWith("-")) {
          kind = "diff-del";
        }
        return (
          <div key={index} className={kind}>
            {line || " "}
          </div>
        );
      })}
    </div>
  );
}

function FindingSwitcher({
  findings,
  selected,
  onPick,
}: {
  findings: ScanFinding[];
  selected: ScanFinding;
  onPick: (finding: ScanFinding) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const index = Math.max(
    0,
    findings.findIndex((finding) => finding.id === selected.id)
  );

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const first = wrapRef.current?.querySelector<HTMLElement>(".switch-item");
    first?.focus({ preventScroll: true });
  }, [open]);

  function move(delta: number) {
    if (findings.length < 2) return;
    onPick(findings[(index + delta + findings.length) % findings.length]);
  }

  return (
    <div className="switcher" ref={wrapRef}>
      <button
        type="button"
        className="switch-step"
        aria-label="Previous finding"
        onClick={() => move(-1)}
        disabled={findings.length < 2}
      >
        <IconChevronLeft size={15} />
      </button>
      <button
        type="button"
        ref={buttonRef}
        className="switch-current"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <i className={`sev-dot sev-${selected.severity}`} />
        <span className="switch-title">{selected.title}</span>
        <span className="switch-count">
          {index + 1} of {findings.length}
        </span>
        <IconChevronDown size={14} className={cx("switch-chevron", open && "open")} />
      </button>
      <button
        type="button"
        className="switch-step"
        aria-label="Next finding"
        onClick={() => move(1)}
        disabled={findings.length < 2}
      >
        <IconChevronRight size={15} />
      </button>

      {open ? (
        <ul className="switch-menu" role="listbox" aria-label="Findings">
          {findings.map((finding) => (
            <li key={finding.id}>
              <button
                type="button"
                role="option"
                aria-selected={finding.id === selected.id}
                className={cx("switch-item", finding.id === selected.id && "active")}
                onClick={() => {
                  setOpen(false);
                  onPick(finding);
                }}
              >
                <i className={`sev-dot sev-${finding.severity}`} />
                <span className="switch-item-title">{finding.title}</span>
                <span className="switch-item-loc">line {finding.line}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function CodeCard({
  result,
  selected,
  onPick,
}: {
  result: FileScanResult;
  selected: ScanFinding | null;
  onPick: (finding: ScanFinding) => void;
}) {
  const lines = useMemo(() => result.source.split("\n"), [result.source]);
  const shown = lines.slice(0, PREVIEW_LIMIT);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const selectedId = selected?.id || "";

  const flags = useMemo(() => {
    const map = new Map<number, ScanFinding[]>();
    for (const finding of result.findings) {
      const start = Math.max(1, finding.line);
      const end = Math.min(shown.length, Math.max(start, finding.end_line || start));
      for (let line = start; line <= end; line += 1) {
        const list = map.get(line) || [];
        list.push(finding);
        map.set(line, list);
      }
    }
    return map;
  }, [result.findings, shown.length]);

  const activeStart = selected ? Math.max(1, selected.line) : -1;
  const activeEnd = selected ? Math.max(activeStart, selected.end_line || activeStart) : -1;

  useEffect(() => {
    activeLineRef.current?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  return (
    <div className="code-card">
      <div className="code-head">
        <span className="dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="code-name">{result.file.name}</span>
        <span className="code-meta">
          {languageLabel(result.file.language)} · {lines.length} {lines.length === 1 ? "line" : "lines"}
        </span>
      </div>
      <div className="code-body" role="group" aria-label={`Source of ${result.file.name}`}>
        {shown.map((text, index) => {
          const number = index + 1;
          const lineFindings = flags.get(number);
          if (!lineFindings || lineFindings.length === 0) {
            return (
              <div key={number} className="code-line">
                <span className="ln">{number}</span>
                <span className="lt">{text || " "}</span>
              </div>
            );
          }
          const top = [...lineFindings].sort(
            (a, b) => SEVERITY_WEIGHT[a.severity] - SEVERITY_WEIGHT[b.severity]
          )[0];
          const target = lineFindings.find((finding) => finding.id === selected?.id) || lineFindings[0];
          const active = number >= activeStart && number <= activeEnd;
          return (
            <button
              key={number}
              type="button"
              ref={
                active
                  ? (node) => {
                      activeLineRef.current = node;
                    }
                  : undefined
              }
              className={cx("code-line", "is-flag", `flag-${top.severity}`, active && "is-active")}
              onClick={() => onPick(target)}
              title={`${top.title} — click to open`}
            >
              <span className="ln">{number}</span>
              <span className="lt">{text || " "}</span>
            </button>
          );
        })}
        {lines.length > PREVIEW_LIMIT ? (
          <div className="code-more">
            Preview shows the first {PREVIEW_LIMIT} of {lines.length} lines.
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function CapabilityBar({ capabilities }: { capabilities: Capabilities }) {
  const {
    project,
    projectScanning,
    progress,
    extensionsCount,
    extensionsLoading,
    github,
    mapOpening,
  } = capabilities;

  const projectStatus = projectScanning
    ? progress.total > 0
      ? `${progress.scanned} of ${progress.total} files checked…`
      : "Starting folder scan…"
    : project
      ? `${project.files} ${project.files === 1 ? "file" : "files"} · ${project.findings.length} ${
          project.findings.length === 1 ? "finding" : "findings"
        }`
      : "Check every file in this folder";

  const extensionStatus =
    extensionsLoading && extensionsCount === null
      ? "Reading extension manifests…"
      : extensionsCount !== null
        ? `${extensionsCount} ${extensionsCount === 1 ? "extension" : "extensions"} found`
        : "Inspect installed VS Code extensions";

  const githubStatus = github?.signedIn
    ? `Signed in as @${github.user?.login || github.user?.name || "GitHub"}`
    : "Sign in to link your account";

  return (
    <div className="caps" aria-label="More Codle can do">
      <div className="cap">
        <span className="cap-icon">
          <IconFolder size={17} />
        </span>
        <div className="cap-text">
          <strong>Whole folder</strong>
          <span>{projectStatus}</span>
        </div>
        {projectScanning ? (
          <button type="button" className="btn btn-quiet btn-xs" onClick={capabilities.onCancelProject}>
            Cancel
          </button>
        ) : project ? (
          <button type="button" className="btn btn-quiet btn-xs" onClick={capabilities.onOpenProject}>
            View
          </button>
        ) : (
          <button type="button" className="btn btn-quiet btn-xs" onClick={capabilities.onScanProject}>
            Scan
          </button>
        )}
      </div>

      <div className="cap">
        <span className="cap-icon">
          <IconMap size={17} />
        </span>
        <div className="cap-text">
          <strong>Visual map</strong>
          <span>{project ? "Editable boards" : "Scan a folder first"}</span>
        </div>
        <button
          type="button"
          className="btn btn-quiet btn-xs"
          onClick={capabilities.onOpenMap}
          disabled={!project || mapOpening}
          title={project ? "Open the visual map" : "Scan a folder first"}
        >
          {mapOpening ? "Opening…" : "Open map"}
        </button>
      </div>

      <div className="cap">
        <span className="cap-icon">
          <IconBlocks size={17} />
        </span>
        <div className="cap-text">
          <strong>VS Code extensions</strong>
          <span>{extensionStatus}</span>
        </div>
        {extensionsCount !== null && !extensionsLoading ? (
          <button type="button" className="btn btn-quiet btn-xs" onClick={capabilities.onOpenExtensions}>
            View
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-quiet btn-xs"
            onClick={capabilities.onInspectExtensions}
            disabled={extensionsLoading}
          >
            {extensionsLoading ? "Reading…" : "Inspect"}
          </button>
        )}
      </div>

      <div className="cap">
        <span className="cap-icon">
          <IconGithub size={16} />
        </span>
        <div className="cap-text">
          <strong>GitHub account</strong>
          <span>{githubStatus}</span>
        </div>
        <button type="button" className="btn btn-quiet btn-xs" onClick={capabilities.onOpenGithub}>
          {github?.signedIn ? "Manage" : "Connect"}
        </button>
      </div>
    </div>
  );
}

export function Tour({
  api,
  result,
  selectedId,
  onSelect,
  onResultChange,
  onOpenFile,
  capabilities,
  editors,
  secretStatus,
  onOpenSettings,
  shortcut,
}: TourProps) {
  const findings = result.findings;
  const selected = findings.find((finding) => finding.id === selectedId) ?? findings[0] ?? null;
  const counts = useMemo(() => countBySeverity(findings), [findings]);
  const summary = severitySummary(counts);
  const took = durationLabel(result.startedAt, result.finishedAt);
  const filePath = result.file.path;

  const [preview, setPreview] = useState<RepairPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [repairError, setRepairError] = useState<string | null>(null);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);
  const [needsRecheck, setNeedsRecheck] = useState(false);
  const [explainOpen, setExplainOpen] = useState(false);
  const [explainBusy, setExplainBusy] = useState(false);
  const [explainText, setExplainText] = useState<string | null>(null);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [editorNotice, setEditorNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [openingEditor, setOpeningEditor] = useState<string | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const explainRef = useRef<HTMLDivElement>(null);

  const selectedKey = selected?.id ?? "";

  useEffect(() => {
    setPreview(null);
    setPreviewing(false);
    setApplying(false);
    setRepairError(null);
    setExplainOpen(false);
    setExplainBusy(false);
    setExplainText(null);
    setExplainError(null);
    setEditorNotice(null);
    setOpeningEditor(null);
    detailRef.current?.scrollTo({ top: 0 });
  }, [selectedKey]);

  useEffect(() => {
    setAppliedNotice(null);
    setNeedsRecheck(false);
  }, [filePath]);

  // The detail card scrolls on its own. Bring a new preview or explanation into
  // view so the Apply button and warning text never hide below the fold.
  useEffect(() => {
    if (preview) previewRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [preview]);

  useEffect(() => {
    if (explainOpen) explainRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [explainOpen, explainBusy, explainText, explainError]);

  useEffect(() => {
    if (!preview && !explainOpen) return;
    function keepInView() {
      const target = explainOpen ? explainRef.current : previewRef.current;
      target?.scrollIntoView({ block: "nearest" });
    }
    window.addEventListener("resize", keepInView);
    return () => window.removeEventListener("resize", keepInView);
  }, [preview, explainOpen]);

  function pick(finding: ScanFinding) {
    setAppliedNotice(null);
    setNeedsRecheck(false);
    onSelect(finding);
  }

  async function previewFix() {
    if (!selected || previewing) return;
    setPreviewing(true);
    setRepairError(null);
    setExplainOpen(false);
    try {
      setPreview(await api.previewRepair(result.root, selected));
    } catch (error) {
      setPreview(null);
      setRepairError(messageOf(error));
    } finally {
      setPreviewing(false);
    }
  }

  async function applyFix() {
    if (!selected || !preview || !preview.verified || applying) return;
    const confirmed = await api.confirmApply({
      title: "Apply this fix?",
      message: `Apply Codle's fix to ${result.file.name}?`,
      detail:
        "Codle saves a backup first, writes the fix, then checks the syntax. If the check fails, the file is restored.",
    });
    if (!confirmed) return;
    setApplying(true);
    setRepairError(null);
    try {
      const applied = await api.applyRepair(result.root, selected, preview.originalHash);
      if (!applied.ok) {
        setRepairError(applied.error || "The fix was not applied.");
        return;
      }
      const backupName = applied.backup ? basenameOf(applied.backup) : "";
      setAppliedNotice(
        backupName
          ? `Fix applied and verified. Backup saved as ${backupName}.`
          : "Fix applied and verified."
      );
      setPreview(null);
      detailRef.current?.scrollTo({ top: 0 });
      try {
        const next = await api.scanFile(filePath);
        setNeedsRecheck(false);
        onResultChange(next);
      } catch {
        setNeedsRecheck(true);
      }
    } catch (error) {
      setRepairError(messageOf(error));
    } finally {
      setApplying(false);
    }
  }

  async function recheck() {
    try {
      const next = await api.scanFile(filePath);
      setNeedsRecheck(false);
      setRepairError(null);
      onResultChange(next);
    } catch (error) {
      setRepairError(messageOf(error));
    }
  }

  async function openInEditor(editor: EditorApp) {
    if (!selected || openingEditor) return;
    setEditorNotice(null);
    setOpeningEditor(editor.id);
    try {
      const opened = await api.openInEditor(
        result.file.path,
        selected.line,
        (selected.column ?? 0) + 1,
        editor.id
      );
      setEditorNotice({
        ok: true,
        text: `Opened ${result.file.name} at line ${selected.line} in ${opened.editor}.`,
      });
    } catch (error) {
      setEditorNotice({ ok: false, text: messageOf(error) });
    } finally {
      setOpeningEditor(null);
    }
  }

  async function explainWithGrok() {
    if (!selected || explainBusy) return;
    if (!secretStatus.hasKey) {
      onOpenSettings();
      return;
    }
    setExplainOpen(true);
    setExplainBusy(true);
    setExplainText(null);
    setExplainError(null);
    try {
      const explained = await api.explain(selected);
      if (explained.ok) {
        setExplainText(explained.text || "No explanation returned.");
      } else {
        setExplainError(explained.error || "Grok did not return an explanation.");
      }
    } catch (error) {
      setExplainError(messageOf(error));
    } finally {
      setExplainBusy(false);
    }
  }

  const canFix = selected ? selected.fix_code !== null && selected.fix_code !== undefined : false;
  const why = selected ? selected.impact || selected.explanation || "" : "";
  const what = selected ? selected.suggested_fix || selected.best_action || "" : "";

  return (
    <section className="tour" aria-labelledby="tour-title">
      <header className="tour-head">
        <div className="tour-file">
          <span className="file-tile small">
            <b>{fileBadge(result.file.language)}</b>
          </span>
          <div className="tour-file-text">
            <strong>{result.file.name}</strong>
            <span title={result.file.directory}>{result.file.directory}</span>
          </div>
          {capabilities.project ? (
            <button
              type="button"
              className="chip"
              onClick={capabilities.onOpenProject}
              title="View folder scan"
            >
              <IconFolder size={12} />
              {capabilities.project.files} files · {capabilities.project.findings.length} findings
            </button>
          ) : null}
        </div>
        <div className="tour-head-actions">
          {capabilities.project ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={capabilities.onOpenMap}
              disabled={capabilities.mapOpening}
            >
              <IconMap size={14} />
              {capabilities.mapOpening ? "Opening map…" : "Map this folder"}
            </button>
          ) : null}
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenFile}>
            <IconFile size={14} />
            Open another file
            <kbd className="kbd kbd-dark">{shortcut}</kbd>
          </button>
        </div>
      </header>

      <div className="tour-title-wrap">
        <p className="eyebrow">
          <i className="pulse" />
          Check complete{took ? ` · ${took}` : ""}
          {summary ? ` · ${summary}` : ""}
        </p>
        <h1 id="tour-title" className="tour-title">
          {findings.length > 0 ? (
            <>
              <span className="sig">{findings.length}</span> {findings.length === 1 ? "finding" : "findings"} in{" "}
              {result.file.name}.
            </>
          ) : (
            <>No findings in {result.file.name}.</>
          )}
        </h1>
        <p className="tour-sub">
          {findings.length > 0
            ? "Pick a finding, preview a safe fix, or ask for an explanation. Nothing changes unless you apply it."
            : "Codle checked this file against every rule and found nothing to flag. Open another file, or use the tools below."}
        </p>
      </div>

      {appliedNotice || repairError ? (
        <div className={cx("notice", repairError ? "notice-warn" : "notice-ok")} role="status">
          {repairError ? <IconAlert size={15} /> : <IconCheck size={15} />}
          <span>{repairError || appliedNotice}</span>
          {needsRecheck ? (
            <button type="button" className="link-btn" onClick={() => void recheck()}>
              Re-check file
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="tour-grid">
        <CodeCard result={result} selected={selected} onPick={pick} />

        <div className="tour-side">
          {findings.length > 0 && selected ? (
            <FindingSwitcher findings={findings} selected={selected} onPick={pick} />
          ) : null}

          <div className="detail-card" ref={detailRef}>
            {selected ? (
              <>
                <div className="detail-top">
                  <span className={`sev-badge sev-${selected.severity}`}>{selected.severity}</span>
                  <code className="rule-id">{selected.rule_id}</code>
                  <span className="detail-loc">
                    {selected.file}:{selected.line}
                  </span>
                </div>
                <h2 className="detail-title">{selected.title}</h2>
                <p className="detail-msg">{selected.message}</p>

                {why || what ? (
                  <dl className="detail-fields">
                    {why ? (
                      <div>
                        <dt>Why it matters</dt>
                        <dd>{why}</dd>
                      </div>
                    ) : null}
                    {what ? (
                      <div>
                        <dt>What to do</dt>
                        <dd>{what}</dd>
                      </div>
                    ) : null}
                  </dl>
                ) : null}

                <div className="detail-actions">
                  <button
                    type="button"
                    className="btn btn-signal btn-sm"
                    onClick={() => void previewFix()}
                    disabled={!canFix || previewing || applying}
                  >
                    {previewing ? <i className="spinner" /> : <IconWrench size={14} />}
                    {previewing ? "Preparing preview…" : preview ? "Preview again" : "Preview safe fix"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void explainWithGrok()}
                    disabled={explainBusy}
                  >
                    <IconSparkle size={14} />
                    {explainBusy ? "Asking Grok…" : "Explain with Grok"}
                  </button>
                </div>

                {editors === null ? null : editors.length > 0 ? (
                  <div className="detail-editors" role="group" aria-label="Open in editor">
                    {editors.map((editor) => (
                      <button
                        key={editor.id}
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => void openInEditor(editor)}
                        disabled={openingEditor !== null}
                        title={`Open ${result.file.name} at line ${selected.line} in ${editor.name}`}
                      >
                        <IconExternal size={13} />
                        Open in {editor.name}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="hint">Install VS Code or Cursor to open findings at their line.</p>
                )}
                {editorNotice ? (
                  <p className={editorNotice.ok ? "hint" : "callout callout-warn"} role="status">
                    {editorNotice.text}
                  </p>
                ) : null}

                {!canFix ? (
                  <p className="hint">This rule has no automatic fix. Pick another finding to preview one.</p>
                ) : null}
                {!secretStatus.hasKey ? (
                  <p className="hint">
                    Grok is optional and needs your xAI key.{" "}
                    <button type="button" className="link-btn" onClick={onOpenSettings}>
                      Add a key in Settings
                    </button>
                  </p>
                ) : null}

                {preview ? (
                  <div className="preview-block" ref={previewRef}>
                    <div className="preview-head">
                      <span className="label">Proposed fix · line {preview.startLine}</span>
                      <span className={preview.verified ? "pill pill-ok" : "pill pill-warn"}>
                        {preview.verified ? "Syntax verified" : "Not applied"}
                      </span>
                    </div>
                    <DiffView diff={preview.diff || "No textual difference."} />
                    {preview.verified ? (
                      <div className="preview-apply">
                        <button
                          type="button"
                          className="btn btn-signal btn-sm"
                          onClick={() => void applyFix()}
                          disabled={applying}
                        >
                          {applying ? <i className="spinner" /> : <IconCheck size={14} />}
                          {applying ? "Applying…" : "Apply fix"}
                        </button>
                        <span className="hint">Codle saves a backup, writes the fix, then checks the syntax again.</span>
                      </div>
                    ) : (
                      <p className="callout callout-warn">
                        {preview.verifyError || "This fix did not pass the syntax check. Codle will not apply it."}
                      </p>
                    )}
                  </div>
                ) : null}

                {explainOpen ? (
                  <div className="explain-block" ref={explainRef}>
                    <div className="preview-head">
                      <span className="label">Grok explanation</span>
                      <button
                        type="button"
                        className="icon-btn tiny"
                        aria-label="Close explanation"
                        onClick={() => setExplainOpen(false)}
                      >
                        <IconClose size={13} />
                      </button>
                    </div>
                    {explainBusy ? (
                      <p className="hint">Asking Grok…</p>
                    ) : explainError ? (
                      <p className="callout callout-warn">{explainError}</p>
                    ) : (
                      <p className="explain-text">{explainText}</p>
                    )}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="detail-clean">
                <span className="success-orb">
                  <IconCheck size={18} />
                </span>
                <h2>Nothing to fix here</h2>
                <p className="detail-msg">
                  Every rule passed for this file. Try a file with a bug to see the finding, fix and explanation flow.
                </p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenFile}>
                  <IconFile size={14} />
                  Open another file
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <CapabilityBar capabilities={capabilities} />
    </section>
  );
}

export function CleanFolder({
  project,
  onOpenFile,
  onOpenFolder,
  capabilities,
}: {
  project: ProjectSummary;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  capabilities: Capabilities;
}) {
  const name = basenameOf(project.root);
  return (
    <section className="tour clean-folder">
      <header className="tour-head">
        <div className="tour-file">
          <span className="file-tile small file-tile-folder">
            <IconFolder size={16} />
          </span>
          <div className="tour-file-text">
            <strong>{name}</strong>
            <span title={project.root}>{project.root}</span>
          </div>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenFile}>
          <IconFile size={14} />
          Open a file
        </button>
      </header>

      <div className="clean-panel">
        <span className="success-orb big">
          <IconCheck size={22} />
        </span>
        <p className="eyebrow">
          <i className="pulse" />
          Folder scan complete
        </p>
        <h1 className="tour-title">No findings in {name}.</h1>
        <p className="tour-sub">
          Codle checked {project.files} {project.files === 1 ? "file" : "files"} in{" "}
          {durationLabel(project.startedAt, project.finishedAt)} and found nothing to flag. Pick another folder, or open
          a single file to see the full tour.
        </p>
        <div className="clean-actions">
          <button
            type="button"
            className="btn btn-signal btn-sm"
            onClick={capabilities.onOpenMap}
            disabled={capabilities.mapOpening}
          >
            <IconMap size={14} />
            {capabilities.mapOpening ? "Opening map…" : "Map this folder"}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenFile}>
            <IconFile size={14} />
            Open a file…
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenFolder}>
            <IconFolder size={14} />
            Choose another folder
          </button>
        </div>
      </div>

      <CapabilityBar capabilities={capabilities} />
    </section>
  );
}
