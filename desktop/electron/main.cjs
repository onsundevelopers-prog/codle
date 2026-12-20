const { app, BrowserWindow, Menu, dialog, ipcMain, safeStorage, shell } = require("electron");
const { spawn, execFile } = require("node:child_process");
const crypto = require("node:crypto");
const fsSync = require("node:fs");
const fs = require("node:fs/promises");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const {
  applyRepair,
  configDir,
  discoverExtensions,
  previewRepair,
  readConfig,
  scanFile,
  scanProject,
  testXaiKey,
  writeConfig,
  xaiChat,
} = require("@codle/core");

const APP_NAME = "Codle";
const WINDOW_BG = "#04100b";
const SOURCE_EXTENSIONS = ["py", "js", "jsx", "ts", "tsx", "css", "scss", "less", "html", "htm", "json"];

app.setName(APP_NAME);

let mainWindow = null;
let scanAbort = null;
let githubCancel = false;
// Local analysis engine. It runs on loopback with a token made for this run,
// so file checks need no account and no source code leaves the computer.
let coreRuntime = null;
let corePending = null;
// Local web server for the visual map window. It serves the built web app and
// forwards /api to the local engine with the per-run desktop token.
let mapServer = null;
let mapWindow = null;
const mapBrowserSessions = new Map();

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
    throw new Error("Codle's account service is not configured.");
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
    throw new Error(`Codle cannot reach its account service. Check your internet connection. (${reason})`);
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

/* Local engine discovery file ------------------------------------------- */

// The VS Code / Cursor extension reads this file to find the local engine.
// It holds the loopback URL and the per-run token, so only the current user
// may read it. It is removed when the engine stops.
function engineInfoPath() {
  return path.join(configDir(), "desktop-engine.json");
}

async function publishEngineInfo(runtime) {
  const file = engineInfoPath();
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const info = {
    url: runtime.url,
    token: runtime.token,
    pid: runtime.child?.pid ?? null,
    startedAt: new Date().toISOString(),
  };
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(info)}\n`, { mode: 0o600 });
  await fs.rename(tmp, file);
  try {
    await fs.chmod(file, 0o600);
  } catch {
    // Best effort on filesystems without POSIX modes.
  }
}

function removeEngineInfoSync(token) {
  const file = engineInfoPath();
  try {
    if (token && fsSync.existsSync(file)) {
      let raw = null;
      try {
        raw = JSON.parse(fsSync.readFileSync(file, "utf8"));
      } catch {
        raw = null;
      }
      if (raw && typeof raw.token === "string" && raw.token !== token) {
        return;
      }
    }
    fsSync.rmSync(file, { force: true });
  } catch {
    // Nothing to clear.
  }
}

/* Open in VS Code / Cursor ----------------------------------------------- */

const EDITOR_DEFS = [
  { id: "vscode", name: "VS Code" },
  { id: "cursor", name: "Cursor" },
];

function isExecutableFile(candidate) {
  try {
    const stat = fsSync.statSync(candidate);
    if (!stat.isFile()) {
      return false;
    }
    if (process.platform !== "win32") {
      fsSync.accessSync(candidate, fsSync.constants.X_OK);
    }
    return true;
  } catch {
    return false;
  }
}

function editorInstallPaths(id) {
  const home = os.homedir();
  if (process.platform === "darwin") {
    const bundle = id === "vscode" ? "Visual Studio Code.app" : "Cursor.app";
    const binary = id === "vscode" ? "code" : "cursor";
    return [
      `/Applications/${bundle}/Contents/Resources/app/bin/${binary}`,
      path.join(home, "Applications", bundle, "Contents", "Resources", "app", "bin", binary),
    ];
  }
  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
    const programFiles = process.env.ProgramFiles || "C:\\Program Files";
    const programFilesX86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    if (id === "vscode") {
      return [
        path.join(localAppData, "Programs", "Microsoft VS Code", "Code.exe"),
        path.join(programFiles, "Microsoft VS Code", "Code.exe"),
        path.join(programFilesX86, "Microsoft VS Code", "Code.exe"),
      ];
    }
    return [
      path.join(localAppData, "Programs", "cursor", "Cursor.exe"),
      path.join(localAppData, "Programs", "Cursor", "Cursor.exe"),
      path.join(programFiles, "Cursor", "Cursor.exe"),
    ];
  }
  if (id === "vscode") {
    return ["/usr/share/code/bin/code", "/usr/bin/code", "/snap/bin/code"];
  }
  return [
    "/usr/share/cursor/cursor",
    "/usr/bin/cursor",
    "/usr/local/bin/cursor",
    "/opt/Cursor/cursor",
    "/opt/cursor/cursor",
  ];
}

function findExecutableOnPath(names) {
  const rawPath = process.env.PATH || "";
  const extensions =
    process.platform === "win32"
      ? (process.env.PATHEXT || ".EXE;.CMD;.BAT;.COM").split(";").filter(Boolean)
      : [""];
  for (const dir of rawPath.split(path.delimiter)) {
    if (!dir) continue;
    for (const name of names) {
      const hasExtension = /\.[a-z0-9]+$/i.test(name);
      for (const ext of hasExtension ? [""] : extensions) {
        const full = path.join(dir, `${name}${ext}`);
        if (isExecutableFile(full)) {
          return full;
        }
      }
    }
  }
  return null;
}

function windowsExeForShim(shim, id) {
  if (process.platform !== "win32" || !/\.(cmd|bat)$/i.test(shim)) {
    return shim;
  }
  // A .cmd shim cannot be spawned without a shell. The real editor binary
  // sits in a parent folder (VS Code: bin/../Code.exe; Cursor:
  // resources/app/bin/../../../Cursor.exe), so prefer that.
  const exeName = id === "vscode" ? "Code.exe" : "Cursor.exe";
  let dir = path.dirname(shim);
  for (let depth = 0; depth < 5; depth += 1) {
    const candidate = path.join(dir, exeName);
    if (isExecutableFile(candidate)) {
      return candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return shim;
}

function findEditorCommand(id) {
  for (const candidate of editorInstallPaths(id)) {
    if (isExecutableFile(candidate)) {
      return candidate;
    }
  }
  if (process.platform === "win32") {
    const shim = findExecutableOnPath(
      id === "vscode" ? ["code.cmd", "code.exe", "code.bat"] : ["cursor.cmd", "cursor.exe", "cursor.bat"]
    );
    return shim ? windowsExeForShim(shim, id) : null;
  }
  return findExecutableOnPath([id === "vscode" ? "code" : "cursor"]);
}

function availableEditors() {
  return EDITOR_DEFS.filter((def) => findEditorCommand(def.id)).map(({ id, name }) => ({
    id,
    name,
  }));
}

async function openInEditor(payload = {}) {
  const { filePath, editor } = payload;
  const def = EDITOR_DEFS.find((item) => item.id === editor);
  if (!def) {
    throw new Error("Choose VS Code or Cursor.");
  }
  if (typeof filePath !== "string" || !filePath.trim()) {
    throw new Error("No file to open.");
  }
  let stat;
  try {
    stat = fsSync.statSync(filePath);
  } catch {
    throw new Error("The file is no longer at this path.");
  }
  if (!stat.isFile()) {
    throw new Error("The file is no longer at this path.");
  }
  const command = findEditorCommand(def.id);
  if (!command) {
    throw new Error(`${def.name} was not found on this computer.`);
  }
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(command)) {
    throw new Error(`${def.name} was found, but its app could not be located. Install ${def.name} again.`);
  }
  const line = Math.max(1, Math.trunc(Number(payload.line) || 1));
  const column = Math.max(1, Math.trunc(Number(payload.column) || 1));
  const child = spawn(command, ["--goto", `${filePath}:${line}:${column}`], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  await new Promise((resolve, reject) => {
    child.once("error", () => reject(new Error(`Could not start ${def.name}.`)));
    child.once("spawn", () => resolve());
  });
  child.unref();
  return { ok: true, editor: def.name };
}

/* Local analysis engine ------------------------------------------------- */

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function packagedCorePath() {
  const name = process.platform === "win32" ? "codle-core.exe" : "codle-core";
  return path.join(process.resourcesPath, "core", name);
}

function devCoreCommand() {
  const backendDir = path.resolve(__dirname, "..", "..", "backend");
  const venvPython =
    process.platform === "win32"
      ? path.join(backendDir, ".venv", "Scripts", "python.exe")
      : path.join(backendDir, ".venv", "bin", "python");
  const python =
    process.env.CODLE_CORE_PYTHON ||
    (fsSync.existsSync(venvPython) ? venvPython : process.platform === "win32" ? "python" : "python3");
  return { command: python, args: [path.join(backendDir, "codle_core.py")], cwd: backendDir };
}

function stopCoreChild(child) {
  if (!child || child.exitCode !== null) {
    return;
  }
  if (process.platform === "win32") {
    try {
      execFile("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true }, () => undefined);
    } catch {
      try {
        child.kill();
      } catch {
        // The process already ended.
      }
    }
    return;
  }
  try {
    child.kill("SIGTERM");
  } catch {
    // The process already ended.
  }
  const timer = setTimeout(() => {
    if (child.exitCode === null) {
      try {
        child.kill("SIGKILL");
      } catch {
        // The process already ended.
      }
    }
  }, 1500);
  timer.unref?.();
}

async function launchCore() {
  if (coreRuntime) {
    if (coreRuntime.child) {
      stopCoreChild(coreRuntime.child);
    }
    removeEngineInfoSync(coreRuntime.token);
  }
  coreRuntime = null;
  // Remove a stale file left by a crashed run so the editor never reads it.
  removeEngineInfoSync();

  if (!app.isPackaged && process.env.CODLE_CORE_URL) {
    // QA or local development can point at a core that is already running.
    coreRuntime = {
      url: String(process.env.CODLE_CORE_URL).replace(/\/+$/, ""),
      token: String(process.env.CODLE_CORE_TOKEN || ""),
      child: null,
    };
    if (coreRuntime.token) {
      await publishEngineInfo(coreRuntime).catch(() => undefined);
    }
    return coreRuntime;
  }

  const port = await freePort();
  const token = crypto.randomBytes(32).toString("hex");
  const userData = app.getPath("userData");
  await fs.mkdir(userData, { recursive: true });

  let command;
  let args = [];
  let cwd = userData;
  if (app.isPackaged) {
    command = packagedCorePath();
    if (!fsSync.existsSync(command)) {
      throw new Error("The local Codle engine is missing from this build. Install Codle again.");
    }
  } else {
    const dev = devCoreCommand();
    command = dev.command;
    args = dev.args;
    cwd = dev.cwd;
  }

  const env = {
    ...process.env,
    CODLE_ENV: "development",
    CODLE_LOCAL_MODE: "true",
    CODLE_LOCAL_TOKEN: token,
    CODLE_SECRET_KEY: crypto.randomBytes(32).toString("hex"),
    CODLE_PORT: String(port),
    CODLE_DB_PATH: path.join(userData, "core.db"),
    CODLE_LOCAL_AI_ENABLED: "false",
    CODLE_ALLOW_DEV_ANALYZE: "false",
    CODLE_DATABASE_URL: "",
    CODLE_GEMINI_API_KEY: "",
    CODLE_OPENAI_API_KEY: "",
    PYTHONUNBUFFERED: "1",
    PYTHONNOUSERSITE: "1",
  };

  let stderr = "";
  const child = spawn(command, args, {
    cwd,
    env,
    windowsHide: true,
    stdio: ["ignore", "ignore", "pipe"],
  });
  child.stderr?.on("data", (chunk) => {
    stderr = `${stderr}${chunk.toString()}`.slice(-2400);
  });
  child.on("error", (error) => {
    stderr = `${stderr}\n${error.message}`.slice(-2400);
  });
  child.on("exit", () => {
    if (coreRuntime?.child === child) {
      coreRuntime = null;
      removeEngineInfoSync(token);
    }
  });

  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      const detail = stderr.trim().split("\n").slice(-3).join(" ").slice(0, 300);
      throw new Error(`The local Codle engine stopped before it was ready.${detail ? ` ${detail}` : ""}`);
    }
    try {
      const response = await fetch(`${url}/health/live`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) {
        coreRuntime = { url, token, child };
        await publishEngineInfo(coreRuntime).catch(() => undefined);
        return coreRuntime;
      }
    } catch {
      // The engine is still starting.
    }
    await delay(150);
  }
  stopCoreChild(child);
  throw new Error("The local Codle engine did not start in time.");
}

async function ensureCore() {
  if (coreRuntime?.url) {
    return coreRuntime;
  }
  if (!corePending) {
    corePending = launchCore().finally(() => {
      corePending = null;
    });
  }
  return corePending;
}

async function withCore(task) {
  const runtime = await ensureCore();
  const backend = { baseUrl: runtime.url, token: runtime.token };
  try {
    return await task(backend);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/fetch failed|ECONNREFUSED|ECONNRESET|socket hang up|other side closed/i.test(message)) {
      throw new Error("The local Codle engine stopped. Try again.");
    }
    throw error;
  }
}

/* Visual map window ----------------------------------------------------- */

const WEB_MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

function webDistDir() {
  if (process.env.CODLE_WEB_DIST) {
    return path.resolve(process.env.CODLE_WEB_DIST);
  }
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "web");
  }
  return path.resolve(__dirname, "..", "..", "web", "dist");
}

function scriptJson(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

function sendMapJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(body);
}

function pruneMapBrowserSessions() {
  const now = Date.now();
  for (const [key, session] of mapBrowserSessions) {
    if (!session || session.expiresAt <= now) {
      mapBrowserSessions.delete(key);
    }
  }
}

function serveStaticMapFile(req, res, root, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad request.");
    return;
  }
  if (decoded.includes("\0")) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad request.");
    return;
  }
  const relative = decoded.replace(/^\/+/, "");
  const indexFile = path.join(root, "index.html");
  let file = path.resolve(root, relative);
  if (file !== root && !file.startsWith(`${root}${path.sep}`)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden.");
    return;
  }
  let stat = null;
  try {
    stat = fsSync.statSync(file);
  } catch {
    stat = null;
  }
  if (!stat || !stat.isFile()) {
    // Unknown routes go to the app shell; missing assets stay 404.
    if (path.extname(relative)) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found.");
      return;
    }
    file = indexFile;
    try {
      stat = fsSync.statSync(file);
    } catch {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found.");
      return;
    }
  }
  const ext = path.extname(file).toLowerCase();
  const isIndex = file === indexFile;
  res.writeHead(200, {
    "Content-Type": WEB_MIME[ext] || "application/octet-stream",
    "Content-Length": stat.size,
    "Cache-Control": isIndex ? "no-store" : "public, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  const stream = fsSync.createReadStream(file);
  stream.on("error", () => res.destroy());
  stream.pipe(res);
}

async function proxyMapApi(req, res) {
  let runtime;
  try {
    runtime = await ensureCore();
  } catch {
    sendMapJson(res, 503, { detail: "The local Codle engine is not ready." });
    return;
  }
  if (req.headers.authorization !== `Bearer ${runtime.token}`) {
    sendMapJson(res, 401, { detail: "Missing or invalid local session." });
    return;
  }
  let target;
  try {
    target = new URL(req.url || "/", runtime.url);
  } catch {
    sendMapJson(res, 400, { detail: "Invalid request." });
    return;
  }
  if (target.origin !== new URL(runtime.url).origin || !target.pathname.startsWith("/api/")) {
    sendMapJson(res, 400, { detail: "Invalid request." });
    return;
  }
  const headers = {};
  for (const name of ["authorization", "content-type", "accept"]) {
    if (req.headers[name]) {
      headers[name] = req.headers[name];
    }
  }
  const upstream = http.request(target, { method: req.method, headers }, (up) => {
    const out = {
      "Content-Type": up.headers["content-type"] || "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    };
    if (up.headers["content-disposition"]) {
      out["Content-Disposition"] = up.headers["content-disposition"];
    }
    if (up.headers["content-length"]) {
      out["Content-Length"] = up.headers["content-length"];
    }
    res.writeHead(up.statusCode || 502, out);
    up.pipe(res);
  });
  upstream.on("error", () => {
    if (!res.headersSent) {
      sendMapJson(res, 502, { detail: "The local Codle engine is not available." });
    } else {
      res.destroy();
    }
  });
  req.pipe(upstream);
}

function serveMapBrowserSession(req, res, requestUrl) {
  if (req.method !== "GET") {
    sendMapJson(res, 405, { detail: "Method not allowed." });
    return;
  }
  pruneMapBrowserSessions();
  const key = requestUrl.searchParams.get("key") || "";
  const session = key ? mapBrowserSessions.get(key) : null;
  if (session) {
    mapBrowserSessions.delete(key);
  }
  if (!session) {
    res.writeHead(404, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(
      "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>Codle</title></head><body><p>This map link expired or was already used. Open the map from the Codle desktop app again.</p></body></html>"
    );
    return;
  }
  const next =
    typeof session.next === "string" && session.next.startsWith("/") && !session.next.startsWith("//")
      ? session.next
      : "/";
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Codle — opening map</title></head>
<body><p>Opening the map…</p><script>
try {
  localStorage.removeItem("codle.session.v1");
  localStorage.setItem("codle.local.v1", ${scriptJson(session.token)});
  location.replace(${scriptJson(next)});
} catch (error) {
  document.body.textContent = "Codle could not start the map session in this browser.";
}
</script></body></html>`;
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(html);
}

async function handleMapRequest(req, res, root) {
  const requestUrl = new URL(req.url || "/", "http://127.0.0.1");
  if (requestUrl.pathname.startsWith("/api/")) {
    await proxyMapApi(req, res);
    return;
  }
  if (requestUrl.pathname === "/__desktop/session") {
    serveMapBrowserSession(req, res, requestUrl);
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method not allowed.");
    return;
  }
  serveStaticMapFile(req, res, root, requestUrl.pathname);
}

async function startMapServer() {
  if (mapServer) {
    return mapServer;
  }
  const root = webDistDir();
  if (!fsSync.existsSync(path.join(root, "index.html"))) {
    throw new Error(
      "The visual map screen is not built yet. Run `npm run build` in the web folder, then start Codle again."
    );
  }
  const server = http.createServer((req, res) => {
    void handleMapRequest(req, res, root).catch(() => {
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      }
      res.end("The map screen could not complete this request.");
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  mapServer = { server, url: `http://127.0.0.1:${port}`, root };
  return mapServer;
}

async function coreRequestJson(backend, method, pathname, body, options = {}) {
  let response;
  try {
    response = await fetch(`${backend.baseUrl}${pathname}`, {
      method,
      headers: {
        Authorization: `Bearer ${backend.token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(options.timeoutMs ?? 120000),
    });
  } catch (error) {
    const timeout = error && (error.name === "TimeoutError" || error.name === "AbortError");
    throw new Error(
      timeout
        ? options.timeoutMessage || "The local Codle engine took too long to answer. Try again."
        : "The local Codle engine stopped. Try again."
    );
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const detail = data && typeof data.detail === "string" ? data.detail : "";
    throw new Error(detail || `The map request failed (HTTP ${response.status}).`);
  }
  return data;
}

function getMapWindow(origin) {
  if (mapWindow && !mapWindow.isDestroyed()) {
    return mapWindow;
  }
  mapWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 980,
    minHeight: 640,
    show: false,
    backgroundColor: WINDOW_BG,
    title: "Codle — Visual map",
    icon: path.join(__dirname, "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "map-preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  mapWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });
  mapWindow.webContents.on("will-navigate", (event, url) => {
    if (url !== origin && !url.startsWith(`${origin}/`)) {
      event.preventDefault();
    }
  });
  mapWindow.on("closed", () => {
    mapWindow = null;
    // A map may have been deleted or edited in the map window. Refresh the
    // saved list on the welcome screen.
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send("maps:changed");
    }
  });
  return mapWindow;
}

async function showMapWindow(server, workspaceId) {
  const win = getMapWindow(server.url);
  await win.loadURL(`${server.url}/workspaces/${encodeURIComponent(workspaceId)}`);
  if (win.isMinimized()) {
    win.restore();
  }
  win.show();
  win.focus();
}

function savedMapName(item) {
  if (typeof item.name === "string" && item.name.trim()) {
    return item.name.trim();
  }
  const root = typeof item.root_path === "string" ? item.root_path.replace(/[\\/]+$/, "") : "";
  return root.split(/[\\/]/).pop() || "Map";
}

// Saved maps live in the local engine database (core.db in userData), so they
// are still there after the app restarts. Only local folder maps are listed.
async function listSavedMaps() {
  return withCore(async (backend) => {
    const listing = await coreRequestJson(backend, "GET", "/api/v1/workspaces");
    const items = Array.isArray(listing && listing.workspaces) ? listing.workspaces : [];
    return items
      .filter((item) => item && typeof item.id === "string" && item.source === "local")
      .map((item) => ({
        id: item.id,
        name: savedMapName(item),
        root: typeof item.root_path === "string" ? item.root_path : "",
        updatedAt: typeof item.updated_at === "string" ? item.updated_at : "",
        boards: Number(item.board_count) || 0,
        cards: Number(item.card_count) || 0,
      }));
  });
}

async function openVisualMap(root) {
  if (typeof root !== "string" || !root.trim()) {
    throw new Error("Choose a folder first.");
  }
  let resolved;
  try {
    resolved = fsSync.realpathSync(root);
  } catch {
    throw new Error("The folder is not available.");
  }
  const server = await startMapServer();
  return withCore(async (backend) => {
    const samePath = (value) =>
      typeof value === "string" &&
      (process.platform === "win32"
        ? path.resolve(value).toLowerCase() === resolved.toLowerCase()
        : path.resolve(value) === resolved);
    const listing = await coreRequestJson(backend, "GET", "/api/v1/workspaces");
    let workspace = (listing.workspaces || []).find(
      (item) => item && item.source === "local" && samePath(item.root_path)
    );
    if (!workspace) {
      workspace = await coreRequestJson(
        backend,
        "POST",
        "/api/v1/workspaces/local",
        { root_path: resolved },
        { timeoutMessage: "The folder took too long to map. Try a smaller folder." }
      );
    }
    const workspaceId = workspace && typeof workspace.id === "string" ? workspace.id : "";
    if (!workspaceId) {
      throw new Error("The visual map could not be created.");
    }
    await showMapWindow(server, workspaceId);
    return { opened: true, workspaceId };
  });
}

async function openSavedMap(workspaceId) {
  const id = typeof workspaceId === "string" ? workspaceId : "";
  if (!/^[a-z0-9_-]{1,80}$/i.test(id)) {
    throw new Error("The map address is not valid.");
  }
  const server = await startMapServer();
  // Ensure the local engine is up before the map page asks its preload for the
  // session token. Without the token the page would fall back to web sign-in.
  return withCore(async () => {
    await showMapWindow(server, id);
    return { opened: true, workspaceId: id };
  });
}

/* Window and menu ------------------------------------------------------- */

function createWindow() {
  const isMac = process.platform === "darwin";
  mainWindow = new BrowserWindow({
    width: 1060,
    height: 720,
    minWidth: 940,
    minHeight: 660,
    show: false,
    backgroundColor: WINDOW_BG,
    title: APP_NAME,
    icon: path.join(__dirname, "icon.png"),
    frame: isMac,
    titleBarStyle: isMac ? "hiddenInset" : undefined,
    trafficLightPosition: isMac ? { x: 20, y: 21 } : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.once("ready-to-show", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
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

function setupMenu() {
  if (process.platform !== "darwin") {
    Menu.setApplicationMenu(null);
    return;
  }
  app.setAboutPanelOptions({
    applicationName: APP_NAME,
    applicationVersion: app.getVersion(),
    copyright: "Codle",
  });
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: APP_NAME,
        submenu: [
          { role: "about" },
          { type: "separator" },
          { role: "hide" },
          { role: "hideOthers" },
          { role: "unhide" },
          { type: "separator" },
          { role: "quit" },
        ],
      },
      {
        label: "Edit",
        submenu: [
          { role: "undo" },
          { role: "redo" },
          { type: "separator" },
          { role: "cut" },
          { role: "copy" },
          { role: "paste" },
          { role: "selectAll" },
        ],
      },
      {
        label: "Window",
        submenu: [{ role: "minimize" }, { role: "zoom" }, { type: "separator" }, { role: "front" }],
      },
    ])
  );
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    setupMenu();
    createWindow();
    // Start the engine during the welcome screen so the first file check is fast.
    void ensureCore().catch(() => undefined);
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
}

app.on("before-quit", () => {
  if (coreRuntime) {
    if (coreRuntime.child) {
      stopCoreChild(coreRuntime.child);
    }
    removeEngineInfoSync(coreRuntime.token);
  }
  coreRuntime = null;
  if (mapServer) {
    try {
      mapServer.server.close();
    } catch {
      // The server is already closed.
    }
    mapServer = null;
  }
  mapBrowserSessions.clear();
});
process.on("exit", () => {
  if (coreRuntime) {
    if (coreRuntime.child) {
      stopCoreChild(coreRuntime.child);
    }
    removeEngineInfoSync(coreRuntime.token);
  }
});

/* IPC ------------------------------------------------------------------- */

ipcMain.handle("app:info", async () => ({
  version: app.getVersion(),
  platform: process.platform,
  config: await readConfig(),
  userData: app.getPath("userData"),
}));

ipcMain.handle("file:choose", async () => {
  if (process.env.CODLE_QA_FILE) {
    return process.env.CODLE_QA_FILE;
  }
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Open a file",
    properties: ["openFile"],
    filters: [
      { name: "Code files", extensions: SOURCE_EXTENSIONS },
      { name: "All files", extensions: ["*"] },
    ],
  });
  return result.canceled ? null : result.filePaths[0] || null;
});

ipcMain.handle("folder:choose", async () => {
  if (process.env.CODLE_QA_FOLDER) {
    return process.env.CODLE_QA_FOLDER;
  }
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Choose a folder",
    properties: ["openDirectory"],
  });
  return result.canceled ? null : result.filePaths[0] || null;
});

ipcMain.handle("file:scan", async (_event, payload = {}) => {
  const { filePath } = payload;
  if (typeof filePath !== "string" || !filePath.trim()) {
    throw new Error("Choose a file to check.");
  }
  return withCore((backend) => scanFile(filePath, { backend }));
});

ipcMain.handle("project:scan", async (_event, payload = {}) => {
  const { root } = payload;
  if (typeof root !== "string" || !root.trim()) {
    throw new Error("Choose a folder to scan.");
  }
  if (scanAbort) {
    throw new Error("A scan is already running.");
  }
  return withCore(async (backend) => {
    const controller = new AbortController();
    scanAbort = controller;
    try {
      return await scanProject(root, {
        backend,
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
});

ipcMain.handle("scan:cancel", () => {
  if (scanAbort) {
    scanAbort.abort();
    return true;
  }
  return false;
});

ipcMain.handle("repair:preview", async (_event, payload = {}) => {
  const { root, finding } = payload;
  const file = resolveProjectFile(root, finding?.file);
  return withCore((backend) => previewRepair(file, finding, backend));
});

ipcMain.handle("repair:confirm", async (_event, payload = {}) => {
  // Automated QA cannot click a native dialog. This hook exists only in dev
  // sessions that set the variable on purpose.
  if (process.env.CODLE_QA_AUTO_CONFIRM === "1") {
    return true;
  }
  const response = await dialog.showMessageBox(mainWindow, {
    type: "warning",
    buttons: ["Apply fix", "Cancel"],
    defaultId: 0,
    cancelId: 1,
    title: typeof payload.title === "string" ? payload.title : "Apply this fix?",
    message: typeof payload.message === "string" ? payload.message : "Apply this fix to the file?",
    detail: typeof payload.detail === "string" ? payload.detail : "",
    noLink: true,
  });
  return response.response === 0;
});

ipcMain.handle("repair:apply", async (_event, payload = {}) => {
  const { root, finding, expectedOriginalHash } = payload;
  const file = resolveProjectFile(root, finding?.file);
  return withCore(async (backend) => {
    let preview;
    try {
      preview = await previewRepair(file, finding, backend);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Could not verify the repair: ${message}. The file was not changed.`);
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
        error: "The file changed after the preview. Preview the fix again. The file was not changed.",
      };
    }
    return applyRepair(preview, backend);
  });
});

ipcMain.handle("extensions:scan", () => discoverExtensions());

ipcMain.handle("engine:health", async () => {
  try {
    await ensureCore();
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle("settings:get", () => readConfig());

ipcMain.handle("settings:set", async (_event, payload = {}) => {
  const { config } = payload;
  if (!config || typeof config !== "object") {
    throw new Error("Invalid settings.");
  }
  return writeConfig({
    backendUrl: String(config.backendUrl || ""),
    xaiModel: String(config.xaiModel || ""),
  });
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

ipcMain.handle("secrets:save", async (_event, payload = {}) => {
  const { key } = payload;
  if (!secureStorageAvailable()) {
    throw new Error(
      "OS secure storage is not available. Codle will not write a plaintext key. Enable a system keyring and try again."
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

ipcMain.handle("ai:explain", async (_event, payload = {}) => {
  const { finding } = payload;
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
      // The sheet shows the address as a fallback.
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

ipcMain.handle("open:external", async (_event, payload = {}) => {
  const { url } = payload;
  if (typeof url !== "string" || !/^https:\/\//i.test(url)) {
    return false;
  }
  await shell.openExternal(url);
  return true;
});

ipcMain.handle("editors:list", () => availableEditors());

ipcMain.handle("editor:open", (_event, payload = {}) => openInEditor(payload));

ipcMain.handle("window:minimize", () => {
  mainWindow?.minimize();
  return true;
});

ipcMain.handle("window:toggleMaximize", () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }
  return true;
});

ipcMain.handle("window:close", () => {
  mainWindow?.close();
  return true;
});

ipcMain.handle("maps:saved", () => listSavedMaps());

ipcMain.handle("map:open", async (_event, payload = {}) => openVisualMap(payload.root));

ipcMain.handle("map:open-saved", async (_event, payload = {}) => openSavedMap(payload.workspaceId));

ipcMain.on("web:session", (event) => {
  if (
    mapWindow &&
    !mapWindow.isDestroyed() &&
    event.sender === mapWindow.webContents &&
    coreRuntime?.token
  ) {
    event.returnValue = { token: coreRuntime.token };
    return;
  }
  event.returnValue = null;
});

ipcMain.handle("web:open-in-browser", async (event, payload = {}) => {
  if (!mapWindow || mapWindow.isDestroyed() || event.sender !== mapWindow.webContents) {
    throw new Error("Not allowed.");
  }
  const workspaceId = String(payload.workspaceId || "");
  if (!/^[a-z0-9_-]{1,80}$/i.test(workspaceId)) {
    throw new Error("The map address is not valid.");
  }
  const runtime = await ensureCore();
  if (!mapServer) {
    throw new Error("The map screen is not ready.");
  }
  pruneMapBrowserSessions();
  const key = crypto.randomBytes(24).toString("hex");
  mapBrowserSessions.set(key, {
    token: runtime.token,
    next: `/workspaces/${encodeURIComponent(workspaceId)}`,
    expiresAt: Date.now() + 120000,
  });
  await shell.openExternal(`${mapServer.url}/__desktop/session?key=${key}`);
  return { ok: true };
});

ipcMain.handle("web:close", (event) => {
  if (mapWindow && !mapWindow.isDestroyed() && event.sender === mapWindow.webContents) {
    mapWindow.close();
    return true;
  }
  return false;
});
