import path from "node:path";

import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  shell,
  Tray,
  type IpcMainInvokeEvent,
} from "electron";
import { autoUpdater } from "electron-updater";

import { AppController } from "./app";

const isDev = !app.isPackaged;
const devUrl = process.env.VITE_DEV_SERVER_URL || "";
const resourcesDir = app.isPackaged
  ? process.resourcesPath
  : path.resolve(__dirname, "../resources");
const backendDir = path.resolve(__dirname, "../../backend");
const launchHidden = process.argv.includes("--hidden");

let controller: AppController | null = null;
let window: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;
let forceQuit = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

function trayImage(): Electron.NativeImage {
  const image = nativeImage.createFromPath(path.join(resourcesDir, "tray.png"));
  if (!image.isEmpty()) return image.resize({ width: 16, height: 16 });
  // A visible fallback so a missing asset never removes the tray entry.
  return nativeImage.createFromDataURL(
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAOklEQVR42mNkYPhfz0AEYBxVSF+FjIOhH2eFjIOhH2eFjIOhH2eFjIOhH2eFjIOhH2eFjIOhH2eFjAMBAG2kC/3n9GQAAAAASUVORK5CYII=",
  );
}

function showWindow(): void {
  if (!window || window.isDestroyed()) {
    window = createWindow();
  }
  window.show();
  window.focus();
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 680,
    backgroundColor: "#0b0f0d",
    title: "Codle",
    show: false,
    autoHideMenuBar: true,
    icon: path.join(resourcesDir, "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webviewTag: false,
      spellcheck: false,
    },
  });
  controller?.attachWindow(win);

  win.once("ready-to-show", () => {
    if (!launchHidden) win.show();
  });

  win.on("close", (event) => {
    if (!quitting && controller?.settings.get().backgroundMonitoring) {
      event.preventDefault();
      win.hide();
      controller.refreshWatchers();
    }
  });

  win.on("closed", () => {
    window = null;
    controller?.attachWindow(null);
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault();
  });
  win.webContents.on("will-attach-webview", (event) => event.preventDefault());

  if (isDev && devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(path.join(__dirname, "../dist/index.html"));
  }
  return win;
}

function updateTrayMenu(): void {
  if (!tray || !controller) return;
  const state = controller.buildState();
  const project = state.projects.find((item) => item.id === state.activeProjectId);
  const settings = controller.settings.get();
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Open Codle", click: showWindow },
      {
        label: project ? `Scan ${project.name}` : "Scan active project",
        enabled: Boolean(project),
        click: () => {
          if (project) void controller?.scanProject(project.id);
        },
      },
      {
        label: "Open project in VS Code",
        enabled: Boolean(project),
        click: () => {
          if (project) void controller?.openProjectInVSCode(project.id);
        },
      },
      { type: "separator" },
      {
        label: "Background monitoring",
        type: "checkbox",
        checked: settings.backgroundMonitoring,
        click: (item) => {
          void controller?.saveSettings({ backgroundMonitoring: item.checked });
        },
      },
      {
        label: "Launch at startup",
        type: "checkbox",
        checked: settings.launchAtStartup,
        click: (item) => {
          void controller?.saveSettings({ launchAtStartup: item.checked });
        },
      },
      { type: "separator" },
      {
        label: "Quit Codle",
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ]),
  );
}

function createTray(): void {
  try {
    tray = new Tray(trayImage());
    tray.setToolTip("Codle — local coding intelligence");
    tray.on("click", showWindow);
    updateTrayMenu();
  } catch {
    tray = null;
  }
}

function assertSender(event: IpcMainInvokeEvent): void {
  const url = event.senderFrame?.url || "";
  if (app.isPackaged) {
    if (!url.startsWith("file://")) throw new Error("Blocked an untrusted IPC sender.");
    return;
  }
  const allowed =
    url.startsWith("file://") ||
    (devUrl && url.startsWith(devUrl)) ||
    url.startsWith("http://localhost:") ||
    url.startsWith("http://127.0.0.1:");
  if (!allowed) throw new Error("Blocked an untrusted IPC sender.");
}

function requireString(value: unknown, name: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${name} is required.`);
  return value;
}

function handle(channel: string, fn: (...args: any[]) => unknown): void {
  ipcMain.handle(channel, async (event, ...args) => {
    assertSender(event);
    return fn(...args);
  });
}

function registerIpc(): void {
  if (!controller) throw new Error("The app controller is not ready.");
  const c = controller;

  handle("codle:bootstrap", () => c.buildState());
  handle("codle:project:choose", () => c.chooseProject());
  handle("codle:project:add", (root) => c.addProject(requireString(root, "Project path")));
  handle("codle:project:remove", (id) => c.removeProject(requireString(id, "Project id")));
  handle("codle:project:setActive", (id) => c.setActiveProject(requireString(id, "Project id")));
  handle("codle:project:scan", (id) => c.scanProject(requireString(id, "Project id")));
  handle("codle:project:monitor", (id, monitor) => {
    c.setProjectMonitor(requireString(id, "Project id"), Boolean(monitor));
  });
  handle("codle:project:openVSCode", (id) =>
    c.openProjectInVSCode(requireString(id, "Project id")),
  );
  handle("codle:project:runCheck", (id, script) =>
    c.runCheck(requireString(id, "Project id"), requireString(script, "Script")),
  );
  handle("codle:diagnostic:open", (id) => c.openDiagnostic(requireString(id, "Diagnostic id")));
  handle("codle:fix:prepare", (id) => c.prepareFix(requireString(id, "Diagnostic id")));
  handle("codle:vscode:detect", () => c.detectVSCode());
  handle("codle:vscode:locate", () => c.locateVSCode());
  handle("codle:assistant:ask", (request) => c.askAssistant(request));
  handle("codle:change:apply", (id) => c.applyChange(requireString(id, "Change id")));
  handle("codle:change:reject", (id) => c.reject(requireString(id, "Change id")));
  handle("codle:change:rollback", (id) => c.rollback(requireString(id, "Change id")));
  handle("codle:settings:save", async (patch) => {
    const result = await c.saveSettings(patch ?? {});
    applyAutoUpdate(result.autoUpdate);
    updateTrayMenu();
    return result;
  });
  handle("codle:settings:setKey", async (key) => {
    const result = await c.setApiKey(typeof key === "string" ? key : "");
    updateTrayMenu();
    return result;
  });
  handle("codle:settings:testAI", () => c.testAI());
  handle("codle:app:openData", () => c.openDataFolder());
  handle("codle:app:openExternal", async (url) => {
    const value = requireString(url, "URL");
    if (!value.startsWith("https://")) throw new Error("Only https links can open.");
    await shell.openExternal(value);
  });
  handle("codle:updates:check", async () => {
    if (!app.isPackaged) return "Automatic updates run in the installed app.";
    try {
      await autoUpdater.checkForUpdates();
      return "Checking for updates...";
    } catch (error) {
      return error instanceof Error ? error.message : "Could not check for updates.";
    }
  });
}

function applyAutoUpdate(enabled: boolean): void {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = enabled;
  if (!enabled) return;
  void autoUpdater.checkForUpdatesAndNotify().catch(() => {
    // Offline or no release yet: the app still works.
  });
}

function configureAutoUpdater(): void {
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("update-downloaded", (info) => {
    void dialog
      .showMessageBox({
        type: "info",
        title: "Codle update ready",
        message: `Codle ${info.version} has downloaded.`,
        detail: "Restart now to use the new version. Your projects and settings stay in place.",
        buttons: ["Restart now", "Later"],
        defaultId: 0,
        cancelId: 1,
      })
      .then((result) => {
        if (result.response === 0) {
          quitting = true;
          autoUpdater.quitAndInstall();
        }
      });
  });
  autoUpdater.on("error", (error) => {
    window?.webContents.send("codle:toast", `Update check failed: ${error.message}`);
  });
}

async function bootstrap(): Promise<void> {
  app.setAppUserModelId("com.codle.desktop");
  controller = new AppController(app.getPath("userData"), backendDir, resourcesDir, app.isPackaged);
  window = createWindow();
  registerIpc();
  createTray();
  controller.settings.applyLoginItem();
  await controller.initialize();
  updateTrayMenu();
  if (app.isPackaged) {
    configureAutoUpdater();
    applyAutoUpdate(controller.settings.get().autoUpdate);
  }
}

app.on("second-instance", showWindow);
app.on("activate", showWindow);
app.on("window-all-closed", () => {
  if (!controller?.settings.get().backgroundMonitoring) app.quit();
});

app.on("before-quit", (event) => {
  if (forceQuit || !controller) return;
  event.preventDefault();
  quitting = true;
  const finish = async () => {
    try {
      await controller?.shutdown();
    } finally {
      forceQuit = true;
      app.quit();
    }
  };
  void finish();
});

app
  .whenReady()
  .then(bootstrap)
  .catch((error: unknown) => {
    dialog.showErrorBox(
      "Codle could not start",
      error instanceof Error ? error.message : "An unknown startup error occurred.",
    );
    app.quit();
  });
