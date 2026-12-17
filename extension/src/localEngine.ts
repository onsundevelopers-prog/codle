import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

export interface LocalEngineInfo {
  url: string;
  token: string;
}

/**
 * The Codle desktop app writes desktop-engine.json after its local engine is
 * ready and removes it when the app quits. The file holds the loopback URL and
 * the per-run token. It lives in the same config folder as the Codle CLI and
 * desktop settings.
 */
export function configDir(): string {
  if (process.env.CODLE_CONFIG_DIR) {
    return path.resolve(process.env.CODLE_CONFIG_DIR);
  }
  if (process.platform === "win32") {
    return path.join(
      process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
      "codle"
    );
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "codle");
  }
  return path.join(
    process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"),
    "codle"
  );
}

export function engineInfoPath(): string {
  return path.join(configDir(), "desktop-engine.json");
}

function isLoopbackHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "http:" &&
      (url.hostname === "127.0.0.1" ||
        url.hostname === "localhost" ||
        url.hostname === "[::1]")
    );
  } catch {
    return false;
  }
}

export class LocalEngine {
  private cached: LocalEngineInfo | undefined;

  /**
   * Read the desktop engine file. Pass force to ignore the cached copy. The
   * desktop app picks a new port and token on each start, so a stale cached
   * value must not be trusted after a failed request.
   */
  async locate(force = false): Promise<LocalEngineInfo | undefined> {
    if (this.cached && !force) {
      return this.cached;
    }
    this.cached = undefined;
    let raw: unknown;
    try {
      raw = JSON.parse(await fs.readFile(engineInfoPath(), "utf8"));
    } catch {
      return undefined;
    }
    if (!raw || typeof raw !== "object") {
      return undefined;
    }
    const info = raw as { url?: unknown; token?: unknown };
    if (typeof info.url !== "string" || typeof info.token !== "string") {
      return undefined;
    }
    const url = info.url.replace(/\/+$/, "");
    if (!isLoopbackHttpUrl(url) || info.token.length < 16) {
      return undefined;
    }
    this.cached = { url, token: info.token };
    return this.cached;
  }
}
