import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { AppConfig, ExtensionInfo, FileScanResult, ScanProgress } from "@codle/core";
import appIcon from "./assets/app-icon.png";
import type { AppInfo, EditorApp, GithubPending, GithubStatus, SavedMap, SecretStatus } from "./types";
import {
  basenameOf,
  dirOf,
  filesWithFindings,
  IconAlert,
  IconClose,
  IconGear,
  IconMinus,
  IconPlus,
  joinPath,
  messageOf,
  summarizeProject,
  type ProjectSummary,
} from "./ui";
import { Welcome } from "./onboarding/Welcome";
import { Scanning } from "./onboarding/Scanning";
import { CleanFolder, Tour, type Capabilities } from "./onboarding/Tour";
import { ExtensionsSheet, GitHubSheet, ProjectSheet, SettingsSheet } from "./onboarding/Sheets";

const EMPTY_PROGRESS: ScanProgress = { scanned: 0, total: 0, file: "", findings: 0 };
const MIN_SCAN_MS = 900;
const DEFAULT_SETTINGS: AppConfig = { backendUrl: "https://codle-snowy.vercel.app", xaiModel: "grok-4" };

const LANGUAGE_BY_EXT: Record<string, string> = {
  py: "python",
  js: "javascript",
  jsx: "javascriptreact",
  ts: "typescript",
  tsx: "typescriptreact",
  css: "css",
  scss: "scss",
  less: "less",
  html: "html",
  htm: "html",
  json: "json",
};

type Phase =
  | { kind: "welcome" }
  | { kind: "scanning"; target: "file" | "folder"; name: string; detail: string; language?: string }
  | { kind: "tour" }
  | { kind: "error"; title: string; message: string; retry: "file" | "folder"; detail?: string };

type SheetKind = "project" | "extensions" | "github" | "settings" | null;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function languageFromName(name: string): string | undefined {
  const ext = name.toLowerCase().split(".").pop() || "";
  return LANGUAGE_BY_EXT[ext];
}

function TitleBar({
  platform,
  sheetOpen,
  onOpenSettings,
}: {
  platform: string;
  sheetOpen: boolean;
  onOpenSettings: () => void;
}) {
  const isMac = platform === "darwin";
  return (
    <header
      className="titlebar"
      onDoubleClick={isMac ? undefined : () => void window.codle?.toggleMaximizeWindow()}
    >
      <div className="titlebar-side">
        {isMac ? null : (
          <div className="traffic" role="group" aria-label="Window controls">
            <button
              type="button"
              className="tl tl-close"
              aria-label="Close window"
              onClick={() => void window.codle?.closeWindow()}
            >
              <IconClose size={8} />
            </button>
            <button
              type="button"
              className="tl tl-min"
              aria-label="Minimize window"
              onClick={() => void window.codle?.minimizeWindow()}
            >
              <IconMinus size={8} />
            </button>
            <button
              type="button"
              className="tl tl-max"
              aria-label="Maximize window"
              onClick={() => void window.codle?.toggleMaximizeWindow()}
            >
              <IconPlus size={8} />
            </button>
          </div>
        )}
      </div>
      <div className="titlebar-title">Codle</div>
      <div className="titlebar-side titlebar-side-right">
        <button
          type="button"
          className={sheetOpen ? "icon-btn active" : "icon-btn"}
          aria-label="Settings"
          title="Settings"
          onClick={onOpenSettings}
        >
          <IconGear size={16} />
        </button>
      </div>
    </header>
  );
}

function ErrorView({
  phase,
  onRetry,
  onBack,
}: {
  phase: Extract<Phase, { kind: "error" }>;
  onRetry: () => void;
  onBack: () => void;
}) {
  return (
    <section className="error-view" aria-labelledby="error-title">
      <div className="error-card">
        <span className="error-orb">
          <IconAlert size={20} />
        </span>
        <p className="eyebrow">
          <i className="pulse pulse-warn" />
          Check stopped
        </p>
        <h1 id="error-title">{phase.title}</h1>
        <p className="error-message">{phase.message}</p>
        {phase.detail ? <p className="mono hint">{phase.detail}</p> : null}
        <div className="error-actions">
          <button type="button" className="btn btn-signal" onClick={onRetry}>
            {phase.retry === "file" ? "Choose another file" : "Choose another folder"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onBack}>
            Back
          </button>
        </div>
      </div>
    </section>
  );
}

export function App() {
  const api = window.codle;
  const platform = api?.platform ?? "other";
  const shortcut = platform === "darwin" ? "⌘O" : "Ctrl O";

  const [info, setInfo] = useState<AppInfo | null>(null);
  const [settings, setSettings] = useState<AppConfig>(DEFAULT_SETTINGS);
  const [secretStatus, setSecretStatus] = useState<SecretStatus>({ available: false, hasKey: false });
  const [engine, setEngine] = useState<"starting" | "ready" | "down">("starting");
  const [phase, setPhase] = useState<Phase>({ kind: "welcome" });
  const [result, setResult] = useState<FileScanResult | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [progress, setProgress] = useState<ScanProgress>(EMPTY_PROGRESS);
  const [projectScanning, setProjectScanning] = useState(false);
  const [mapOpening, setMapOpening] = useState(false);
  const [savedMaps, setSavedMaps] = useState<SavedMap[] | null>(null);
  const [savedMapsError, setSavedMapsError] = useState<string | null>(null);
  const [openingSavedId, setOpeningSavedId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [picking, setPicking] = useState(false);
  const [session, setSession] = useState(0);
  const [extensions, setExtensions] = useState<ExtensionInfo[] | null>(null);
  const [extensionsLoading, setExtensionsLoading] = useState(false);
  const [extensionsError, setExtensionsError] = useState<string | null>(null);
  const [editors, setEditors] = useState<EditorApp[] | null>(null);
  const [github, setGithub] = useState<GithubStatus | null>(null);
  const [githubPending, setGithubPending] = useState<GithubPending | null>(null);
  const [githubBusy, setGithubBusy] = useState(false);
  const [githubError, setGithubError] = useState<string | null>(null);
  const [githubMessage, setGithubMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current) {
      window.clearTimeout(toastTimer.current);
    }
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  }, []);

  const loadSavedMaps = useCallback(async () => {
    if (!api) return;
    try {
      const maps = await api.savedMaps();
      setSavedMaps(maps);
      setSavedMapsError(null);
    } catch (error) {
      setSavedMapsError(messageOf(error));
    }
  }, [api]);

  useEffect(() => {
    if (!api) return;
    void loadSavedMaps();
    // Refresh when the map window closes, and when the user returns to this
    // window after editing a map. The map window close covers a deleted map.
    const onFocus = () => void loadSavedMaps();
    window.addEventListener("focus", onFocus);
    const offMapsChanged = api.onMapsChanged(() => void loadSavedMaps());
    return () => {
      window.removeEventListener("focus", onFocus);
      offMapsChanged();
    };
  }, [api, loadSavedMaps]);

  useEffect(() => {
    if (!api) return;
    let cancelled = false;
    void (async () => {
      try {
        const [appInfo, config, status] = await Promise.all([
          api.appInfo(),
          api.getSettings(),
          api.secretStatus(),
        ]);
        if (!cancelled) {
          setInfo(appInfo);
          setSettings(config);
          setSecretStatus(status);
        }
      } catch (error) {
        if (!cancelled) showToast(messageOf(error));
      }
    })();
    void api
      .engineHealth()
      .then((ok) => {
        if (!cancelled) setEngine(ok ? "ready" : "down");
      })
      .catch(() => {
        if (!cancelled) setEngine("down");
      });
    void api
      .githubStatus()
      .then((status) => {
        if (!cancelled) setGithub(status);
      })
      .catch(() => undefined);
    void api
      .editors()
      .then((found) => {
        if (!cancelled) setEditors(found);
      })
      .catch(() => {
        if (!cancelled) setEditors([]);
      });
    const offProgress = api.onScanProgress((next) => setProgress(next));
    const offGithub = api.onGithubPending((next) => setGithubPending(next));
    return () => {
      cancelled = true;
      offProgress();
      offGithub();
    };
  }, [api, showToast]);

  async function runFileScan(filePath: string, options: { project?: ProjectSummary | null } = {}) {
    if (!api) return;
    const name = basenameOf(filePath);
    const detail = dirOf(filePath);
    setSheet(null);
    setResult(null);
    setSelectedId(null);
    setProject(options.project ?? null);
    setProgress(EMPTY_PROGRESS);
    setPhase({ kind: "scanning", target: "file", name, detail, language: languageFromName(name) });
    const startedAt = Date.now();
    try {
      const scanned = await api.scanFile(filePath);
      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_SCAN_MS) {
        await wait(MIN_SCAN_MS - elapsed);
      }
      setSession((value) => value + 1);
      setResult(scanned);
      setSelectedId(scanned.findings[0]?.id ?? null);
      setPhase({ kind: "tour" });
    } catch (error) {
      setPhase({
        kind: "error",
        title: `Could not check ${name}`,
        message: messageOf(error),
        retry: "file",
        detail: detail || undefined,
      });
    }
  }

  async function pickFile() {
    if (!api || picking || phase.kind === "scanning") return;
    setPicking(true);
    try {
      const chosen = await api.chooseFile();
      if (chosen) {
        await runFileScan(chosen, { project: null });
      }
    } catch (error) {
      showToast(messageOf(error));
    } finally {
      setPicking(false);
    }
  }

  async function runFolderFromWelcome(root: string) {
    if (!api) return;
    setSheet(null);
    setResult(null);
    setSelectedId(null);
    setProject(null);
    setProgress(EMPTY_PROGRESS);
    setPhase({ kind: "scanning", target: "folder", name: basenameOf(root), detail: dirOf(root) || root });
    const startedAt = Date.now();
    try {
      const scanned = await api.scanFolder(root);
      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_SCAN_MS) {
        await wait(MIN_SCAN_MS - elapsed);
      }
      const summary = summarizeProject(scanned);
      if (scanned.findings.length === 0) {
        setProject(summary);
        setResult(null);
        setSelectedId(null);
        setPhase({ kind: "tour" });
        return;
      }
      // Open the file with the most findings so the tour starts on real code.
      let lastError: unknown = null;
      for (const group of filesWithFindings(scanned.findings)) {
        try {
          const fileResult = await api.scanFile(joinPath(root, group.file));
          setSession((value) => value + 1);
          setProject(summary);
          setResult(fileResult);
          setSelectedId(fileResult.findings[0]?.id ?? null);
          setPhase({ kind: "tour" });
          return;
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError ?? new Error("No file in this folder could be opened.");
    } catch (error) {
      setPhase({
        kind: "error",
        title: `Could not scan ${basenameOf(root)}`,
        message: messageOf(error),
        retry: "folder",
        detail: root,
      });
    }
  }

  async function pickFolder() {
    if (!api || picking || phase.kind === "scanning") return;
    setPicking(true);
    try {
      const chosen = await api.chooseFolder();
      if (chosen) {
        await runFolderFromWelcome(chosen);
      }
    } catch (error) {
      showToast(messageOf(error));
    } finally {
      setPicking(false);
    }
  }

  async function scanProjectFromTour() {
    if (!api || !result || projectScanning) return;
    setProjectScanning(true);
    setProgress(EMPTY_PROGRESS);
    try {
      const scanned = await api.scanFolder(result.root);
      setProject(summarizeProject(scanned));
      setSheet("project");
    } catch (error) {
      const message = messageOf(error);
      if (!/cancel/i.test(message)) {
        showToast(message);
      }
    } finally {
      setProjectScanning(false);
    }
  }

  async function openVisualMap() {
    if (!api || !project || mapOpening) return;
    setMapOpening(true);
    try {
      await api.openMap(project.root);
      void loadSavedMaps();
    } catch (error) {
      showToast(messageOf(error));
    } finally {
      setMapOpening(false);
    }
  }

  async function openSavedMap(workspaceId: string) {
    if (!api || openingSavedId) return;
    setOpeningSavedId(workspaceId);
    try {
      await api.openSavedMap(workspaceId);
    } catch (error) {
      showToast(messageOf(error));
      void loadSavedMaps();
    } finally {
      setOpeningSavedId(null);
    }
  }

  async function inspectExtensions() {
    if (!api || extensionsLoading) return;
    setExtensionsLoading(true);
    setExtensionsError(null);
    try {
      const found = await api.extensions();
      setExtensions(found);
      setSheet("extensions");
    } catch (error) {
      setExtensionsError(messageOf(error));
      setSheet("extensions");
    } finally {
      setExtensionsLoading(false);
    }
  }

  async function openProjectFile(relative: string) {
    if (!project) return;
    await runFileScan(joinPath(project.root, relative), { project });
  }

  function handleResultChange(next: FileScanResult) {
    setResult(next);
    setSelectedId((current) => {
      if (current && next.findings.some((finding) => finding.id === current)) {
        return current;
      }
      return next.findings[0]?.id ?? null;
    });
  }

  function closeSheet() {
    if (sheet === "github" && githubBusy) {
      void api?.githubCancel();
      setGithubPending(null);
    }
    setSheet(null);
  }

  async function signInGithub() {
    if (!api || githubBusy) return;
    setGithubBusy(true);
    setGithubError(null);
    setGithubMessage(null);
    setGithubPending(null);
    try {
      const response = await api.githubLogin();
      if (response.signedIn) {
        setGithub({ available: true, signedIn: true, user: response.user || null });
        setGithubMessage(
          `Signed in as ${response.user?.login || response.user?.name || "your GitHub account"}.`
        );
      } else if (response.cancelled) {
        setGithubMessage("GitHub sign-in was cancelled.");
      }
    } catch (error) {
      setGithubError(messageOf(error));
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
    } catch (error) {
      setGithubError(messageOf(error));
    } finally {
      setGithubBusy(false);
    }
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const modifier = event.metaKey || event.ctrlKey;
      if (modifier && event.key.toLowerCase() === "o") {
        if (sheet) return;
        event.preventDefault();
        void pickFile();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!api) {
    return (
      <div className="standalone">
        <img src={appIcon} alt="" width={76} height={76} />
        <h1>Codle desktop</h1>
        <p>
          This window runs inside the Codle desktop application. Start the installed app, or run{" "}
          <code>npm run dev</code> in the <code>desktop</code> folder.
        </p>
      </div>
    );
  }

  const capabilities: Capabilities = {
    project,
    projectScanning,
    progress,
    onScanProject: () => void scanProjectFromTour(),
    onCancelProject: () => void api.cancelScan(),
    onOpenProject: () => setSheet("project"),
    extensionsCount: extensions ? extensions.length : null,
    extensionsLoading,
    onInspectExtensions: () => void inspectExtensions(),
    onOpenExtensions: () => setSheet("extensions"),
    github,
    onOpenGithub: () => {
      setGithubError(null);
      setGithubMessage(null);
      setSheet("github");
    },
    mapOpening,
    onOpenMap: () => void openVisualMap(),
  };

  let content: ReactNode = null;
  if (phase.kind === "welcome") {
    content = (
      <Welcome
        version={info?.version ?? "0.1.0"}
        shortcut={shortcut}
        engine={engine}
        busy={picking}
        onOpenFile={() => void pickFile()}
        onOpenFolder={() => void pickFolder()}
        savedMaps={savedMaps}
        savedMapsError={savedMapsError}
        openingMapId={openingSavedId}
        onOpenSavedMap={(workspaceId) => void openSavedMap(workspaceId)}
        onRetryMaps={() => void loadSavedMaps()}
      />
    );
  } else if (phase.kind === "scanning") {
    content = (
      <Scanning
        target={phase}
        progress={progress}
        onCancel={phase.target === "folder" ? () => void api.cancelScan() : undefined}
      />
    );
  } else if (phase.kind === "error") {
    content = (
      <ErrorView
        phase={phase}
        onRetry={() => void (phase.retry === "file" ? pickFile() : pickFolder())}
        onBack={() => setPhase({ kind: "welcome" })}
      />
    );
  } else if (result) {
    content = (
      <Tour
        key={session}
        api={api}
        result={result}
        selectedId={selectedId}
        onSelect={(finding) => setSelectedId(finding.id)}
        onResultChange={handleResultChange}
        onOpenFile={() => void pickFile()}
        capabilities={capabilities}
        editors={editors}
        secretStatus={secretStatus}
        onOpenSettings={() => setSheet("settings")}
        shortcut={shortcut}
      />
    );
  } else if (project) {
    content = (
      <CleanFolder
        project={project}
        onOpenFile={() => void pickFile()}
        onOpenFolder={() => void pickFolder()}
        capabilities={capabilities}
      />
    );
  }

  return (
    <div className="app" data-platform={platform}>
      <TitleBar platform={platform} sheetOpen={sheet !== null} onOpenSettings={() => setSheet("settings")} />
      <main className="stage">{content}</main>

      {sheet === "project" && project ? (
        <ProjectSheet
          project={project}
          onClose={closeSheet}
          onOpenFile={(relative) => void openProjectFile(relative)}
        />
      ) : null}

      {sheet === "extensions" ? (
        <ExtensionsSheet
          extensions={extensions ?? []}
          loading={extensionsLoading}
          error={extensionsError}
          onClose={closeSheet}
          onRefresh={() => void inspectExtensions()}
          onOpenExternal={(url) => void api.openExternal(url)}
        />
      ) : null}

      {sheet === "github" ? (
        <GitHubSheet
          status={github}
          pending={githubPending}
          busy={githubBusy}
          error={githubError}
          message={githubMessage}
          onClose={closeSheet}
          onSignIn={() => void signInGithub()}
          onCancel={() => void cancelGithubSignIn()}
          onSignOut={() => void signOutGithub()}
          onOpenExternal={(url) => void api.openExternal(url)}
        />
      ) : null}

      {sheet === "settings" ? (
        <SettingsSheet
          api={api}
          info={info}
          secretStatus={secretStatus}
          settings={settings}
          onSecretChange={setSecretStatus}
          onSettingsChange={setSettings}
          onClose={closeSheet}
        />
      ) : null}

      {toast ? (
        <div className="toast" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
