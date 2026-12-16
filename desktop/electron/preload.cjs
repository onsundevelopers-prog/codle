const { contextBridge, ipcRenderer } = require("electron");

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld("codle", {
  appInfo: () => invoke("app:info"),
  chooseProject: () => invoke("project:choose"),
  scan: (root) => invoke("scan:start", { root }),
  cancelScan: () => invoke("scan:cancel"),
  onScanProgress: (callback) => {
    const listener = (_event, progress) => callback(progress);
    ipcRenderer.on("scan:progress", listener);
    return () => ipcRenderer.removeListener("scan:progress", listener);
  },
  previewRepair: (root, finding) => invoke("repair:preview", { root, finding }),
  applyRepair: (root, finding, expectedOriginalHash) =>
    invoke("repair:apply", { root, finding, expectedOriginalHash }),
  extensions: () => invoke("extensions:scan"),
  getSettings: () => invoke("settings:get"),
  saveSettings: (config) => invoke("settings:set", { config }),
  secretStatus: () => invoke("secrets:status"),
  saveKey: (key) => invoke("secrets:save", { key }),
  clearKey: () => invoke("secrets:clear"),
  testKey: () => invoke("secrets:test"),
  explain: (finding) => invoke("ai:explain", { finding }),
  backendHealth: () => invoke("backend:health"),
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
});
