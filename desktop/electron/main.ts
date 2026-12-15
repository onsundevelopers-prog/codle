import path from "node:path";

import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  shell,
  Tray,
  type IpcMainInvokeEvent,
} from "electron";
import { autoUpdater } from "electron-updater";

import type { AppPage } from "../shared/types";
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
let sideWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;
let forceQuit = false;
let showSideOnReady = false;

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

function loadRenderer(win: BrowserWindow, query: Record<string, string> = {}): void {
  if (isDev && devUrl) {
    const url = new URL(devUrl);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    void win.loadURL(url.toString());
    return;
  }
  const file = path.join(__dirname, "../dist/index.html");
  if (Object.keys(query).length > 0) {
    void win.loadFile(file, { query });
  } else {
    void win.loadFile(file);
  }
}

function showWindow(page?: AppPage): void {
  if (!window || window.isDestroyed()) {
    window = createWindow(page);
  }
  window.show();
  window.focus();
  if (page && window.webContents.getURL()) {
    window.webContents.send("codle:navigate", page);
  }
}

function showSidePanel(): void {
  if (!sideWindow || sideWindow.isDestroyed()) {
    showSideOnReady = true;
    sideWindow = createSideWindow();
    return;
  }
  if (sideWindow.webContents.isLoadingMainFrame()) {
    showSideOnReady = true;
    return;
  }
  sideWindow.showInactive();
}

function createWindow(page?: AppPage): BrowserWindow {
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

  win.on("close", (event) => {
    if (!quitting && controller?.settings.get().backgroundMonitoring) {
      event.preventDefault();
      win.hide();
      controller.refreshWatchers();
    }
  });

  win.on("closed", () => {
    window = null;
    controller?.detachWindow(win);
  });

  win.on("show", () => controller?.refreshWatchers());
  win.on("hide", () => controller?.refreshWatchers());

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault();
  });
  win.webContents.on("will-attach-webview", (event) => event.preventDefault());

  loadRenderer(win, page ? { page } : {});
  return win;
}

function createSideWindow(): BrowserWindow {
  const area = screen.getPrimaryDisplay().workArea;
  const width = 396;
  const height = Math.max(540, Math.min(820, area.height - 40));
  const win = new BrowserWindow({
    width,
    height,
    x: area.x + area.width - width - 18,
    y: area.y + 20,
    minWidth: 340,
    minHeight: 480,
    maxWidth: 520,
    backgroundColor: "#0a0e0c",
    title: "Codle",
    show: false,
    frame: false,
    resizable: true,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: false,
    hasShadow: true,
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
  win.setAlwaysOnTop(true, "floating");
  if (process.platform === "darwin") {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }

  win.once("ready-to-show", () => {
    if (showSideOnReady || !launchHidden) {
      showSideOnReady = false;
      win.showInactive();
    }
  });

  win.on("close", (event) => {
    if (quitting) return;
    event.preventDefault();
    win.hide();
    controller?.refreshWatchers();
  });

  win.on("closed", () => {
    sideWindow = null;
    controller?.detachWindow(win);
  });
  win.on("show", () => controller?.refreshWatchers());
  win.on("hide", () => controller?.refreshWatchers());

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault();
  });
  win.webContents.on("will-attach-webview", (event) => event.preventDefault());

  loadRenderer(win, { mode: "side" });
  return win;
}

function updateTrayMenu(): void {
  if (!tray || !controller) return;
  const state = controller.buildState();
  const project = state.projects.find((item) => item.id === state.activeProjectId);
  const settings = controller.settings.get();
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Show side panel", click: showSidePanel },
      { label: "Open full window", click: () => showWindow() },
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
    tray.on("click", () => showSidePanel());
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
  handle("codle:window:openFull", (page) =>
    showWindow(typeof page === "string" ? (page as AppPage) : undefined),
  );
  handle("codle:window:showPanel", () => showSidePanel());
  handle("codle:window:hidePanel", () => sideWindow?.hide());
  handle("codle:window:setPanelPinned", (pinned) => {
    sideWindow?.setAlwaysOnTop(Boolean(pinned), "floating");
  });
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
  showSideOnReady = !launchHidden;
  sideWindow = createSideWindow();
  window = createWindow();
  registerIpc();
  createTray();
  controller.settings.applyLoginItem();
  await controller.initialize();
  updateTrayMenu();
  if (!launchHidden && controller.buildState().firstRun) showWindow();
  if (app.isPackaged) {
    configureAutoUpdater();
    applyAutoUpdate(controller.settings.get().autoUpdate);
  }
}

app.on("second-instance", showSidePanel);
app.on("activate", showSidePanel);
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
