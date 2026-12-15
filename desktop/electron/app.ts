import fs from "node:fs";
import path from "node:path";

import { app, BrowserWindow, dialog, shell } from "electron";

import type {
  AssistantAnswer,
  AssistantAskRequest,
  Bootstrap,
  ChangeRecord,
  Diagnostic,
  DiagnosticFix,
  ProjectCheckResult,
  ProjectIntelligence,
  ProjectRecord,
  PublicSettings,
  ScanProgress,
  SettingsPatch,
  VSCodeInfo,
  VSCodeStatus,
} from "../shared/types";
import { AssistantService } from "./core/assistant";
import { BackendSupervisor } from "./core/backend";
import {
  applyChange,
  ChangeStore,
  createChange,
  rejectChange,
  rollbackChange,
  type ChangeDraft,
  type VerifyResult,
} from "./core/changes";
import { runPackageScript } from "./core/checks";
import { analyzeProject, type AnalysisResult } from "./core/diagnostics";
import { analyzeMarkupFiles } from "./core/markup";
import { checkPythonFiles } from "./core/python";
import { RulesClient } from "./core/rules";
import { detectVSCode, VSCodeBridge } from "./core/vscode";
import { analyzeTypeScript, verifyTypeScriptSyntax } from "./core/typescript";
import { scanProject as scan } from "./core/scanner";
import { isInside, SettingsStore } from "./core/settings";
import { ProjectWatcher } from "./core/watcher";

function atomicJson(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(value, null, 2), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(temp, file);
}

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

export class AppController {
  readonly settings: SettingsStore;
  readonly changes: ChangeStore;
  readonly core: BackendSupervisor;
  readonly bridge: VSCodeBridge;
  private readonly rules: RulesClient;
  private readonly assistant: AssistantService;
  private readonly watcher = new ProjectWatcher();
  private readonly intelligence = new Map<string, ProjectIntelligence>();
  private readonly analyses = new Map<string, AnalysisResult>();
  private readonly drafts = new Map<string, ChangeDraft["files"]>();
  private readonly scans = new Map<string, Promise<ProjectIntelligence>>();
  private vscodeInfo: VSCodeInfo = {
    found: false,
    path: null,
    version: null,
    label: "VS Code",
    error: null,
  };
  private vscode: VSCodeStatus = { running: false, workspaces: [], error: null };
  private ai = {
    provider: "" as "" | "gemini" | "openai" | "local",
    model: "",
    configured: false,
    localReachable: false,
    localModels: [] as string[],
    hasKey: false,
    error: null as string | null,
  };
  private readonly windows = new Set<BrowserWindow>();

  constructor(
    private readonly userDataDir: string,
    backendDir: string,
    resourcesDir: string,
    isPackaged: boolean,
  ) {
    this.settings = new SettingsStore(userDataDir);
    this.changes = new ChangeStore(userDataDir);
    const ai = this.settings.get().ai;
    this.core = new BackendSupervisor({
      userDataDir,
      backendDir,
      resourcesPath: resourcesDir,
      isPackaged,
      ai: {
        provider: ai.provider,
        model: ai.model,
        baseUrl: ai.baseUrl,
        apiKey: this.settings.getApiKey(),
      },
    });
    this.bridge = new VSCodeBridge(() => this.vscodeInfo);
    this.rules = new RulesClient(() => this.core.endpoint());
    this.assistant = new AssistantService(
      () => this.core,
      this.changes,
      () => this.activeDiagnostics(),
    );
    this.watcher.setListener((projectId) => {
      if (this.scans.has(projectId)) return;
      void this.scanProject(projectId).catch(() => {
        // The watcher retries on the next file change.
      });
    });
  }

  attachWindow(window: BrowserWindow): void {
    this.windows.add(window);
  }

  detachWindow(window: BrowserWindow): void {
    this.windows.delete(window);
  }

  private send(channel: string, value: unknown): void {
    for (const window of this.windows) {
      if (!window.isDestroyed()) window.webContents.send(channel, value);
    }
  }

  async initialize(): Promise<void> {
    this.loadSnapshots();
    this.vscodeInfo = await detectVSCode(this.settings.get().vscodePath);
    if (this.vscodeInfo.found && this.vscodeInfo.path) {
      this.settings.patch({ vscodePath: this.vscodeInfo.path });
    }
    this.refreshWatchers();
    await this.core.start();
    void this.refreshVSCodeStatus();
    void this.refreshAI();
    const active = this.settings.activeProject();
    if (active) {
      if (!this.intelligence.has(active.id)) {
        void this.scanProject(active.id).catch(() => {
          // The UI shows the error through the scan event.
        });
      }
    }
    this.emitState();
  }

  private loadSnapshots(): void {
    for (const project of this.settings.projects()) {
      const intel = readJson<ProjectIntelligence>(
        path.join(this.userDataDir, "snapshots", `${project.id}.json`),
      );
      if (intel && intel.projectId === project.id) this.intelligence.set(project.id, intel);
      const saved = readJson<{
        diagnostics: Diagnostic[];
        analyzedAt: string;
        notes: string[];
        fixes?: Array<[string, DiagnosticFix[]]>;
      }>(path.join(this.userDataDir, "snapshots", `${project.id}.diagnostics.json`));
      if (saved && Array.isArray(saved.diagnostics)) {
        const fixes = new Map<string, DiagnosticFix[]>(
          Array.isArray(saved.fixes)
            ? saved.fixes.filter(
                (entry): entry is [string, DiagnosticFix[]] =>
                  Array.isArray(entry) &&
                  typeof entry[0] === "string" &&
                  Array.isArray(entry[1]),
              )
            : [],
        );
        this.analyses.set(project.id, {
          diagnostics: saved.diagnostics,
          fixes,
          notes: saved.notes ?? [],
          analyzedAt: saved.analyzedAt,
        });
      }
    }
  }

  private saveSnapshots(projectId: string): void {
    const intel = this.intelligence.get(projectId);
    if (intel) {
      atomicJson(path.join(this.userDataDir, "snapshots", `${projectId}.json`), intel);
    }
    const analysis = this.analyses.get(projectId);
    if (analysis) {
      atomicJson(
        path.join(this.userDataDir, "snapshots", `${projectId}.diagnostics.json`),
        {
          diagnostics: analysis.diagnostics,
          analyzedAt: analysis.analyzedAt,
          notes: analysis.notes,
          fixes: [...analysis.fixes.entries()],
        },
      );
    }
  }

  private activeDiagnostics(): Diagnostic[] {
    const active = this.settings.activeProject();
    return active ? this.analyses.get(active.id)?.diagnostics ?? [] : [];
  }

  buildState(): Bootstrap {
    const active = this.settings.activeProject();
    return {
      appVersion: app.getVersion(),
      platform: process.platform,
      firstRun: this.settings.projects().length === 0,
      settings: this.settings.publicSettings(),
      projects: this.settings.projects(),
      activeProjectId: active?.id ?? null,
      vscode: this.vscodeInfo,
      vscodeStatus: this.vscode,
      core: this.core.getStatus(),
      ai: { ...this.ai, hasKey: this.settings.hasKey() },
      diagnostics: active ? this.analyses.get(active.id)?.diagnostics ?? [] : [],
      lastAnalysisAt: active ? this.analyses.get(active.id)?.analyzedAt ?? null : null,
      notes: active ? this.analyses.get(active.id)?.notes ?? [] : [],
      intelligence: active ? this.intelligence.get(active.id) ?? null : null,
      changes: this.changes.list(),
    };
  }

  emitState(): void {
    this.send("codle:state", this.buildState());
  }

  emitChanges(): void {
    this.send("codle:changes", this.changes.list());
  }

  private emitDiagnostics(projectId: string): void {
    this.send("codle:diagnostics", this.analyses.get(projectId)?.diagnostics ?? []);
  }

  private emitProgress(progress: ScanProgress): void {
    this.send("codle:scan-progress", progress);
  }

  private toast(message: string): void {
    this.send("codle:toast", message);
  }

  refreshWatchers(): void {
    const state = this.settings.get();
    const visible = [...this.windows].some(
      (window) => !window.isDestroyed() && window.isVisible(),
    );
    const projects = state.backgroundMonitoring
      ? state.projects
      : visible
        ? state.projects.filter((project) => project.id === state.activeProjectId)
        : [];
    this.watcher.sync(
      projects,
      state.backgroundMonitoring || visible,
    );
  }

  async chooseProject(): Promise<ProjectRecord | null> {
    const result = await dialog.showOpenDialog({
      title: "Choose a project folder for Codle",
      properties: ["openDirectory"],
      buttonLabel: "Connect project",
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return this.addProject(result.filePaths[0], true);
  }

  async addProject(root: string, fromDialog = false): Promise<ProjectRecord> {
    if (!fromDialog) {
      const samePath = (left: string, right: string) => {
        const a = path.resolve(left);
        const b = path.resolve(right);
        return process.platform === "win32"
          ? a.toLowerCase() === b.toLowerCase()
          : a === b;
      };
      const known = this.vscode.workspaces.some((workspace) =>
        samePath(workspace.folder, root),
      );
      if (!known) {
        throw new Error(
          "Choose a folder with the folder picker, or connect a workspace that VS Code reports.",
        );
      }
    }
    const project = this.settings.addProject(root);
    this.refreshWatchers();
    this.emitState();
    await this.scanProject(project.id);
    return project;
  }

  removeProject(projectId: string): void {
    const project = this.settings.project(projectId);
    if (!project) throw new Error("Project not found.");
    this.settings.removeProject(projectId);
    this.changes.removeProject(projectId);
    this.watcher.stop(projectId);
    this.intelligence.delete(projectId);
    this.analyses.delete(projectId);
    for (const file of ["json", "diagnostics.json"]) {
      try {
        fs.rmSync(path.join(this.userDataDir, "snapshots", `${projectId}.${file}`));
      } catch {
        // No snapshot.
      }
    }
    this.refreshWatchers();
    this.emitChanges();
    this.emitState();
  }

  setActiveProject(projectId: string): void {
    this.settings.setActiveProject(projectId);
    this.refreshWatchers();
    this.emitState();
    if (!this.intelligence.has(projectId)) {
      void this.scanProject(projectId).catch(() => {
        // The UI receives the scan error.
      });
    }
  }

  setProjectMonitor(projectId: string, monitor: boolean): void {
    this.settings.updateProject(projectId, { monitor });
    this.refreshWatchers();
    this.emitState();
  }

  scanProject(projectId: string): Promise<ProjectIntelligence> {
    const existing = this.scans.get(projectId);
    if (existing) return existing;
    const task = this.runScan(projectId).finally(() => this.scans.delete(projectId));
    this.scans.set(projectId, task);
    return task;
  }

  private async runScan(projectId: string): Promise<ProjectIntelligence> {
    const project = this.settings.project(projectId);
    if (!project) throw new Error("Project not found.");
    this.emitProgress({ projectId, phase: "scanning", message: "Reading project structure" });
    try {
      const intelligence = await scan(projectId, project.root);
      this.intelligence.set(projectId, intelligence);
      this.settings.updateProject(projectId, { lastScanAt: intelligence.scannedAt });
      this.saveSnapshots(projectId);
      this.emitState();
      this.emitProgress({ projectId, phase: "analyzing", message: "Running code checks" });
      const analysis = await analyzeProject(projectId, project.root, intelligence, this.rules);
      this.analyses.set(projectId, analysis);
      this.saveSnapshots(projectId);
      this.emitDiagnostics(projectId);
      this.emitProgress({
        projectId,
        phase: "done",
        message: `${analysis.diagnostics.length} problems found`,
      });
      this.emitState();
      return intelligence;
    } catch (error) {
      const message = error instanceof Error ? error.message : "The scan failed.";
      this.emitProgress({ projectId, phase: "error", message });
      this.toast(message);
      throw error;
    }
  }

  async openDiagnostic(diagnosticId: string): Promise<void> {
    const active = this.settings.activeProject();
    if (!active) throw new Error("Add a project first.");
    const diagnostic = this.analyses
      .get(active.id)
      ?.diagnostics.find((item) => item.id === diagnosticId);
    if (!diagnostic) throw new Error("That diagnostic is no longer in the current results.");
    const absolute = path.resolve(active.root, diagnostic.file);
    if (!isInside(active.root, absolute)) {
      throw new Error("The diagnostic path is outside the connected project.");
    }
    await this.bridge.openProjectAndFile(
      active.root,
      absolute,
      diagnostic.line,
      diagnostic.column,
    );
  }

  prepareFix(diagnosticId: string): ChangeRecord {
    const active = this.settings.activeProject();
    if (!active) throw new Error("Add a project first.");
    const diagnostic = this.analyses
      .get(active.id)
      ?.diagnostics.find((item) => item.id === diagnosticId);
    if (!diagnostic) throw new Error("That diagnostic is no longer in the current results.");
    const fix = this.analyses.get(active.id)?.fixes.get(diagnosticId);
    if (!fix || fix.length === 0) {
      throw new Error("This fix is not available. Rescan the project and try again.");
    }
    const source =
      diagnostic.source === "codle-rule"
        ? "codle-rule"
        : diagnostic.code === "TS17008"
          ? "jsx-fix"
          : "typescript-fix";
    const record = createChange(this.changes, active.root, {
      projectId: active.id,
      title: diagnostic.title,
      summary: diagnostic.recommendation,
      source,
      confidence: diagnostic.confidence,
      files: fix.map((item) => ({
        path: item.path,
        before: item.before,
        after: item.after,
        description: item.description,
      })),
    });
    this.drafts.set(record.id, fix.map((item) => ({ ...item })));
    this.emitChanges();
    this.emitState();
    return record;
  }

  async applyChange(changeId: string): Promise<ChangeRecord> {
    const record = this.changes.get(changeId);
    if (!record) throw new Error("Change not found.");
    const project = this.settings.project(record.projectId);
    if (!project) throw new Error("The project for this change is no longer connected.");
    const draft = this.drafts.get(changeId);
    if (!draft) {
      throw new Error(
        "The preview is no longer available in this session. Prepare the fix again.",
      );
    }
    const updated = await applyChange(
      this.changes,
      record,
      project.root,
      draft,
      (item, root) => this.verify(item, root),
    );
    this.emitChanges();
    this.emitState();
    if (updated.status === "applied") {
      void this.scanProject(updated.projectId).catch(() => {
        // The change was applied; a refresh failure is shown separately.
      });
    }
    return updated;
  }

  reject(changeId: string): void {
    const record = this.changes.get(changeId);
    if (!record) throw new Error("Change not found.");
    rejectChange(this.changes, record);
    this.emitChanges();
    this.emitState();
  }

  rollback(changeId: string): ChangeRecord {
    const record = this.changes.get(changeId);
    if (!record) throw new Error("Change not found.");
    const project = this.settings.project(record.projectId);
    if (!project) throw new Error("The project for this change is no longer connected.");
    const updated = rollbackChange(this.changes, record, project.root);
    this.emitChanges();
    this.emitState();
    void this.scanProject(updated.projectId).catch(() => {
      // The rollback succeeded; the refresh is best effort.
    });
    return updated;
  }

  private async verify(record: ChangeRecord, root: string): Promise<VerifyResult> {
    const project = this.settings.project(record.projectId);
    const intelligence = this.intelligence.get(record.projectId);
    if (!project || !intelligence) {
      return { ok: false, message: "The project index is missing; the change was rolled back." };
    }
    const changed = new Set(record.files.map((file) => file.path));
    const messages: string[] = [];

    for (const file of record.files) {
      const absolute = path.join(root, file.path);
      const ext = path.extname(file.path).toLowerCase();
      if ([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"].includes(ext)) {
        const content = fs.readFileSync(absolute, "utf8");
        const syntax = verifyTypeScriptSyntax(content, file.path);
        if (syntax) return { ok: false, message: `${file.path}: ${syntax}` };
      }
      if (ext === ".py") {
        const python = await checkPythonFiles(record.projectId, root, [file.path]);
        if (python.diagnostics.length > 0) {
          return {
            ok: false,
            message: `${file.path}: ${python.diagnostics[0].message}`,
          };
        }
      }
      if (ext === ".json") {
        try {
          JSON.parse(fs.readFileSync(absolute, "utf8"));
        } catch (error) {
          return {
            ok: false,
            message: `${file.path}: ${error instanceof Error ? error.message : "invalid JSON"}`,
          };
        }
      }
      if ([".css", ".scss", ".less", ".html", ".htm"].includes(ext)) {
        const markup = analyzeMarkupFiles(record.projectId, root, [file.path]);
        if (markup.diagnostics.length > 0) {
          return { ok: false, message: `${file.path}: ${markup.diagnostics[0].message}` };
        }
      }
      messages.push(file.path);
    }

    const jsFiles = [...changed].filter((file) =>
      /\.(ts|tsx|js|jsx|mjs|cjs)$/i.test(file),
    );
    if (jsFiles.length > 0) {
      const before = this.analyses.get(record.projectId);
      const errorKey = (item: Diagnostic) => `${item.file}:${item.code ?? ""}:${item.message}`;
      const beforeErrors = new Set(
        (before?.diagnostics ?? [])
          .filter(
            (item) =>
              item.source === "typescript" &&
              item.severity === "critical" &&
              changed.has(item.file),
          )
          .map(errorKey),
      );
      const after = analyzeTypeScript(
        record.projectId,
        root,
        intelligence.sourceFiles.map((file) => file.path),
      );
      const newErrors = after.diagnostics.filter(
        (item) =>
          item.source === "typescript" &&
          item.severity === "critical" &&
          changed.has(item.file) &&
          !beforeErrors.has(errorKey(item)),
      );
      if (newErrors.length > 0) {
        return {
          ok: false,
          message: `The TypeScript check found ${newErrors.length} new error(s). The change was rolled back.`,
        };
      }
      messages.push("TypeScript check passed");
    }

    return {
      ok: true,
      message: messages.length
        ? `Verified: ${[...new Set(messages)].join(", ")}`
        : "The file was written. No syntax checker exists for this file type.",
    };
  }

  async runCheck(projectId: string, script: string): Promise<ProjectCheckResult> {
    const project = this.settings.project(projectId);
    const intelligence = this.intelligence.get(projectId);
    if (!project) throw new Error("Project not found.");
    if (script === "python-syntax") {
      const start = Date.now();
      const result = await checkPythonFiles(
        projectId,
        project.root,
        intelligence?.sourceFiles.map((file) => file.path) ?? [],
      );
      return {
        script,
        ok: result.diagnostics.length === 0,
        output:
          result.diagnostics.map((item) => `${item.file}:${item.line} ${item.message}`).join("\n") ||
          result.note ||
          "Python syntax check passed.",
        durationMs: Date.now() - start,
      };
    }
    if (!intelligence?.scripts[script]) {
      throw new Error("That script is not defined in package.json.");
    }
    return runPackageScript(project.root, intelligence.packageManager, script);
  }

  async detectVSCode(): Promise<VSCodeInfo> {
    this.vscodeInfo = await detectVSCode(this.settings.get().vscodePath);
    if (this.vscodeInfo.found && this.vscodeInfo.path) {
      this.settings.patch({ vscodePath: this.vscodeInfo.path });
    }
    await this.refreshVSCodeStatus();
    this.emitState();
    return this.vscodeInfo;
  }

  async locateVSCode(): Promise<VSCodeInfo | null> {
    const result = await dialog.showOpenDialog({
      title: "Locate the VS Code executable",
      properties: ["openFile"],
      filters:
        process.platform === "win32"
          ? [{ name: "Executables", extensions: ["exe", "cmd"] }]
          : [{ name: "All files", extensions: ["*"] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    this.vscodeInfo = await detectVSCode(result.filePaths[0]);
    if (!this.vscodeInfo.found) {
      throw new Error(this.vscodeInfo.error || "That file is not a working VS Code executable.");
    }
    this.settings.patch({ vscodePath: this.vscodeInfo.path });
    await this.refreshVSCodeStatus();
    this.emitState();
    return this.vscodeInfo;
  }

  async refreshVSCodeStatus(): Promise<VSCodeStatus> {
    if (!this.vscodeInfo.found) {
      this.vscode = {
        running: false,
        workspaces: [],
        error: this.vscodeInfo.error || "Visual Studio Code was not detected.",
      };
      return this.vscode;
    }
    this.vscode = await this.bridge.getStatus();
    this.emitState();
    return this.vscode;
  }

  async openProjectInVSCode(projectId: string): Promise<void> {
    const project = this.settings.project(projectId);
    if (!project) throw new Error("Project not found.");
    await this.bridge.openProject(project.root);
  }

  async askAssistant(request: AssistantAskRequest): Promise<AssistantAnswer> {
    const project = this.settings.project(request.projectId);
    if (!project) throw new Error("Project not found.");
    const intelligence = this.intelligence.get(project.id);
    if (!intelligence) throw new Error("Scan the project before asking the assistant.");
    const result = await this.assistant.ask(project, intelligence, request);
    if (result.answer.change && result.drafts) {
      // Keep the proposed contents only in memory, so Apply can use them after
      // the user reviews the diff. Nothing is written before approval.
      this.drafts.set(result.answer.change.id, result.drafts);
    }
    return result.answer;
  }

  async saveSettings(patch: SettingsPatch): Promise<PublicSettings> {
    const before = this.settings.get().ai;
    this.settings.patch(patch);
    this.settings.applyLoginItem();
    const after = this.settings.get().ai;
    if (
      before.provider !== after.provider ||
      before.model !== after.model ||
      before.baseUrl !== after.baseUrl
    ) {
      await this.restartCore();
    }
    this.refreshWatchers();
    this.emitState();
    return this.settings.publicSettings();
  }

  async setApiKey(apiKey: string): Promise<PublicSettings> {
    this.settings.setApiKey(apiKey);
    await this.restartCore();
    this.emitState();
    return this.settings.publicSettings();
  }

  private async restartCore(): Promise<void> {
    const ai = this.settings.get().ai;
    await this.core.restart({
      ai: {
        provider: ai.provider,
        model: ai.model,
        baseUrl: ai.baseUrl,
        apiKey: this.settings.getApiKey(),
      },
    });
    await this.refreshAI();
    this.emitState();
  }

  async refreshAI(): Promise<void> {
    const ai = this.settings.get().ai;
    let localReachable = false;
    let localModels: string[] = [];
    let serverConfigured = false;
    if (this.core.endpoint()) {
      try {
        const status = await this.core.request<{
          providers: Array<{ id: string; server_configured: boolean }>;
          local: { reachable: boolean; models: string[] };
        }>("/api/v1/ai/providers", { method: "GET" });
        localReachable = Boolean(status.local?.reachable);
        localModels = status.local?.models ?? [];
        serverConfigured =
          status.providers?.find((provider) => provider.id === ai.provider)?.server_configured ??
          false;
      } catch {
        // The core may still be starting; the settings screen shows a retry.
      }
    }
    const hasKey = this.settings.hasKey();
    const configured =
      ai.provider === "local" ? localReachable : hasKey || serverConfigured;
    this.ai = {
      provider: ai.provider,
      model: ai.model,
      configured,
      localReachable,
      localModels,
      hasKey,
      error: configured
        ? null
        : ai.provider === "local"
          ? `No local model answered at ${ai.baseUrl}. Start Ollama or another OpenAI-compatible server.`
          : "Add an API key for this provider in Settings.",
    };
    this.emitState();
  }

  async testAI(): Promise<{ ok: boolean; provider: string; model: string; error: string }> {
    const result = await this.core.request<{
      ok: boolean;
      provider: string;
      model: string;
      error: string;
    }>("/api/v1/ai/test-local", { method: "POST" });
    await this.refreshAI();
    return result;
  }

  async openDataFolder(): Promise<void> {
    await shell.openPath(this.settings.dataDir());
  }

  async shutdown(): Promise<void> {
    this.watcher.stopAll();
    await this.core.stop();
  }

}
