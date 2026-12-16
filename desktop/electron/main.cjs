const { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");

const {
  applyRepair,
  backendHealth,
  discoverExtensions,
  previewRepair,
  readConfig,
  scanProject,
  testXaiKey,
  writeConfig,
  xaiChat,
} = require("@codle/core");

let mainWindow = null;
let scanAbort = null;
let githubCancel = false;

function secretsPath() {
  return path.join(app.getPath("userData"), "secrets.json");
}

function secureStorageAvailable() {
  if (!safeStorage.isEncryptionAvailable()) {
    return false;
  }
  if (process.platform === "linux" && typeof safeStorage.getSelectedStorageBackend === "function") {
    try {
      if (safeStorage.getSelectedStorageBackend() === "basic_text") {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

function resolveProjectFile(root, file) {
  if (typeof root !== "string" || typeof file !== "string") {
    throw new Error("Invalid repair path.");
  }
  const base = path.resolve(root);
  const target = path.resolve(base, file);
  const relative = path.relative(base, target);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Finding path is outside the selected project.");
  }
  return target;
}

async function readStoredKey() {
  try {
    const raw = JSON.parse(await fs.readFile(secretsPath(), "utf8"));
    if (!raw || typeof raw.encrypted !== "string") {
      return null;
    }
    if (!secureStorageAvailable()) {
      return null;
    }
    return safeStorage.decryptString(Buffer.from(raw.encrypted, "base64"));
  } catch {
    return null;
  }
}

function githubSessionPath() {
  return path.join(app.getPath("userData"), "github-session.json");
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function githubBaseUrl(config) {
  const base = String(config.backendUrl || "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(base)) {
    throw new Error("Set a valid backend URL in Settings before signing in with GitHub.");
  }
  return base;
}

async function githubRequest(config, pathname, init = {}) {
  const base = githubBaseUrl(config);
  let response;
  try {
    response = await fetch(`${base}${pathname}`, {
      ...init,
      signal: AbortSignal.timeout(init.timeoutMs ?? 20000),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "network error";
    throw new Error(`Codle cannot reach ${base}. Check the backend URL in Settings. (${reason})`);
  }
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { response, body };
}

async function readGithubSession() {
  try {
    const raw = JSON.parse(await fs.readFile(githubSessionPath(), "utf8"));
    if (!raw || typeof raw.encrypted !== "string" || !secureStorageAvailable()) {
      return null;
    }
    const session = JSON.parse(safeStorage.decryptString(Buffer.from(raw.encrypted, "base64")));
    if (!session || typeof session.access_token !== "string") {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

async function writeGithubSession(session) {
  if (!secureStorageAvailable()) {
    throw new Error("OS secure storage is not available. Codle will not save a GitHub session as plaintext.");
  }
  const file = githubSessionPath();
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const encrypted = safeStorage.encryptString(JSON.stringify(session)).toString("base64");
  await fs.writeFile(file, `${JSON.stringify({ encrypted })}\n`, { mode: 0o600 });
  await fs.chmod(file, 0o600);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1220,
    height: 820,
    minWidth: 940,
    minHeight: 620,
    backgroundColor: "#0b0d10",
    title: "Codle",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const devUrl = process.env.CODLE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist-renderer", "index.html"));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    const allowed = devUrl ? url.startsWith(devUrl) : url.startsWith("file://");
    if (!allowed) {
      event.preventDefault();
    }
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

ipcMain.handle("app:info", async () => ({
  version: app.getVersion(),
  platform: process.platform,
  config: await readConfig(),
  userData: app.getPath("userData"),
}));

ipcMain.handle("project:choose", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Select a project folder",
    properties: ["openDirectory"],
  });
  return result.canceled ? null : result.filePaths[0] || null;
});

ipcMain.handle("scan:start", async (_event, { root }) => {
  if (scanAbort) {
    throw new Error("A scan is already running.");
  }
  const config = await readConfig();
  const controller = new AbortController();
  scanAbort = controller;
  try {
    return await scanProject(root, {
      backend: { baseUrl: config.backendUrl },
      signal: controller.signal,
      onProgress: (progress) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send("scan:progress", progress);
        }
      },
    });
  } finally {
    scanAbort = null;
  }
});

ipcMain.handle("scan:cancel", () => {
  if (scanAbort) {
    scanAbort.abort();
    return true;
  }
  return false;
});

ipcMain.handle("repair:preview", async (_event, { root, finding }) => {
  const config = await readConfig();
  const file = resolveProjectFile(root, finding?.file);
  return previewRepair(file, finding, { baseUrl: config.backendUrl });
});

ipcMain.handle("repair:apply", async (_event, { root, finding, expectedOriginalHash }) => {
  const config = await readConfig();
  const file = resolveProjectFile(root, finding?.file);
  let preview;
  try {
    preview = await previewRepair(file, finding, { baseUrl: config.backendUrl });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Could not verify the repair against ${config.backendUrl}: ${message}. The file was not changed.`
    );
  }
  if (
    typeof expectedOriginalHash !== "string" ||
    !expectedOriginalHash ||
    preview.originalHash !== expectedOriginalHash
  ) {
    return {
      ok: false,
      file,
      verified: false,
      error: "The file changed after the preview. Preview the repair again. The file was not changed.",
    };
  }
  return applyRepair(preview, { baseUrl: config.backendUrl });
});

ipcMain.handle("extensions:scan", () => discoverExtensions());

ipcMain.handle("settings:get", () => readConfig());

ipcMain.handle("settings:set", async (_event, { config }) => {
  if (!config || typeof config !== "object") {
    throw new Error("Invalid settings.");
  }
  return writeConfig({
    backendUrl: String(config.backendUrl || ""),
    xaiModel: String(config.xaiModel || ""),
  });
});

ipcMain.handle("backend:health", async () => {
  const config = await readConfig();
  return backendHealth({ baseUrl: config.backendUrl });
});

ipcMain.handle("secrets:status", async () => {
  let hasKey = false;
  try {
    const raw = JSON.parse(await fs.readFile(secretsPath(), "utf8"));
    hasKey = typeof raw.encrypted === "string";
  } catch {
    hasKey = false;
  }
  return {
    available: secureStorageAvailable(),
    hasKey,
  };
});

ipcMain.handle("secrets:save", async (_event, { key }) => {
  if (!secureStorageAvailable()) {
    throw new Error(
      "OS secure storage is not available. Codle will not write a plaintext key. Use the CLI environment variable or enable a system keyring."
    );
  }
  if (typeof key !== "string" || key.trim().length < 8) {
    throw new Error("Enter a valid xAI key.");
  }
  const encrypted = safeStorage.encryptString(key.trim()).toString("base64");
  const file = secretsPath();
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  await fs.writeFile(file, `${JSON.stringify({ encrypted })}\n`, { mode: 0o600 });
  await fs.chmod(file, 0o600);
  return { ok: true };
});

ipcMain.handle("secrets:clear", async () => {
  await fs.rm(secretsPath(), { force: true });
  return { ok: true };
});

ipcMain.handle("secrets:test", async () => {
  const key = await readStoredKey();
  if (!key) {
    return { ok: false, error: "No key is stored." };
  }
  return testXaiKey(key);
});

ipcMain.handle("ai:explain", async (_event, { finding }) => {
  const key = await readStoredKey();
  if (!key) {
    return { ok: false, error: "No Grok key is configured." };
  }
  const config = await readConfig();
  return xaiChat(key, config.xaiModel, [
    {
      role: "system",
      content:
        "You are Codle. Explain this code finding in plain English. Do not claim the code was fixed. Do not invent vulnerabilities. Keep it under 220 words.",
    },
    {
      role: "user",
      content: `Title: ${finding.title}\nRule: ${finding.rule_id}\nSeverity: ${finding.severity}\nMessage: ${finding.message}\nExplanation: ${finding.explanation || ""}\nSuggested fix: ${finding.suggested_fix || ""}`,
    },
  ]);
});

ipcMain.handle("github:status", async () => {
  const session = await readGithubSession();
  return {
    available: secureStorageAvailable(),
    signedIn: Boolean(session),
    user: session ? session.user || null : null,
  };
});

ipcMain.handle("github:login", async () => {
  if (!secureStorageAvailable()) {
    throw new Error(
      "OS secure storage is not available, so GitHub sign-in is disabled. Enable a system keyring and restart Codle."
    );
  }
  githubCancel = false;
  const config = await readConfig();
  const start = await githubRequest(config, "/api/v1/github/device/start");
  if (
    !start.response.ok ||
    !start.body?.device_code ||
    !start.body?.user_code ||
    !start.body?.verification_uri
  ) {
    throw new Error(
      start.body?.detail || `GitHub sign-in could not start (HTTP ${start.response.status}).`
    );
  }
  const pending = {
    user_code: String(start.body.user_code),
    verification_uri: String(start.body.verification_uri),
    expires_in: Number(start.body.expires_in) || 900,
    interval: Number(start.body.interval) || 5,
  };
  pending.verification_uri = /^https?:\/\//i.test(pending.verification_uri)
    ? pending.verification_uri
    : `https://${pending.verification_uri}`;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("github:pending", pending);
  }
  if (/^https:\/\//i.test(pending.verification_uri)) {
    try {
      await shell.openExternal(pending.verification_uri);
    } catch {
      // The settings card shows the address as a fallback.
    }
  }
  const expiresAt = Date.now() + pending.expires_in * 1000;
  let interval = Math.max(5000, pending.interval * 1000);
  while (Date.now() < expiresAt && !githubCancel) {
    await delay(interval);
    if (githubCancel) {
      break;
    }
    let poll;
    try {
      poll = await githubRequest(
        config,
        `/api/v1/github/device/poll?device_code=${encodeURIComponent(start.body.device_code)}`
      );
    } catch {
      // A short network error is not a denial. Try again on the next tick.
      continue;
    }
    if (poll.response.status === 429) {
      interval = Math.min(interval + 5000, 30000);
      continue;
    }
    const payload = poll.body || {};
    if (!poll.response.ok) {
      throw new Error(payload.detail || `GitHub sign-in failed (HTTP ${poll.response.status}).`);
    }
    if (!payload.status || payload.status === "pending") {
      continue;
    }
    if (payload.status === "ok" && payload.access_token) {
      const session = { access_token: String(payload.access_token), user: payload.user || {} };
      await writeGithubSession(session);
      return { signedIn: true, user: session.user };
    }
    throw new Error(payload.detail || "GitHub sent an unexpected reply. Try again.");
  }
  if (githubCancel) {
    return { signedIn: false, cancelled: true };
  }
  throw new Error("The GitHub code expired. Start again to get a new code.");
});

ipcMain.handle("github:cancel", () => {
  githubCancel = true;
  return true;
});

ipcMain.handle("github:logout", async () => {
  const session = await readGithubSession();
  if (session?.access_token) {
    try {
      const config = await readConfig();
      await githubRequest(config, "/api/v1/github/disconnect", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
        timeoutMs: 8000,
      });
    } catch {
      // Removing the local session is what matters.
    }
  }
  await fs.rm(githubSessionPath(), { force: true });
  return { signedIn: false };
});

ipcMain.handle("open:external", async (_event, { url }) => {
  if (typeof url !== "string" || !/^https:\/\//i.test(url)) {
    return false;
  }
  await shell.openExternal(url);
  return true;
});
