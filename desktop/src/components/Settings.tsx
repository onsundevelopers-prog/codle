import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  FolderOpen,
  HardDrive,
  KeyRound,
  Laptop,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from "lucide-react";

import type { Bootstrap, SettingsPatch } from "../../shared/types";
import { providerLabel, relativeTime, shorten, unconnectedWorkspaces } from "../format";
import { Button, Card, Notice, Toggle } from "../ui";
import { PageHead } from "./Shell";

type TestResult = { ok: boolean; provider: string; model: string; error: string };

export function Settings({
  bootstrap,
  busy,
  onSaveSettings,
  onSetApiKey,
  onTestAI,
  onDetect,
  onLocate,
  onAddWorkspace,
  onOpenData,
  onCheckUpdates,
  onRemoveAll,
  onOpenExternal,
}: {
  bootstrap: Bootstrap;
  busy: string | null;
  onSaveSettings: (patch: SettingsPatch) => Promise<boolean>;
  onSetApiKey: (key: string) => Promise<void>;
  onTestAI: () => Promise<TestResult | null>;
  onDetect: () => Promise<void>;
  onLocate: () => Promise<void>;
  onAddWorkspace: (folder: string) => Promise<void>;
  onOpenData: () => Promise<void>;
  onCheckUpdates: () => Promise<void>;
  onRemoveAll: () => Promise<void>;
  onOpenExternal: (url: string) => Promise<void>;
}) {
  const [provider, setProvider] = useState(bootstrap.settings.ai.provider);
  const [model, setModel] = useState(bootstrap.settings.ai.model);
  const [baseUrl, setBaseUrl] = useState(bootstrap.settings.ai.baseUrl);
  const [apiKey, setApiKey] = useState("");
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  useEffect(() => {
    setProvider(bootstrap.settings.ai.provider);
    setModel(bootstrap.settings.ai.model);
    setBaseUrl(bootstrap.settings.ai.baseUrl);
  }, [
    bootstrap.settings.ai.provider,
    bootstrap.settings.ai.model,
    bootstrap.settings.ai.baseUrl,
  ]);

  useEffect(() => {
    setTestResult(null);
  }, [provider, model, baseUrl]);

  const workspaces = unconnectedWorkspaces(
    bootstrap.projects,
    bootstrap.vscodeStatus.workspaces,
  );

  async function saveAndTest() {
    const saved = await onSaveSettings({
      ai: { provider, model: model.trim(), baseUrl: baseUrl.trim() },
    });
    if (!saved) return;
    const result = await onTestAI();
    if (result) setTestResult(result);
  }

  return (
    <div className="page settings-page">
      <PageHead
        eyebrow="Local configuration"
        title="Settings"
        detail="Provider, editor bridge, background behavior and privacy. Changes are stored on this computer."
      />

      <Card title="AI provider" eyebrow="Used by the assistant" className="settings-card">
        <div className="settings-grid">
          <label className="field">
            <span>Provider</span>
            <select
              value={provider}
              onChange={(event) => setProvider(event.target.value as typeof provider)}
            >
              <option value="local">Local model (OpenAI-compatible)</option>
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI</option>
            </select>
          </label>
          <label className="field">
            <span>Model</span>
            <input
              value={model}
              onChange={(event) => setModel(event.target.value)}
              placeholder={provider === "local" ? "Leave blank for the first local model" : "gpt-4o-mini"}
              list="local-models"
            />
            <datalist id="local-models">
              {bootstrap.ai.localModels.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </label>
          {provider === "local" && (
            <label className="field field--wide">
              <span>Local base URL</span>
              <input
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                placeholder="http://127.0.0.1:11434/v1"
              />
              <small>
                Loopback only. Ollama serves this URL at /v1; Codle also works with other
                OpenAI-compatible servers.
              </small>
            </label>
          )}
        </div>

        <div className="provider-status">
          <div>
            <span className={`status-dot status-dot--${bootstrap.ai.configured ? "ok" : "warn"}`} />
            <strong>
              {bootstrap.ai.configured
                ? `${providerLabel(bootstrap.ai.provider)} ready`
                : providerLabel(bootstrap.ai.provider)}
            </strong>
            <small>{bootstrap.ai.error || bootstrap.ai.model || "No model selected"}</small>
          </div>
          <div className="button-row">
            <Button
              onClick={() => void saveAndTest()}
              loading={busy === "settings" || busy === "test"}
            >
              Save & test
            </Button>
          </div>
        </div>

        {provider !== "local" && (
          <div className="key-block">
            <div className="key-head">
              <KeyRound size={15} />
              <div>
                <strong>API key</strong>
                <p>
                  {bootstrap.settings.ai.hasKey
                    ? "A key is saved with your system secure storage."
                    : "No key saved for this provider."}{" "}
                  The key is passed to the local core and never returned to this window.
                </p>
              </div>
            </div>
            <div className="key-form">
              <input
                type="password"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={bootstrap.settings.ai.hasKey ? "Enter a new key to replace it" : "Paste the provider API key"}
                autoComplete="off"
              />
              <Button
                onClick={async () => {
                  await onSetApiKey(apiKey);
                  setApiKey("");
                }}
                loading={busy === "key"}
                disabled={!apiKey.trim() && !bootstrap.settings.ai.hasKey}
              >
                Save key
              </Button>
              {bootstrap.settings.ai.hasKey && (
                <Button
                  variant="ghost"
                  onClick={async () => {
                    await onSetApiKey("");
                    setApiKey("");
                  }}
                >
                  Clear key
                </Button>
              )}
            </div>
          </div>
        )}

        {provider === "local" && (
          <div className="local-model-status">
            <HardDrive size={15} />
            <div>
              <strong>
                {bootstrap.ai.localReachable
                  ? `${bootstrap.ai.localModels.length} local model${bootstrap.ai.localModels.length === 1 ? "" : "s"} reachable`
                  : "No local model answered"}
              </strong>
              <p>
                {bootstrap.ai.localReachable
                  ? bootstrap.ai.localModels.slice(0, 5).join(", ")
                  : `Start a server at ${bootstrap.settings.ai.baseUrl} (for example: ollama serve), then save or test.`}
              </p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              icon={<ArrowUpRight size={13} />}
              onClick={() => void onOpenExternal("https://ollama.com/download")}
            >
              Ollama
            </Button>
          </div>
        )}

        {testResult && (
          <Notice tone={testResult.ok ? "info" : "danger"}>
            <strong>{testResult.ok ? "Provider answered." : "Provider test failed."}</strong>{" "}
            {testResult.ok
              ? `${testResult.provider} / ${testResult.model}`
              : testResult.error}
          </Notice>
        )}
        <Notice tone="warn">
          When you press Send in the assistant, the selected file, the project summary and
          the diagnostics you include are sent to this provider. Local mode keeps the
          request on this computer.
        </Notice>
      </Card>

      <div className="split-grid">
        <Card title="VS Code bridge" eyebrow="Extension-free">
          <div className="integration-row">
            <span className={`status-orb ${bootstrap.vscode.found ? "is-ok" : "is-warn"}`}>
              <Laptop size={16} />
            </span>
            <div>
              <strong>
                {bootstrap.vscode.found
                  ? `${bootstrap.vscode.label} ${bootstrap.vscode.version ?? ""}`
                  : "Not detected"}
              </strong>
              <p title={bootstrap.vscode.path ?? undefined}>
                {bootstrap.vscode.path
                  ? shorten(bootstrap.vscode.path, 58)
                  : bootstrap.vscode.error || "Install VS Code or locate its executable."}
              </p>
            </div>
          </div>
          <div className="button-row">
            <Button
              size="sm"
              icon={<RefreshCw size={13} />}
              onClick={() => void onDetect()}
              loading={busy === "detect"}
            >
              Detect again
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<FolderOpen size={13} />}
              onClick={() => void onLocate()}
              loading={busy === "locate"}
            >
              Locate executable
            </Button>
          </div>
          <p className="fine">
            Codle uses the supported VS Code CLI: <code>--status</code> to see open
            workspaces and <code>--goto</code> to open a file at a line. VS Code does not
            expose the Problems panel,
            cursor, selection or unsaved buffer to a separate application without an
            extension. Codle shows its own diagnostics instead and never simulates editor
            activity.
          </p>
          {workspaces.length > 0 && (
            <div className="workspace-list workspace-list--compact">
              {workspaces.map((workspace) => (
                <div key={workspace.folder} className="workspace-row">
                  <div>
                    <strong>{workspace.title || workspace.folder.split(/[\\/]/).pop()}</strong>
                    <p>{shorten(workspace.folder, 48)}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void onAddWorkspace(workspace.folder)}
                  >
                    Connect
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Background" eyebrow="Tray and startup">
          <Toggle
            checked={bootstrap.settings.backgroundMonitoring}
            onChange={(next) => void onSaveSettings({ backgroundMonitoring: next })}
            label="Keep monitoring when the window closes"
            detail="Codle stays in the system tray, watches connected folders, and updates diagnostics."
          />
          <Toggle
            checked={bootstrap.settings.launchAtStartup}
            onChange={(next) => void onSaveSettings({ launchAtStartup: next })}
            label="Launch Codle when Windows starts"
            detail="Starts hidden in the tray. Applies to Windows and macOS."
            disabled={bootstrap.platform === "linux"}
          />
          <Toggle
            checked={bootstrap.settings.autoUpdate}
            onChange={(next) => void onSaveSettings({ autoUpdate: next })}
            label="Automatic updates"
            detail="Checks GitHub releases in the installed app and asks before restarting."
          />
          <div className="background-note">
            <Terminal size={14} />
            <p>
              The background process is part of the desktop app, not a separate Windows
              service. Quit from the tray to stop monitoring and the local core. Uninstall
              removes the app, data folder, backups and startup entry.
            </p>
          </div>
        </Card>
      </div>

      <div className="split-grid">
        <Card title="Privacy and access" eyebrow="Your machine, your code">
          <div className="privacy-row">
            <ShieldCheck size={15} />
            <p>
              Project scanning, file watching, TypeScript diagnostics, Python syntax checks
              and Codle rules run on this computer. API keys use your system secure storage.
            </p>
          </div>
          <div className="privacy-row">
            <ShieldCheck size={15} />
            <p>
              Codle reads and writes only inside {bootstrap.projects.length} authorized
              project folder{bootstrap.projects.length === 1 ? "" : "s"}. Removing a project
              revokes that access.
            </p>
          </div>
          <div className="button-row">
            <Button icon={<FolderOpen size={14} />} onClick={() => void onOpenData()}>
              Open data folder
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (
                  window.confirm(
                    "Remove every connected project? Codle will lose access to all folders. Files are not deleted.",
                  )
                ) {
                  void onRemoveAll();
                }
              }}
              disabled={bootstrap.projects.length === 0}
            >
              Remove all projects
            </Button>
          </div>
          <p className="fine">
            Local core log: <code>{bootstrap.core.logPath}</code>. Backups live in the data
            folder under <code>backups</code>.
          </p>
        </Card>

        <Card title="About" eyebrow="Desktop build">
          <div className="about-grid">
            <div>
              <span>Version</span>
              <strong>{bootstrap.appVersion}</strong>
            </div>
            <div>
              <span>Platform</span>
              <strong>{bootstrap.platform}</strong>
            </div>
            <div>
              <span>Core</span>
              <strong>{bootstrap.core.state}</strong>
            </div>
            <div>
              <span>Projects</span>
              <strong>{bootstrap.projects.length}</strong>
            </div>
          </div>
          {bootstrap.core.error && <Notice tone="danger">{bootstrap.core.error}</Notice>}
          <div className="button-row">
            <Button
              size="sm"
              icon={<RefreshCw size={13} />}
              onClick={async () => {
                await onCheckUpdates();
              }}
            >
              Check for updates
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void onOpenExternal("https://github.com/onsundevelopers-prog/codle")}
              icon={<ArrowUpRight size={13} />}
            >
              Source on GitHub
            </Button>
          </div>
          <p className="fine">
            Last project scan:{" "}
            {relativeTime(
              bootstrap.projects.find((project) => project.id === bootstrap.activeProjectId)
                ?.lastScanAt ?? null,
            )}
            . Codle does not upload a project unless you send a specific file to a cloud AI
            provider.
          </p>
        </Card>
      </div>
    </div>
  );
}
