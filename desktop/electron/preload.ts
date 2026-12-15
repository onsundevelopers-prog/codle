import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";

import type {
  AppPage,
  AssistantAnswer,
  AssistantAskRequest,
  Bootstrap,
  ChangeRecord,
  CodleApi,
  Diagnostic,
  ProjectCheckResult,
  ProjectIntelligence,
  ProjectRecord,
  PublicSettings,
  ScanProgress,
  SettingsPatch,
  VSCodeInfo,
} from "../shared/types";

function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  return ipcRenderer.invoke(channel, ...args) as Promise<T>;
}

function subscribe<T>(channel: string, listener: (value: T) => void): () => void {
  const wrapped = (_event: IpcRendererEvent, value: T) => listener(value);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

const api: CodleApi = {
  bootstrap: () => invoke<Bootstrap>("codle:bootstrap"),
  openFullWindow: (page) => invoke<void>("codle:window:openFull", page),
  showSidePanel: () => invoke<void>("codle:window:showPanel"),
  hideSidePanel: () => invoke<void>("codle:window:hidePanel"),
  setSidePanelPinned: (pinned) =>
    invoke<void>("codle:window:setPanelPinned", pinned),
  chooseProject: () => invoke<ProjectRecord | null>("codle:project:choose"),
  addProject: (root) => invoke<ProjectRecord>("codle:project:add", root),
  removeProject: (id) => invoke<void>("codle:project:remove", id),
  setActiveProject: (id) => invoke<void>("codle:project:setActive", id),
  scanProject: (id) => invoke<ProjectIntelligence>("codle:project:scan", id),
  setProjectMonitor: (id, monitor) =>
    invoke<void>("codle:project:monitor", id, monitor),
  openProjectInVSCode: (id) => invoke<void>("codle:project:openVSCode", id),
  runProjectCheck: (id, script) =>
    invoke<ProjectCheckResult>("codle:project:runCheck", id, script),
  openDiagnostic: (id) => invoke<void>("codle:diagnostic:open", id),
  prepareFix: (id) => invoke<ChangeRecord>("codle:fix:prepare", id),
  detectVSCode: () => invoke<VSCodeInfo>("codle:vscode:detect"),
  locateVSCode: () => invoke<VSCodeInfo | null>("codle:vscode:locate"),
  askAssistant: (request: AssistantAskRequest) =>
    invoke<AssistantAnswer>("codle:assistant:ask", request),
  applyChange: (id) => invoke<ChangeRecord>("codle:change:apply", id),
  rejectChange: (id) => invoke<void>("codle:change:reject", id),
  rollbackChange: (id) => invoke<ChangeRecord>("codle:change:rollback", id),
  saveSettings: (patch: SettingsPatch) =>
    invoke<PublicSettings>("codle:settings:save", patch),
  setApiKey: (key) => invoke<PublicSettings>("codle:settings:setKey", key),
  testAI: () =>
    invoke<{ ok: boolean; provider: string; model: string; error: string }>(
      "codle:settings:testAI",
    ),
  openDataFolder: () => invoke<void>("codle:app:openData"),
  openExternal: (url) => invoke<void>("codle:app:openExternal", url),
  checkForUpdates: () => invoke<string>("codle:updates:check"),
  onState: (listener) => subscribe<Bootstrap>("codle:state", listener),
  onScanProgress: (listener) =>
    subscribe<ScanProgress>("codle:scan-progress", listener),
  onDiagnostics: (listener) =>
    subscribe<Diagnostic[]>("codle:diagnostics", listener),
  onChanges: (listener) => subscribe<ChangeRecord[]>("codle:changes", listener),
  onToast: (listener) => subscribe<string>("codle:toast", listener),
  onNavigate: (listener) => subscribe<AppPage>("codle:navigate", listener),
};

contextBridge.exposeInMainWorld("codle", api);
