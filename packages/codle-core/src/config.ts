import { promises as fs } from "node:fs";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";

import type { AppConfig, RepairHistoryEntry, ScanResult } from "./types";

export const DEFAULT_CONFIG: AppConfig = {
  backendUrl: "https://codle-snowy.vercel.app",
  xaiModel: "grok-4",
};

export function configDir(): string {
  if (process.env.CODLE_CONFIG_DIR) {
    return path.resolve(process.env.CODLE_CONFIG_DIR);
  }
  if (process.platform === "win32") {
    return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "codle");
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "codle");
  }
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "codle");
}

export function configPath(): string {
  return path.join(configDir(), "config.json");
}

export function scanCacheDir(): string {
  return path.join(configDir(), "scans");
}

export function backupDir(): string {
  return path.join(configDir(), "backups");
}

export function historyPath(): string {
  return path.join(configDir(), "repairs.jsonl");
}

async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
}

function normalizeBackendUrl(value: unknown): string {
  if (typeof value !== "string" || !/^https?:\/\//i.test(value)) {
    return DEFAULT_CONFIG.backendUrl;
  }
  return value.replace(/\/+$/, "");
}

export async function readConfig(): Promise<AppConfig> {
  try {
    const raw = JSON.parse(await fs.readFile(configPath(), "utf8")) as Partial<AppConfig>;
    return {
      backendUrl: normalizeBackendUrl(raw.backendUrl),
      xaiModel: typeof raw.xaiModel === "string" && raw.xaiModel.trim() ? raw.xaiModel : DEFAULT_CONFIG.xaiModel,
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export async function writeConfig(config: AppConfig): Promise<AppConfig> {
  const next: AppConfig = {
    backendUrl: normalizeBackendUrl(config.backendUrl),
    xaiModel: config.xaiModel.trim() || DEFAULT_CONFIG.xaiModel,
  };
  await ensureDir(configDir());
  await fs.writeFile(configPath(), `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  return next;
}

function scanCachePath(root: string): string {
  const digest = createHash("sha256").update(path.resolve(root)).digest("hex").slice(0, 24);
  return path.join(scanCacheDir(), `${digest}.json`);
}

export async function saveScanCache(root: string, result: ScanResult): Promise<string> {
  await ensureDir(scanCacheDir());
  const file = scanCachePath(root);
  await fs.writeFile(file, `${JSON.stringify(result, null, 2)}\n`, { mode: 0o600 });
  return file;
}

export async function loadScanCache(root: string): Promise<ScanResult | null> {
  try {
    const result = JSON.parse(await fs.readFile(scanCachePath(root), "utf8")) as ScanResult;
    if (!result || !Array.isArray(result.findings)) {
      return null;
    }
    return result;
  } catch {
    return null;
  }
}

export async function appendRepairHistory(entry: RepairHistoryEntry): Promise<void> {
  await ensureDir(configDir());
  await fs.appendFile(historyPath(), `${JSON.stringify(entry)}\n`, { mode: 0o600 });
}
