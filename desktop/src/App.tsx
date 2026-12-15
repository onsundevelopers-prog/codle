import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";

import type {
  AppPage,
  AssistantAnswer,
  AssistantAskRequest,
  Bootstrap,
  ChangeRecord,
  Diagnostic,
  ProjectCheckResult,
  ProjectRecord,
  ScanProgress,
  SettingsPatch,
} from "../shared/types";
import { Assistant } from "./components/Assistant";
import { Changes } from "./components/Changes";
import { Diagnostics } from "./components/Diagnostics";
import { Intelligence } from "./components/Intelligence";
import { Onboarding } from "./components/Onboarding";
import { Overview } from "./components/Overview";
import { Projects } from "./components/Projects";
import { Settings } from "./components/Settings";
import { BrandMark, Sidebar, Topbar } from "./components/Shell";
import { SidePanel } from "./components/SidePanel";
import { Toast } from "./ui";

const PAGES: AppPage[] = [
  "overview",
  "projects",
  "intelligence",
  "diagnostics",
  "assistant",
  "changes",
  "settings",
];

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "The action failed.";
}

function initialPage(): AppPage {
  const value = new URLSearchParams(window.location.search).get("page");
  return PAGES.includes(value as AppPage) ? (value as AppPage) : "overview";
}

export default function App() {
  const sideMode = new URLSearchParams(window.location.search).get("mode") === "side";
  return sideMode ? <SidePanel /> : <FullApp />;
}

function FullApp() {
  const [bootstrap, setBootstrap] = useState<Bootstrap | null>(null);
  const [page, setPage] = useState<AppPage>(initialPage);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5200);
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
        if (active) setProgress(next);
      }),
      window.codle.onToast((message) => {
        if (active) showToast(message);
      }),
      window.codle.onNavigate((next) => {
        if (active) setPage(next);
      }),
    ];
    return () => {
      active = false;
      for (const unsubscribe of unsubs) unsubscribe();
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [showToast]);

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

  if (!bootstrap) {
    return (
      <div className="loading-screen">
        <BrandMark />
        <h1>Codle</h1>
        <p>
          <LoaderCircle size={14} className="spin" /> Starting local core
        </p>
      </div>
    );
  }

  const active = bootstrap.projects.find((item) => item.id === bootstrap.activeProjectId);
  const firstRun = bootstrap.projects.length === 0;

  async function handleChooseProject() {
    const project = await action("add", () => window.codle.chooseProject());
    if (project) {
      setPage("overview");
      showToast(`${project.name} connected. Codle is scanning it now.`);
    }
  }

  async function handleAddWorkspace(folder: string) {
    const project = await action("add", () => window.codle.addProject(folder));
    if (project) {
      setPage("overview");
      showToast(`${project.name} connected from VS Code.`);
    }
  }

  async function handleScan(project?: ProjectRecord | null) {
    const target = project ?? active;
    if (!target) return;
    setBusy("scan");
    setProgress({ projectId: target.id, phase: "scanning", message: "Reading project" });
    try {
      await window.codle.scanProject(target.id);
      await refresh();
      setPage(target.id === bootstrap?.activeProjectId ? page : "overview");
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      setBusy(null);
      setTimeout(() => setProgress(null), 1600);
    }
  }

  async function handleSelectProject(id: string) {
    await action("select", () => window.codle.setActiveProject(id));
  }

  async function handleRemoveProject(project: ProjectRecord) {
    const result = await action("remove", () => window.codle.removeProject(project.id));
    if (result !== null) showToast(`${project.name} disconnected.`);
  }

  async function handleMonitor(project: ProjectRecord, monitor: boolean) {
    await action("monitor", () => window.codle.setProjectMonitor(project.id, monitor));
  }

  async function handleOpenVSCode(project?: ProjectRecord | null) {
    const target = project ?? active;
    if (!target) return;
    const result = await action("vscode", () =>
      window.codle.openProjectInVSCode(target.id),
    );
    if (result !== null) showToast(`Opened ${target.name} in VS Code.`);
  }

  async function handleOpenDiagnostic(diagnostic?: Diagnostic) {
    if (!diagnostic) return;
    const result = await action("open", () => window.codle.openDiagnostic(diagnostic.id));
    if (result !== null) {
      showToast(`Opened ${diagnostic.file}:${diagnostic.line} in VS Code.`);
    }
  }

  async function handlePrepareFix(diagnostic: Diagnostic) {
    const change = await action(`fix:${diagnostic.id}`, () =>
      window.codle.prepareFix(diagnostic.id),
    );
    if (change) {
      setPage("changes");
      showToast("Diff ready. Review it before applying.");
    }
  }

  async function handleApply(change: ChangeRecord): Promise<ChangeRecord | null> {
    const result = await action("apply", () => window.codle.applyChange(change.id));
    if (!result) return null;
    if (result.status === "applied") {
      showToast("Change applied and verified. A backup was saved.");
    } else if (result.status === "failed") {
      showToast(`Verification failed and the backup was restored: ${result.error}`);
    }
    return result;
  }

  async function handleReject(change: ChangeRecord) {
    const result = await action("reject", () => window.codle.rejectChange(change.id));
    if (result !== null) showToast("Change rejected. No files were written.");
  }

  async function handleRollback(change: ChangeRecord) {
    const result = await action("rollback", () => window.codle.rollbackChange(change.id));
    if (result) showToast("Change rolled back. The backup was restored.");
  }

  async function handleRunCheck(script: string): Promise<ProjectCheckResult | null> {
    if (!active) return null;
    return action("check", () => window.codle.runProjectCheck(active.id, script));
  }

  async function handleAsk(request: AssistantAskRequest): Promise<AssistantAnswer | null> {
    return action("assistant", () => window.codle.askAssistant(request));
  }

  async function handleSaveSettings(patch: SettingsPatch): Promise<boolean> {
    const result = await action("settings", () => window.codle.saveSettings(patch));
    return result !== null;
  }

  async function handleSetApiKey(key: string) {
    const result = await action("key", () => window.codle.setApiKey(key));
    if (result !== null) {
      showToast(key ? "API key saved and the local core restarted." : "API key removed.");
    }
  }

  async function handleTestAI() {
    return action("test", () => window.codle.testAI());
  }

  async function handleDetect() {
    const info = await action("detect", () => window.codle.detectVSCode());
    if (!info) return;
    if (info.found) showToast(`Found ${info.label} ${info.version ?? ""}.`);
    else showToast("VS Code was not found. Use Locate executable to set its path.");
  }

  async function handleLocate() {
    const info = await action("locate", () => window.codle.locateVSCode());
    if (info) showToast(`Using ${info.label} at ${info.path}.`);
  }

  async function handleOpenData() {
    await action("data", () => window.codle.openDataFolder());
  }

  async function handleCheckUpdates() {
    const message = await action("updates", () => window.codle.checkForUpdates());
    if (message) showToast(message);
  }

  async function handleRemoveAll() {
    let failed = false;
    for (const project of bootstrap?.projects ?? []) {
      try {
        await window.codle.removeProject(project.id);
      } catch (error) {
        failed = true;
        showToast(errorMessage(error));
      }
    }
    await refresh();
    setPage("overview");
    if (!failed) showToast("All project access was revoked. Files were not deleted.");
  }

  async function handleOpenExternal(url: string) {
    try {
      await window.codle.openExternal(url);
    } catch (error) {
      showToast(errorMessage(error));
    }
  }

  if (firstRun) {
    return (
      <>
        <Onboarding
          bootstrap={bootstrap}
          busy={busy}
          onChoose={handleChooseProject}
          onAddWorkspace={handleAddWorkspace}
          onDetect={handleDetect}
          onLocate={handleLocate}
          onOpenExternal={handleOpenExternal}
        />
        {toast && <Toast message={toast} onClose={() => setToast(null)} />}
      </>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar bootstrap={bootstrap} page={page} onNavigate={setPage} />
      <div className="app-main">
        <Topbar
          bootstrap={bootstrap}
          page={page}
          busy={busy}
          progress={progress}
          onScan={() => void handleScan()}
          onOpenVSCode={() => void handleOpenVSCode()}
          onSelectProject={handleSelectProject}
          onOpenSettings={() => setPage("settings")}
        />
        <main className="content">
          {page === "overview" && (
            <Overview
              bootstrap={bootstrap}
              busy={busy}
              onNavigate={setPage}
              onScan={() => void handleScan()}
              onOpenDiagnostic={handleOpenDiagnostic}
              onPrepareFix={handlePrepareFix}
            />
          )}
          {page === "projects" && (
            <Projects
              bootstrap={bootstrap}
              busy={busy}
              onChoose={handleChooseProject}
              onAddWorkspace={handleAddWorkspace}
              onSelect={handleSelectProject}
              onScan={(project) => void handleScan(project)}
              onRemove={handleRemoveProject}
              onSetMonitor={handleMonitor}
              onOpenVSCode={(project) => void handleOpenVSCode(project)}
              onDetect={handleDetect}
            />
          )}
          {page === "intelligence" && (
            <Intelligence
              bootstrap={bootstrap}
              busy={busy}
              onScan={() => void handleScan()}
              onOpenVSCode={() => void handleOpenVSCode()}
            />
          )}
          {page === "diagnostics" && (
            <Diagnostics
              bootstrap={bootstrap}
              busy={busy}
              onRefresh={() => void handleScan()}
              onOpen={handleOpenDiagnostic}
              onPrepare={handlePrepareFix}
            />
          )}
          {page === "assistant" && (
            <Assistant
              bootstrap={bootstrap}
              busy={busy}
              onAsk={handleAsk}
              onNavigate={setPage}
            />
          )}
          {page === "changes" && (
            <Changes
              bootstrap={bootstrap}
              busy={busy}
              onApply={handleApply}
              onReject={handleReject}
              onRollback={handleRollback}
              onRunCheck={handleRunCheck}
            />
          )}
          {page === "settings" && (
            <Settings
              bootstrap={bootstrap}
              busy={busy}
              onSaveSettings={handleSaveSettings}
              onSetApiKey={handleSetApiKey}
              onTestAI={handleTestAI}
              onDetect={handleDetect}
              onLocate={handleLocate}
              onAddWorkspace={handleAddWorkspace}
              onOpenData={handleOpenData}
              onCheckUpdates={handleCheckUpdates}
              onRemoveAll={handleRemoveAll}
              onOpenExternal={handleOpenExternal}
            />
          )}
        </main>
      </div>
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
