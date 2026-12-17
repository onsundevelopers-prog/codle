import { promises as fs } from "node:fs";
import path from "node:path";

import { analyzeFile, type BackendOptions } from "./backend";
import type { FileScanResult, ScanFinding, ScanProgress, ScanResult } from "./types";

const LANGUAGE_BY_EXT: Record<string, string> = {
  ".py": "python",
  ".js": "javascript",
  ".jsx": "javascriptreact",
  ".ts": "typescript",
  ".tsx": "typescriptreact",
  ".css": "css",
  ".scss": "scss",
  ".less": "less",
  ".html": "html",
  ".htm": "html",
  ".json": "json",
};

const SKIP_DIRS = new Set([
  ".git",
  ".hg",
  ".svn",
  ".codle",
  ".venv",
  "venv",
  "env",
  "node_modules",
  "dist",
  "build",
  "out",
  "coverage",
  ".next",
  ".nuxt",
  ".cache",
  "__pycache__",
  "vendor",
  "target",
  "bin",
  "obj",
  "Pods",
]);

export interface ScanOptions {
  maxFiles?: number;
  maxFileBytes?: number;
  concurrency?: number;
  signal?: AbortSignal;
  backend?: BackendOptions;
  onProgress?: (progress: ScanProgress) => void;
}

interface SourceFile {
  absolute: string;
  relative: string;
  language: string;
  size: number;
}

export function languageForFile(file: string): string | null {
  return LANGUAGE_BY_EXT[path.extname(file).toLowerCase()] || null;
}

async function collectFiles(
  dir: string,
  root: string,
  files: SourceFile[],
  maxFiles: number,
  maxFileBytes: number,
  signal?: AbortSignal
): Promise<{ skipped: number; truncated: boolean }> {
  let skipped = 0;
  let truncated = false;
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (signal?.aborted) {
      throw new Error("Scan cancelled");
    }
    if (entry.isSymbolicLink()) {
      skipped += 1;
      continue;
    }
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || entry.name.startsWith(".")) {
        skipped += 1;
        continue;
      }
      const nested = await collectFiles(absolute, root, files, maxFiles, maxFileBytes, signal);
      skipped += nested.skipped;
      truncated = truncated || nested.truncated;
      if (files.length >= maxFiles) {
        truncated = true;
        return { skipped, truncated };
      }
      continue;
    }
    if (!entry.isFile()) {
      continue;
    }
    const language = languageForFile(entry.name);
    if (!language) {
      continue;
    }
    const stat = await fs.stat(absolute);
    if (stat.size > maxFileBytes) {
      skipped += 1;
      continue;
    }
    if (files.length >= maxFiles) {
      truncated = true;
      return { skipped, truncated };
    }
    files.push({
      absolute,
      relative: path.relative(root, absolute) || entry.name,
      language,
      size: stat.size,
    });
  }
  return { skipped, truncated };
}

export async function scanProject(root: string, options: ScanOptions = {}): Promise<ScanResult> {
  const resolved = path.resolve(root);
  const stat = await fs.stat(resolved).catch(() => null);
  if (!stat || !stat.isDirectory()) {
    throw new Error(`Not a directory: ${resolved}`);
  }

  const maxFiles = Math.max(1, options.maxFiles ?? 500);
  const maxFileBytes = Math.max(1024, options.maxFileBytes ?? 1_000_000);
  const files: SourceFile[] = [];
  const collected = await collectFiles(resolved, resolved, files, maxFiles, maxFileBytes, options.signal);
  const startedAt = new Date().toISOString();
  const findings: ScanFinding[] = [];
  const errors: { file: string; error: string }[] = [];
  let scanned = 0;
  let cursor = 0;

  const concurrency = Math.min(8, Math.max(1, options.concurrency ?? 4));
  const worker = async (): Promise<void> => {
    while (cursor < files.length) {
      if (options.signal?.aborted) {
        throw new Error("Scan cancelled");
      }
      const file = files[cursor];
      cursor += 1;
      try {
        const content = await fs.readFile(file.absolute, "utf8");
        const response = await analyzeFile(file.relative, file.language, content, options.backend);
        for (const issue of response.issues) {
          findings.push({
            ...issue,
            id: `${file.relative}#${issue.id}`,
            file: file.relative,
          });
        }
      } catch (error) {
        errors.push({
          file: file.relative,
          error: error instanceof Error ? error.message : String(error),
        });
      }
      scanned += 1;
      options.onProgress?.({
        scanned,
        total: files.length,
        file: file.relative,
        findings: findings.length,
      });
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  findings.sort((a, b) => {
    if (a.file !== b.file) {
      return a.file.localeCompare(b.file);
    }
    return a.line - b.line || (a.column ?? 0) - (b.column ?? 0);
  });

  return {
    root: resolved,
    files: files.length,
    skipped: collected.skipped + (collected.truncated ? 1 : 0),
    findings,
    errors,
    startedAt,
    finishedAt: new Date().toISOString(),
  };
}

/**
 * Check one source file. The desktop onboarding opens a single file, so it
 * must not crawl the whole folder. Source text comes back for the code view.
 */
export interface ScanFileOptions {
  backend?: BackendOptions;
  maxFileBytes?: number;
  signal?: AbortSignal;
}

export async function scanFile(
  filePath: string,
  options: ScanFileOptions = {}
): Promise<FileScanResult> {
  const resolved = path.resolve(filePath);
  const stat = await fs.stat(resolved).catch(() => null);
  if (!stat || !stat.isFile()) {
    throw new Error(`Not a file: ${resolved}`);
  }
  const name = path.basename(resolved);
  const language = languageForFile(resolved);
  if (!language) {
    throw new Error(
      `Codle does not read ${path.extname(resolved) || "this"} files. Open a .py, .js, .jsx, .ts, .tsx, .css, .scss, .less, .html or .json file.`
    );
  }
  const maxFileBytes = Math.max(1024, options.maxFileBytes ?? 1_000_000);
  if (stat.size > maxFileBytes) {
    throw new Error(
      `This file is ${Math.round(stat.size / 1024)} KB. The limit for one file is ${Math.round(
        maxFileBytes / 1024
      )} KB.`
    );
  }
  if (options.signal?.aborted) {
    throw new Error("Scan cancelled");
  }
  const startedAt = new Date().toISOString();
  const source = await fs.readFile(resolved, "utf8");
  const response = await analyzeFile(name, language, source, options.backend);
  const findings: ScanFinding[] = response.issues.map((issue) => ({
    ...issue,
    id: `${name}#${issue.id}`,
    file: name,
  }));
  findings.sort((a, b) => a.line - b.line || (a.column ?? 0) - (b.column ?? 0));
  return {
    root: path.dirname(resolved),
    files: 1,
    skipped: 0,
    findings,
    errors: [],
    startedAt,
    finishedAt: new Date().toISOString(),
    file: {
      path: resolved,
      name,
      directory: path.dirname(resolved),
      language,
      size: stat.size,
      lines: source.split("\n").length,
    },
    source,
  };
}
