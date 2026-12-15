import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { app, safeStorage } from "electron";

import type {
  ProjectRecord,
  PublicSettings,
  SettingsPatch,
} from "../../shared/types";

export interface StoredAI {
  provider: "gemini" | "openai" | "local";
  model: string;
  baseUrl: string;
  keyEncrypted: string;
}

export interface StoredSettings {
  version: 1;
  projects: ProjectRecord[];
  activeProjectId: string | null;
  vscodePath: string | null;
  backgroundMonitoring: boolean;
  launchAtStartup: boolean;
  autoUpdate: boolean;
  ai: StoredAI;
}

function defaults(): StoredSettings {
  return {
    version: 1,
    projects: [],
    activeProjectId: null,
    vscodePath: null,
    backgroundMonitoring: true,
    launchAtStartup: false,
    autoUpdate: true,
    ai: {
      provider: "local",
      model: "",
      baseUrl: "http://127.0.0.1:11434/v1",
      keyEncrypted: "",
    },
  };
}

function atomicWrite(file: string, content: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, content, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(temp, file);
}

export function isInside(root: string, candidate: string): boolean {
  const relative = path.relative(path.resolve(root), path.resolve(candidate));
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

export function isUsableProjectRoot(root: string): boolean {
  const resolved = path.resolve(root);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) return false;
  if (resolved === path.parse(resolved).root) return false;
  if (resolved === path.resolve(os.homedir())) return false;
  return true;
}

export class SettingsStore {
  private readonly file: string;
  private state: StoredSettings;

  constructor(private readonly userDataDir: string) {
    this.file = path.join(userDataDir, "settings.json");
    this.state = this.load();
  }

  private load(): StoredSettings {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, "utf8")) as Partial<StoredSettings>;
      const base = defaults();
      const provider = ["gemini", "openai", "local"].includes(raw.ai?.provider ?? "")
        ? (raw.ai?.provider as StoredAI["provider"])
        : base.ai.provider;
      const projects: ProjectRecord[] = Array.isArray(raw.projects)
        ? raw.projects
            .filter(
              (project): project is ProjectRecord =>
                Boolean(
                  project &&
                    typeof project.id === "string" &&
                    typeof project.root === "string" &&
                    path.isAbsolute(project.root) &&
                    project.root !== path.parse(project.root).root &&
                    project.root !== path.resolve(os.homedir()) &&
                    project.root.trim(),
                ),
            )
            .map((project) => ({ ...project, monitor: project.monitor !== false }))
        : [];
      const activeProjectId =
        typeof raw.activeProjectId === "string" &&
        projects.some((project) => project.id === raw.activeProjectId)
          ? raw.activeProjectId
          : projects[0]?.id ?? null;
      return {
        version: 1,
        projects,
        activeProjectId,
        vscodePath: typeof raw.vscodePath === "string" ? raw.vscodePath : null,
        backgroundMonitoring:
          typeof raw.backgroundMonitoring === "boolean"
            ? raw.backgroundMonitoring
            : base.backgroundMonitoring,
        launchAtStartup:
          typeof raw.launchAtStartup === "boolean"
            ? raw.launchAtStartup
            : base.launchAtStartup,
        autoUpdate:
          typeof raw.autoUpdate === "boolean" ? raw.autoUpdate : base.autoUpdate,
        ai: {
          provider,
          model: typeof raw.ai?.model === "string" ? raw.ai.model : base.ai.model,
          baseUrl:
            typeof raw.ai?.baseUrl === "string" ? raw.ai.baseUrl : base.ai.baseUrl,
          keyEncrypted:
            typeof raw.ai?.keyEncrypted === "string"
              ? raw.ai.keyEncrypted
              : base.ai.keyEncrypted,
        },
      };
    } catch {
      return defaults();
    }
  }

  private persist(): void {
    atomicWrite(this.file, JSON.stringify(this.state, null, 2));
  }

  get(): StoredSettings {
    return structuredClone(this.state);
  }

  projects(): ProjectRecord[] {
    return this.state.projects.map((project) => ({ ...project }));
  }

  project(id: string): ProjectRecord | null {
    return this.state.projects.find((project) => project.id === id) ?? null;
  }

  activeProject(): ProjectRecord | null {
    if (!this.state.activeProjectId) return null;
    return this.project(this.state.activeProjectId);
  }

  addProject(root: string, name?: string): ProjectRecord {
    const resolved = fs.realpathSync(root);
    if (!isUsableProjectRoot(resolved)) {
      throw new Error("Choose a project folder, not your home folder or a drive root.");
    }
    const existing = this.state.projects.find(
      (project) => path.resolve(project.root).toLowerCase() === resolved.toLowerCase(),
    );
    if (existing) {
      this.state.activeProjectId = existing.id;
      this.persist();
      return existing;
    }
    const record: ProjectRecord = {
      id: crypto.randomUUID(),
      name: name || path.basename(resolved),
      root: resolved,
      addedAt: new Date().toISOString(),
      lastScanAt: null,
      monitor: true,
    };
    this.state.projects.push(record);
    this.state.activeProjectId = record.id;
    this.persist();
    return record;
  }

  removeProject(id: string): void {
    this.state.projects = this.state.projects.filter((project) => project.id !== id);
    if (this.state.activeProjectId === id) {
      this.state.activeProjectId = this.state.projects[0]?.id ?? null;
    }
    this.persist();
  }

  setActiveProject(id: string): void {
    if (!this.project(id)) throw new Error("Project not found.");
    this.state.activeProjectId = id;
    this.persist();
  }

  updateProject(id: string, patch: Partial<Pick<ProjectRecord, "monitor" | "lastScanAt">>): void {
    const project = this.state.projects.find((item) => item.id === id);
    if (!project) throw new Error("Project not found.");
    Object.assign(project, patch);
    this.persist();
  }

  patch(patch: SettingsPatch): void {
    if (typeof patch.backgroundMonitoring === "boolean") {
      this.state.backgroundMonitoring = patch.backgroundMonitoring;
    }
    if (typeof patch.launchAtStartup === "boolean") {
      this.state.launchAtStartup = patch.launchAtStartup;
    }
    if (typeof patch.autoUpdate === "boolean") {
      this.state.autoUpdate = patch.autoUpdate;
    }
    if (typeof patch.vscodePath === "string" || patch.vscodePath === null) {
      this.state.vscodePath = patch.vscodePath;
    }
    if (patch.ai) {
      if (
        patch.ai.provider &&
        ["gemini", "openai", "local"].includes(patch.ai.provider)
      ) {
        this.state.ai.provider = patch.ai.provider;
      }
      if (typeof patch.ai.model === "string") this.state.ai.model = patch.ai.model;
      if (typeof patch.ai.baseUrl === "string") this.state.ai.baseUrl = patch.ai.baseUrl;
    }
    this.persist();
  }

  setApiKey(apiKey: string): void {
    const key = apiKey.trim();
    if (!key) {
      this.state.ai.keyEncrypted = "";
      this.persist();
      return;
    }
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error(
        "Secure storage is not available, so Codle will not save the API key.",
      );
    }
    this.state.ai.keyEncrypted = safeStorage.encryptString(key).toString("base64");
    this.persist();
  }

  getApiKey(): string {
    if (!this.state.ai.keyEncrypted) return "";
    try {
      return safeStorage.decryptString(
        Buffer.from(this.state.ai.keyEncrypted, "base64"),
      );
    } catch {
      return "";
    }
  }

  hasKey(): boolean {
    return Boolean(this.state.ai.keyEncrypted);
  }

  publicSettings(): PublicSettings {
    return {
      backgroundMonitoring: this.state.backgroundMonitoring,
      launchAtStartup: this.state.launchAtStartup,
      autoUpdate: this.state.autoUpdate,
      vscodePath: this.state.vscodePath,
      ai: {
        provider: this.state.ai.provider,
        model: this.state.ai.model,
        baseUrl: this.state.ai.baseUrl,
        hasKey: this.hasKey(),
      },
    };
  }

  dataDir(): string {
    return this.userDataDir;
  }

  applyLoginItem(): void {
    if (process.platform === "linux") return;
    app.setLoginItemSettings({
      openAtLogin: this.state.launchAtStartup,
      openAsHidden: true,
      args: ["--hidden"],
    });
  }
}
