const { contextBridge, ipcRenderer } = require("electron");

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld("codle", {
  platform: process.platform,
  appInfo: () => invoke("app:info"),
  chooseFile: () => invoke("file:choose"),
  chooseFolder: () => invoke("folder:choose"),
  scanFile: (filePath) => invoke("file:scan", { filePath }),
  scanFolder: (root) => invoke("project:scan", { root }),
  cancelScan: () => invoke("scan:cancel"),
  onScanProgress: (callback) => {
    const listener = (_event, progress) => callback(progress);
    ipcRenderer.on("scan:progress", listener);
    return () => ipcRenderer.removeListener("scan:progress", listener);
  },
  previewRepair: (root, finding) => invoke("repair:preview", { root, finding }),
  confirmApply: (info) => invoke("repair:confirm", info || {}),
  applyRepair: (root, finding, expectedOriginalHash) =>
    invoke("repair:apply", { root, finding, expectedOriginalHash }),
  extensions: () => invoke("extensions:scan"),
  editors: () => invoke("editors:list"),
  openInEditor: (filePath, line, column, editor) =>
    invoke("editor:open", { filePath, line, column, editor }),
  openMap: (root) => invoke("map:open", { root }),
  savedMaps: () => invoke("maps:saved"),
  openSavedMap: (workspaceId) => invoke("map:open-saved", { workspaceId }),
  onMapsChanged: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("maps:changed", listener);
    return () => ipcRenderer.removeListener("maps:changed", listener);
  },
  getSettings: () => invoke("settings:get"),
  saveSettings: (config) => invoke("settings:set", { config }),
  secretStatus: () => invoke("secrets:status"),
  saveKey: (key) => invoke("secrets:save", { key }),
  clearKey: () => invoke("secrets:clear"),
  testKey: () => invoke("secrets:test"),
  explain: (finding) => invoke("ai:explain", { finding }),
  engineHealth: () => invoke("engine:health"),
  githubStatus: () => invoke("github:status"),
  githubLogin: () => invoke("github:login"),
  githubCancel: () => invoke("github:cancel"),
  githubLogout: () => invoke("github:logout"),
  onGithubPending: (callback) => {
    const listener = (_event, info) => callback(info);
    ipcRenderer.on("github:pending", listener);
    return () => ipcRenderer.removeListener("github:pending", listener);
  },
  openExternal: (url) => invoke("open:external", { url }),
  minimizeWindow: () => invoke("window:minimize"),
  toggleMaximizeWindow: () => invoke("window:toggleMaximize"),
  closeWindow: () => invoke("window:close"),
});
