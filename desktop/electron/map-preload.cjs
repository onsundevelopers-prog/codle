const { contextBridge, ipcRenderer } = require("electron");

let session = null;
try {
  session = ipcRenderer.sendSync("web:session");
} catch {
  session = null;
}

const bridge = {
  openInBrowser: (workspaceId) => ipcRenderer.invoke("web:open-in-browser", { workspaceId }),
  close: () => ipcRenderer.invoke("web:close"),
};
if (session && typeof session.token === "string") {
  bridge.token = session.token;
}

contextBridge.exposeInMainWorld("codleDesktopSession", bridge);

window.addEventListener("DOMContentLoaded", () => {
  document.title = "Codle — Visual map";
});
