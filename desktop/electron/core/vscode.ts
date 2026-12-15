import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import type { VSCodeInfo, VSCodeStatus, WorkspaceInfo } from "../../shared/types";

const execFileAsync = promisify(execFile);

export type VSCodeKind = "stable" | "insiders" | "cursor" | "windsurf" | "vscodium";

export interface Candidate {
  path: string;
  kind: VSCodeKind;
  label: string;
}

const KIND_LABEL: Record<VSCodeKind, string> = {
  stable: "Visual Studio Code",
  insiders: "VS Code Insiders",
  cursor: "Cursor",
  windsurf: "Windsurf",
  vscodium: "VSCodium",
};

export function commonVSCodeCandidates(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): Candidate[] {
  const candidates: Candidate[] = [];
  const add = (value: string | undefined, kind: VSCodeKind) => {
    if (!value) return;
    if (!candidates.some((item) => item.path.toLowerCase() === value.toLowerCase())) {
      candidates.push({ path: value, kind, label: KIND_LABEL[kind] });
    }
  };

  if (platform === "win32") {
    const local = env.LOCALAPPDATA;
    const programFiles = env.ProgramFiles;
    const programFilesX86 = env["ProgramFiles(x86)"];
    add(local && path.join(local, "Programs", "Microsoft VS Code", "Code.exe"), "stable");
    add(programFiles && path.join(programFiles, "Microsoft VS Code", "Code.exe"), "stable");
    add(
      programFilesX86 && path.join(programFilesX86, "Microsoft VS Code", "Code.exe"),
      "stable",
    );
    add(local && path.join(local, "Programs", "Microsoft VS Code Insiders", "Code - Insiders.exe"), "insiders");
    add(local && path.join(local, "Programs", "cursor", "Cursor.exe"), "cursor");
    add(local && path.join(local, "Programs", "Windsurf", "Windsurf.exe"), "windsurf");
    add(local && path.join(local, "Programs", "VSCodium", "VSCodium.exe"), "vscodium");
  } else if (platform === "darwin") {
    add("/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code", "stable");
    add("/Applications/Visual Studio Code - Insiders.app/Contents/Resources/app/bin/code", "insiders");
    add("/Applications/Cursor.app/Contents/Resources/app/bin/cursor", "cursor");
    add("/Applications/Windsurf.app/Contents/Resources/app/bin/windsurf", "windsurf");
    add("/Applications/VSCodium.app/Contents/Resources/app/bin/codium", "vscodium");
  } else {
    add("/usr/bin/code", "stable");
    add("/usr/share/code/code", "stable");
    add("/snap/bin/code", "stable");
    add("/usr/bin/code-insiders", "insiders");
    add("/snap/bin/code-insiders", "insiders");
    add("/usr/bin/cursor", "cursor");
    add("/usr/local/bin/cursor", "cursor");
    add("/usr/bin/windsurf", "windsurf");
    add("/usr/bin/codium", "vscodium");
    add("/snap/bin/codium", "vscodium");
  }
  return candidates;
}

function isExecutableFile(candidate: string): boolean {
  try {
    if (!fs.statSync(candidate).isFile()) return false;
    if (process.platform !== "win32") fs.accessSync(candidate, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function runVersion(file: string): Promise<string | null> {
  return new Promise((resolve) => {
    const isCmd = process.platform === "win32" && file.toLowerCase().endsWith(".cmd");
    const command = isCmd ? process.env.ComSpec || "cmd.exe" : file;
    const args = isCmd ? ["/d", "/s", "/c", `"${file}" --version`] : ["--version"];
    execFile(command, args, { timeout: 8000, windowsHide: true }, (error, stdout) => {
      if (error) return resolve(null);
      const first = String(stdout).split(/\r?\n/).find((line) => line.trim());
      resolve(first ? first.trim() : null);
    });
  });
}

function whereCommand(platform: NodeJS.Platform): string {
  return platform === "win32" ? "where.exe" : "which";
}

async function commandCandidates(command: string, kind: VSCodeKind): Promise<Candidate[]> {
  try {
    const { stdout } = await execFileAsync(whereCommand(process.platform), [command], {
      timeout: 5000,
      windowsHide: true,
    });
    return String(stdout)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((found) => ({ path: found, kind, label: KIND_LABEL[kind] }));
  } catch {
    return [];
  }
}

export async function detectVSCode(
  explicitPath?: string | null,
  platform: NodeJS.Platform = process.platform,
): Promise<VSCodeInfo> {
  if (explicitPath && isExecutableFile(explicitPath)) {
    const version = await runVersion(explicitPath);
    if (version) {
      return {
        found: true,
        path: explicitPath,
        version,
        label: labelForPath(explicitPath),
        error: null,
      };
    }
  }

  const fromPath: Candidate[] = [];
  for (const [command, kind] of [
    ["code", "stable"],
    ["code-insiders", "insiders"],
    ["cursor", "cursor"],
    ["windsurf", "windsurf"],
    ["codium", "vscodium"],
  ] as const) {
    fromPath.push(...(await commandCandidates(command, kind)));
  }

  const seen = new Set<string>();
  const candidates = [...fromPath, ...commonVSCodeCandidates(platform)].filter((item) => {
    const key = item.path.toLowerCase();
    if (seen.has(key) || !isExecutableFile(item.path)) return false;
    seen.add(key);
    return true;
  });

  for (const candidate of candidates) {
    const version = await runVersion(candidate.path);
    if (version) {
      return {
        found: true,
        path: candidate.path,
        version,
        label: candidate.label,
        error: null,
      };
    }
  }
  return {
    found: false,
    path: null,
    version: null,
    label: "VS Code",
    error: "Visual Studio Code was not found in PATH or the standard install folders.",
  };
}

export function labelForPath(file: string): string {
  const lower = file.toLowerCase();
  if (lower.includes("cursor")) return "Cursor";
  if (lower.includes("windsurf")) return "Windsurf";
  if (lower.includes("vscodium") || lower.endsWith("codium")) return "VSCodium";
  if (lower.includes("insiders")) return "VS Code Insiders";
  return "Visual Studio Code";
}

export function stripAnsi(text: string): string {
  return text.replace(/\u001b\[[0-9;]*[A-Za-z]/g, "");
}

/** Normalize a file URI or a plain path from `code --status`. */
export function normalizeStatusPath(value: string): string | null {
  let cleaned = value.trim().replace(/^["']|["']$/g, "");
  if (!cleaned) return null;
  // VS Code may append a workspace suffix such as "(Working Tree)".
  cleaned = cleaned.replace(/\s+\([^)]*\)\s*$/, "");
  if (cleaned.startsWith("file://")) {
    try {
      return path.normalize(fileURLToPath(cleaned));
    } catch {
      return null;
    }
  }
  if (process.platform === "win32" && /^\/[A-Za-z]:\//.test(cleaned)) {
    cleaned = cleaned.slice(1).replace(/\//g, "\\");
  }
  return path.normalize(cleaned);
}

/**
 * Parse the text output of `code --status`.
 *
 * VS Code does not promise this format. It is used only to discover open
 * workspaces; the user still chooses which folder to add. A parse failure is
 * not an error, because the project picker works without it.
 */
export function parseCodeStatus(raw: string): WorkspaceInfo[] {
  const text = stripAnsi(raw);
  const workspaces: WorkspaceInfo[] = [];
  const seen = new Set<string>();
  let currentTitle = "";

  const add = (value: string) => {
    const folder = normalizeStatusPath(value);
    if (!folder) return;
    const key = folder.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    workspaces.push({ folder, title: currentTitle });
  };

  for (const line of text.split(/\r?\n/)) {
    const windowMatch = line.match(
      /^\s*Window\s+\d+\s*(?:\((.*?)\))?(?:\s*\[\d+\])?\s*$/i,
    );
    if (windowMatch) {
      currentTitle = windowMatch[1]?.trim() || "";
      continue;
    }
    const named = line.match(/^\s*(?:Folder|Workspace|Root)\s*:\s*(.+?)\s*$/i);
    if (named) {
      add(named[1]);
      continue;
    }
    const uri = line.match(/^\s*(file:\/\/[^\s]+)\s*$/i);
    if (uri) add(uri[1]);
  }

  if (workspaces.length === 0) {
    for (const match of text.matchAll(/file:\/\/[^\s"'<>]+/g)) {
      add(match[0]);
    }
  }
  return workspaces;
}

export function buildGotoTarget(file: string, line: number, column: number): string {
  return `${file}:${Math.max(1, Math.floor(line))}:${Math.max(1, Math.floor(column))}`;
}

export function buildGotoArgs(file: string, line: number, column: number): string[] {
  return ["--goto", buildGotoTarget(file, line, column), "--reuse-window"];
}

function isInside(root: string, candidate: string): boolean {
  const relative = path.relative(path.resolve(root), path.resolve(candidate));
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

export class VSCodeBridge {
  constructor(private readonly info: () => VSCodeInfo) {}

  private executable(): string {
    const info = this.info();
    if (!info.found || !info.path) {
      throw new Error("Visual Studio Code was not detected. Set its path in Settings.");
    }
    return info.path;
  }

  private run(args: string[], timeout = 15000): Promise<{ stdout: string; stderr: string }> {
    const file = this.executable();
    const isCmd = process.platform === "win32" && file.toLowerCase().endsWith(".cmd");
    const command = isCmd ? process.env.ComSpec || "cmd.exe" : file;
    const finalArgs = isCmd
      ? ["/d", "/s", "/c", `"${file}" ${args.map((arg) => `"${arg.replace(/"/g, '\\"')}"`).join(" ")}`]
      : args;
    return new Promise((resolve, reject) => {
      execFile(
        command,
        finalArgs,
        { timeout, windowsHide: true, maxBuffer: 2 * 1024 * 1024 },
        (error, stdout, stderr) => {
          if (error) {
            reject(new Error(stderr?.trim() || error.message));
            return;
          }
          resolve({ stdout: String(stdout), stderr: String(stderr) });
        },
      );
    });
  }

  async getStatus(): Promise<VSCodeStatus> {
    try {
      const { stdout } = await this.run(["--status"], 20000);
      return { running: true, workspaces: parseCodeStatus(stdout), error: null };
    } catch (error) {
      return {
        running: false,
        workspaces: [],
        error: error instanceof Error ? error.message : "VS Code did not answer.",
      };
    }
  }

  async openProject(root: string): Promise<void> {
    await this.run([root], 20000);
  }

  async openAt(root: string, file: string, line: number, column: number): Promise<void> {
    if (!isInside(root, file)) throw new Error("The file is outside the authorized project.");
    if (!fs.existsSync(file)) throw new Error(`The file no longer exists: ${file}`);
    await this.run(buildGotoArgs(file, line, column), 20000);
  }

  async openProjectAndFile(
    root: string,
    file: string,
    line: number,
    column: number,
  ): Promise<void> {
    if (!isInside(root, file)) throw new Error("The file is outside the authorized project.");
    const status = await this.getStatus();
    const alreadyOpen = status.workspaces.some(
      (workspace) =>
        path.resolve(workspace.folder).toLowerCase() === path.resolve(root).toLowerCase(),
    );
    if (!alreadyOpen) await this.openProject(root);
    await this.openAt(root, file, line, column);
  }
}
