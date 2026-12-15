import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

import type { CoreStatus } from "../../shared/types";

interface BackendOptions {
  userDataDir: string;
  backendDir: string;
  resourcesPath: string;
  isPackaged: boolean;
  ai: {
    provider: "gemini" | "openai" | "local";
    model: string;
    baseUrl: string;
    apiKey: string;
  };
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => (port ? resolve(port) : reject(new Error("No free port."))));
    });
  });
}

function loopbackBaseUrl(value: string): string {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (!["127.0.0.1", "localhost", "::1"].includes(host)) return "http://127.0.0.1:11434/v1";
    return value.replace(/\/+$/, "");
  } catch {
    return "http://127.0.0.1:11434/v1";
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class BackendSupervisor {
  private child: ChildProcess | null = null;
  private port = 0;
  private token = "";
  private state: CoreStatus["state"] = "stopped";
  private error: string | null = null;
  private stopping = false;
  private starting: Promise<void> | null = null;
  private readonly logPath: string;
  private logStream: fs.WriteStream | null = null;

  constructor(private readonly options: BackendOptions) {
    this.logPath = path.join(options.userDataDir, "logs", "backend.log");
  }

  getStatus(): CoreStatus {
    return { state: this.state, error: this.error, logPath: this.logPath };
  }

  endpoint(): { baseUrl: string; token: string } | null {
    if (this.state !== "ready" || !this.port || !this.token) return null;
    return { baseUrl: `http://127.0.0.1:${this.port}`, token: this.token };
  }

  async restart(options: Partial<BackendOptions>): Promise<CoreStatus> {
    Object.assign(this.options, options);
    await this.start();
    return this.getStatus();
  }

  async start(): Promise<void> {
    if (this.starting) return this.starting;
    this.starting = this.startInternal().finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  private async startInternal(): Promise<void> {
    await this.stop();
    this.state = "starting";
    this.error = null;
    this.stopping = false;
    try {
      this.port = await freePort();
      this.token = crypto.randomBytes(32).toString("hex");
      fs.mkdirSync(path.dirname(this.logPath), { recursive: true });
      try {
        if (fs.statSync(this.logPath).size > 5 * 1024 * 1024) {
          fs.renameSync(this.logPath, `${this.logPath}.1`);
        }
      } catch {
        // No previous log.
      }
      this.logStream = fs.createWriteStream(this.logPath, { flags: "a" });
      this.logStream.on("error", () => {
        // A log write failure must not stop the core.
      });
      this.logStream.write(`\n--- Codle core start ${new Date().toISOString()} ---\n`);

      const env: NodeJS.ProcessEnv = { ...process.env };
      for (const key of Object.keys(env)) {
        if (key.startsWith("CODLE_") || key === "VERCEL") delete env[key];
      }
      const localAi = loopbackBaseUrl(this.options.ai.baseUrl);
      const useLocal = this.options.ai.provider === "local" || !this.options.ai.apiKey;
      Object.assign(env, {
        CODLE_ENV: "development",
        CODLE_PORT: String(this.port),
        CODLE_LOCAL_MODE: "true",
        CODLE_LOCAL_TOKEN: this.token,
        CODLE_SECRET_KEY: crypto.randomBytes(32).toString("hex"),
        CODLE_ALLOW_DEV_ANALYZE: "false",
        CODLE_DB_PATH: path.join(this.options.userDataDir, "codle.db"),
        CODLE_CORS_ORIGINS: `http://127.0.0.1:${this.port}`,
        CODLE_WEB_URL: `http://127.0.0.1:${this.port}`,
        CODLE_RATE_LIMIT_AI_PER_HOUR: "500",
        CODLE_RATE_LIMIT_REQUESTS_PER_HOUR: "20000",
        CODLE_LOCAL_AI_ENABLED: useLocal ? "true" : "false",
        CODLE_LOCAL_AI_BASE_URL: localAi,
        CODLE_LOCAL_AI_MODEL: this.options.ai.model,
        PYTHONUNBUFFERED: "1",
      });

      if (this.options.ai.provider === "gemini" && this.options.ai.apiKey) {
        env.CODLE_GEMINI_API_KEY = this.options.ai.apiKey;
        env.CODLE_GEMINI_MODEL = this.options.ai.model || "gemini-flash-lite-latest";
      } else if (this.options.ai.provider === "openai" && this.options.ai.apiKey) {
        env.CODLE_OPENAI_API_KEY = this.options.ai.apiKey;
        env.CODLE_OPENAI_MODEL = this.options.ai.model || "gpt-4o-mini";
      }

      let command: string;
      let args: string[];
      let cwd: string;
      if (this.options.isPackaged) {
        const core = path.join(
          this.options.resourcesPath,
          "backend",
          process.platform === "win32" ? "codle-core.exe" : "codle-core",
        );
        if (!fs.existsSync(core)) {
          throw new Error(
            `The local core is missing from this build (${core}). Reinstall Codle.`,
          );
        }
        command = core;
        args = [];
        cwd = path.dirname(core);
      } else {
        command =
          process.env.CODLE_PYTHON ||
          (process.platform === "win32" ? "python" : "python3");
        args = [
          "-m",
          "uvicorn",
          "app.main:app",
          "--host",
          "127.0.0.1",
          "--port",
          String(this.port),
          "--log-level",
          "warning",
        ];
        cwd = this.options.backendDir;
        if (!fs.existsSync(path.join(cwd, "app", "main.py"))) {
          throw new Error(
            `The backend folder was not found at ${cwd}. Run Codle from the repository or build the local core.`,
          );
        }
      }

      const child = spawn(command, args, {
        cwd,
        env,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
      this.child = child;
      if (this.logStream) {
        child.stdout?.pipe(this.logStream, { end: false });
        child.stderr?.pipe(this.logStream, { end: false });
      }
      child.on("error", (error) => {
        this.state = "failed";
        this.error = `The local core could not start: ${error.message}`;
      });
      child.on("exit", (code) => {
        if (this.stopping) return;
        this.state = "failed";
        this.error = `The local core exited (code ${code ?? "unknown"}). See the log.`;
        this.child = null;
      });

      const startedAt = Date.now();
      while (Date.now() - startedAt < 30_000) {
        if ((this.state as CoreStatus["state"]) === "failed") return;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1200);
        try {
          const response = await fetch(`http://127.0.0.1:${this.port}/health/live`, {
            signal: controller.signal,
          });
          if (response.ok) {
            this.state = "ready";
            this.error = null;
            return;
          }
        } catch {
          // Not listening yet.
        } finally {
          clearTimeout(timer);
        }
        await sleep(250);
      }
      throw new Error("The local core did not answer within 30 seconds.");
    } catch (error) {
      this.state = "failed";
      this.error = error instanceof Error ? error.message : "The local core failed to start.";
      this.stopChild();
    }
  }

  private stopChild(): void {
    const child = this.child;
    this.child = null;
    if (!child) return;
    if (process.platform === "win32" && child.pid) {
      try {
        const killer = spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
          windowsHide: true,
          stdio: "ignore",
        });
        killer.on("error", () => child.kill());
      } catch {
        child.kill();
      }
    } else {
      child.kill("SIGTERM");
      setTimeout(() => {
        if (!child.killed) child.kill("SIGKILL");
      }, 2000).unref();
    }
  }

  async stop(): Promise<void> {
    this.stopping = true;
    this.stopChild();
    if (this.logStream) {
      this.logStream.end();
      this.logStream = null;
    }
    this.port = 0;
    this.token = "";
    if (this.state !== "failed") this.state = "stopped";
  }

  async request<T>(endpoint: string, init: RequestInit = {}): Promise<T> {
    const target = this.endpoint();
    if (!target) {
      throw new Error(this.error || "The local core is not ready.");
    }
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${target.token}`);
    if (init.body) headers.set("Content-Type", "application/json");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90_000);
    try {
      const response = await fetch(`${target.baseUrl}${endpoint}`, {
        ...init,
        headers,
        signal: controller.signal,
      });
      const text = await response.text();
      let payload: unknown = null;
      try {
        payload = text ? JSON.parse(text) : null;
      } catch {
        payload = { detail: text.slice(0, 500) };
      }
      if (!response.ok) {
        const detail =
          payload && typeof payload === "object" && "detail" in payload
            ? String((payload as { detail: unknown }).detail)
            : `The local core returned ${response.status}.`;
        throw new Error(detail);
      }
      return payload as T;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error("The local core took too long to answer.");
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}
