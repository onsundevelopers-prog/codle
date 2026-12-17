import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AppConfig, ExtensionInfo } from "@codle/core";
import type {
  AppInfo,
  CodleApi,
  GithubPending,
  GithubStatus,
  SecretStatus,
} from "../types";
import {
  basenameOf,
  cx,
  durationLabel,
  filesWithFindings,
  IconBlocks,
  IconCheck,
  IconChevronRight,
  IconClose,
  IconExternal,
  messageOf,
  type ProjectSummary,
} from "../ui";

type SheetProps = {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  actions?: ReactNode;
};

export function Sheet({ title, subtitle, onClose, children, wide, actions }: SheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
      }
    }
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      previous?.focus?.();
    };
  }, []);

  return (
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={cx("sheet", wide && "sheet-wide")} role="dialog" aria-modal="true" aria-label={title}>
        <header className="sheet-head">
          <div className="sheet-head-text">
            <h2>{title}</h2>
            {subtitle ? <p className="sheet-sub">{subtitle}</p> : null}
          </div>
          <div className="sheet-head-actions">
            {actions}
            <button ref={closeRef} type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
              <IconClose size={16} />
            </button>
          </div>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function ProjectSheet({
  project,
  onClose,
  onOpenFile,
}: {
  project: ProjectSummary;
  onClose: () => void;
  onOpenFile: (relative: string) => void;
}) {
  const groups = useMemo(() => filesWithFindings(project.findings), [project.findings]);
  const took = durationLabel(project.startedAt, project.finishedAt);

  return (
    <Sheet
      title="Folder scan"
      subtitle={`${basenameOf(project.root)} · ${project.files} files · ${project.findings.length} findings${
        took ? ` · ${took}` : ""
      }`}
      onClose={onClose}
      wide
    >
      {groups.length === 0 ? (
        <div className="sheet-empty">
          <span className="success-orb">
            <IconCheck size={18} />
          </span>
          <h3>No findings across these files</h3>
          <p className="hint">Codle checked every supported source file in this folder and found nothing to flag.</p>
        </div>
      ) : (
        <ul className="project-list">
          {groups.map((group) => (
            <li key={group.file}>
              <button type="button" className="project-row" onClick={() => onOpenFile(group.file)}>
                <span className="project-row-main">
                  <span className="project-file">{group.file}</span>
                  <span className="project-titles">
                    {group.findings.slice(0, 2).map((finding) => (
                      <span key={finding.id} className="project-title">
                        <i className={`sev-dot sev-${finding.severity}`} />
                        {finding.title}
                        <em>:{finding.line}</em>
                      </span>
                    ))}
                    {group.findings.length > 2 ? (
                      <span className="project-more">+{group.findings.length - 2} more</span>
                    ) : null}
                  </span>
                </span>
                <span className="project-side">
                  <span className="count-pill">{group.findings.length}</span>
                  <IconChevronRight size={14} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="sheet-notes">
        {project.errors.length > 0 ? (
          <p className="callout callout-warn">
            {project.errors.length} {project.errors.length === 1 ? "file" : "files"} could not be checked. The first
            error: {project.errors[0].file}: {project.errors[0].error}
          </p>
        ) : null}
        {project.skipped > 0 ? (
          <p className="hint">Skipped {project.skipped} item(s) by folder, size or link rules.</p>
        ) : null}
        <p className="hint">Pick a file to open it in the tour. A folder scan reads files only. It never changes them.</p>
      </div>
    </Sheet>
  );
}

export function ExtensionsSheet({
  extensions,
  loading,
  error,
  onClose,
  onRefresh,
  onOpenExternal,
}: {
  extensions: ExtensionInfo[];
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onRefresh: () => void;
  onOpenExternal: (url: string) => void;
}) {
  return (
    <Sheet
      title="VS Code extensions"
      subtitle={
        extensions.length > 0
          ? `${extensions.length} ${extensions.length === 1 ? "extension" : "extensions"} read from manifests on this computer`
          : "Read from extension manifests on this computer"
      }
      onClose={onClose}
      wide
      actions={
        <button type="button" className="btn btn-ghost btn-xs" onClick={onRefresh} disabled={loading}>
          {loading ? "Reading…" : "Refresh"}
        </button>
      }
    >
      {error ? <p className="callout callout-warn">{error}</p> : null}
      {loading && extensions.length === 0 ? <p className="hint">Reading extension manifests…</p> : null}

      {extensions.length === 0 && !loading ? (
        <div className="sheet-empty">
          <span className="orb">
            <IconBlocks size={18} />
          </span>
          <h3>No extensions found</h3>
          <p className="hint">
            Codle looked in the usual VS Code, Insiders, Server, Cursor, Windsurf and VSCodium folders.
          </p>
        </div>
      ) : null}

      {extensions.length > 0 ? (
        <ul className="ext-list">
          {extensions.map((extension) => (
            <li key={`${extension.editor}:${extension.id}:${extension.version}`} className="ext-row">
              <span className="ext-editor">{extension.editor}</span>
              <span className="ext-main">
                <span className="ext-name">{extension.name}</span>
                <span className="ext-id">{extension.id}</span>
              </span>
              <span className="ext-version">v{extension.version}</span>
              {extension.repository && /^https:\/\//i.test(extension.repository) ? (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Open ${extension.name} repository`}
                  title="Open declared repository"
                  onClick={() => onOpenExternal(extension.repository as string)}
                >
                  <IconExternal size={14} />
                </button>
              ) : (
                <span className="ext-norepo">No repo</span>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      <p className="hint sheet-foot">
        Codle reads manifest files only. It does not change, disable or remove any extension.
      </p>
    </Sheet>
  );
}

export function GitHubSheet({
  status,
  pending,
  busy,
  error,
  message,
  onClose,
  onSignIn,
  onCancel,
  onSignOut,
  onOpenExternal,
}: {
  status: GithubStatus | null;
  pending: GithubPending | null;
  busy: boolean;
  error: string | null;
  message: string | null;
  onClose: () => void;
  onSignIn: () => void;
  onCancel: () => void;
  onSignOut: () => void;
  onOpenExternal: (url: string) => void;
}) {
  const signedIn = Boolean(status?.signedIn);
  const login = status?.user?.login || status?.user?.name || null;
  const available = status?.available ?? true;

  return (
    <Sheet
      title="GitHub account"
      subtitle="Link Codle to your GitHub account."
      onClose={onClose}
    >
      {signedIn ? (
        <div className="gh-state">
          <span className="success-orb">
            <IconCheck size={18} />
          </span>
          <div>
            <strong>Signed in as {login ? `@${login}` : "your GitHub account"}</strong>
            <p className="hint">
              This computer keeps the session in secure storage. Your GitHub token stays on the Codle server.
            </p>
          </div>
        </div>
      ) : pending ? (
        <div className="gh-pending">
          <p className="label">Enter this code on GitHub</p>
          <div className="device-code" aria-live="polite">
            {pending.user_code}
          </div>
          <p className="hint">
            If the browser did not open, go to{" "}
            <button
              type="button"
              className="link-btn"
              onClick={() => onOpenExternal(pending.verification_uri)}
            >
              {pending.verification_uri.replace(/^https:\/\//, "")}
            </button>{" "}
            and enter the code. The code expires in about {Math.max(1, Math.round(pending.expires_in / 60))} minutes.
            This window waits for approval.
          </p>
          <p className="waiting">
            <i className="spinner" />
            Waiting for approval…
          </p>
        </div>
      ) : (
        <p className="sheet-text">
          Sign in with GitHub to authorize Codle on this device. A browser window opens with a one-time code from
          GitHub.
        </p>
      )}

      {!available ? (
        <p className="callout callout-warn">
          Secure storage is not available in this session, so GitHub sign-in is off. Enable a system keyring and
          restart Codle.
        </p>
      ) : null}
      {error ? <p className="callout callout-warn">{error}</p> : null}
      {message ? <p className="callout">{message}</p> : null}

      <div className="sheet-actions">
        {signedIn ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onSignOut} disabled={busy}>
            {busy ? "Working…" : "Sign out"}
          </button>
        ) : pending ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
            Cancel sign-in
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-signal btn-sm"
            onClick={onSignIn}
            disabled={busy || !available}
          >
            {busy ? "Starting GitHub sign-in…" : "Sign in with GitHub"}
          </button>
        )}
      </div>
    </Sheet>
  );
}

export function SettingsSheet({
  api,
  info,
  secretStatus,
  settings,
  onSecretChange,
  onSettingsChange,
  onClose,
}: {
  api: CodleApi;
  info: AppInfo | null;
  secretStatus: SecretStatus;
  settings: AppConfig;
  onSecretChange: (status: SecretStatus) => void;
  onSettingsChange: (settings: AppConfig) => void;
  onClose: () => void;
}) {
  const [keyInput, setKeyInput] = useState("");
  const [model, setModel] = useState(settings.xaiModel);
  const [busy, setBusy] = useState<"save" | "test" | "clear" | "model" | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "warn" | "plain"; text: string } | null>(null);

  async function saveKey() {
    if (busy) return;
    setBusy("save");
    setMessage(null);
    try {
      await api.saveKey(keyInput);
      setKeyInput("");
      onSecretChange(await api.secretStatus());
      setMessage({ tone: "ok", text: "Key stored with your operating system's secure storage." });
    } catch (error) {
      setMessage({ tone: "warn", text: messageOf(error) });
    } finally {
      setBusy(null);
    }
  }

  async function testKey() {
    if (busy) return;
    setBusy("test");
    setMessage(null);
    try {
      const tested = await api.testKey();
      setMessage(
        tested.ok
          ? { tone: "ok", text: `Grok connection works. ${tested.models?.length || 0} models reported.` }
          : { tone: "warn", text: `Grok test failed: ${tested.error || "unknown error"}` }
      );
    } catch (error) {
      setMessage({ tone: "warn", text: messageOf(error) });
    } finally {
      setBusy(null);
    }
  }

  async function clearKey() {
    if (busy) return;
    setBusy("clear");
    setMessage(null);
    try {
      await api.clearKey();
      onSecretChange(await api.secretStatus());
      setMessage({ tone: "plain", text: "Key removed from this computer." });
    } catch (error) {
      setMessage({ tone: "warn", text: messageOf(error) });
    } finally {
      setBusy(null);
    }
  }

  async function saveModel() {
    if (busy || !model.trim()) return;
    setBusy("model");
    setMessage(null);
    try {
      const saved = await api.saveSettings({ ...settings, xaiModel: model.trim() });
      onSettingsChange(saved);
      setModel(saved.xaiModel);
      setMessage({ tone: "ok", text: `Model saved: ${saved.xaiModel}.` });
    } catch (error) {
      setMessage({ tone: "warn", text: messageOf(error) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Sheet title="Settings" subtitle="Optional AI and app details." onClose={onClose}>
      <section className="setting-section">
        <div className="setting-head">
          <div>
            <h3>Grok explanations</h3>
            <p className="hint">
              Optional. Findings and safe fixes work without AI. Explanations use your own xAI key.
            </p>
          </div>
          <span className={secretStatus.hasKey ? "pill pill-ok" : "pill"}>
            {secretStatus.hasKey ? "Key saved" : "No key"}
          </span>
        </div>

        <div className="status-row">
          <span className={secretStatus.available ? "dot dot-ok" : "dot dot-bad"} />
          OS secure storage {secretStatus.available ? "available" : "unavailable"}
        </div>
        {!secretStatus.available ? (
          <p className="callout callout-warn">
            Secure storage is unavailable in this session, so Codle will not save a plaintext key. Enable a system
            keyring and restart Codle.
          </p>
        ) : null}

        <label className="field">
          <span>{secretStatus.hasKey ? "Replace key" : "API key"}</span>
          <input
            className="input"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={keyInput}
            placeholder="xai-…"
            onChange={(event) => setKeyInput(event.target.value)}
          />
        </label>
        <div className="row gap wrap">
          <button
            type="button"
            className="btn btn-signal btn-sm"
            onClick={() => void saveKey()}
            disabled={!secretStatus.available || busy !== null || !keyInput.trim()}
          >
            {busy === "save" ? "Saving…" : "Save key"}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void testKey()}
            disabled={!secretStatus.hasKey || busy !== null}
          >
            {busy === "test" ? "Testing…" : "Test key"}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void clearKey()}
            disabled={!secretStatus.hasKey || busy !== null}
          >
            {busy === "clear" ? "Removing…" : "Remove key"}
          </button>
        </div>

        <label className="field">
          <span>Model</span>
          <div className="row gap">
            <input
              className="input"
              value={model}
              spellCheck={false}
              onChange={(event) => setModel(event.target.value)}
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void saveModel()}
              disabled={busy !== null || !model.trim() || model.trim() === settings.xaiModel}
            >
              {busy === "model" ? "Saving…" : "Save"}
            </button>
          </div>
        </label>

        {message ? (
          <p
            className={cx(
              "callout",
              message.tone === "warn" && "callout-warn",
              message.tone === "ok" && "callout-ok"
            )}
          >
            {message.text}
          </p>
        ) : null}
      </section>

      <section className="setting-section">
        <h3>About</h3>
        <dl className="about-list">
          <div>
            <dt>Version</dt>
            <dd>{info?.version || "0.1.0"}</dd>
          </div>
          <div>
            <dt>Platform</dt>
            <dd>{info?.platform || "—"}</dd>
          </div>
          <div>
            <dt>Engine</dt>
            <dd>Local · runs on this computer</dd>
          </div>
        </dl>
        <p className="hint">
          Analysis runs on this computer. Only a Grok explanation that you ask for sends the finding&apos;s title,
          message and suggested fix to xAI. Codle never starts at login and never changes a file without your
          confirmation.
        </p>
      </section>
    </Sheet>
  );
}
