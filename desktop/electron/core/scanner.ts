import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

import ts from "typescript";

import type {
  ImportEdge,
  LanguageStat,
  ProjectIntelligence,
  SourceFile,
} from "../../shared/types";

const execFileAsync = promisify(execFile);

export const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".hg",
  ".svn",
  "dist",
  "build",
  "out",
  ".next",
  ".nuxt",
  ".svelte-kit",
  ".turbo",
  ".cache",
  "coverage",
  ".venv",
  "venv",
  "env",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
  "vendor",
  "target",
  "Pods",
  ".idea",
  ".vscode-test",
]);

const LANGUAGE_BY_EXT: Record<string, string> = {
  ".ts": "TypeScript",
  ".tsx": "TSX",
  ".js": "JavaScript",
  ".jsx": "JSX",
  ".mjs": "JavaScript",
  ".cjs": "JavaScript",
  ".py": "Python",
  ".html": "HTML",
  ".htm": "HTML",
  ".css": "CSS",
  ".scss": "SCSS",
  ".less": "Less",
  ".json": "JSON",
  ".md": "Markdown",
  ".vue": "Vue",
  ".svelte": "Svelte",
};

export const CODE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".py",
  ".html",
  ".htm",
  ".css",
  ".scss",
  ".less",
  ".vue",
  ".svelte",
]);

const MAX_FILES = 5000;
const MAX_DEPTH = 14;
const MAX_READ_BYTES = 400_000;

export interface WalkResult {
  files: string[];
  truncated: boolean;
}

export async function walkProject(root: string): Promise<WalkResult> {
  const files: string[] = [];
  let truncated = false;

  async function visit(dir: string, depth: number): Promise<void> {
    if (truncated || depth > MAX_DEPTH) return;
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (truncated) return;
      if (entry.name.startsWith(".") && entry.name !== ".github" && entry.name !== ".env.example") {
        continue;
      }
      if (entry.isSymbolicLink()) continue;
      const absolute = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        await visit(absolute, depth + 1);
      } else if (entry.isFile()) {
        files.push(path.relative(root, absolute).split(path.sep).join("/"));
        if (files.length >= MAX_FILES) {
          truncated = true;
          return;
        }
      }
    }
  }

  await visit(root, 0);
  return { files, truncated };
}

export function languageFor(file: string): string | null {
  return LANGUAGE_BY_EXT[path.extname(file).toLowerCase()] ?? null;
}

function isCodeFile(file: string): boolean {
  return CODE_EXTENSIONS.has(path.extname(file).toLowerCase());
}

async function readText(absolute: string, maxBytes = MAX_READ_BYTES): Promise<string> {
  const handle = await fs.promises.open(absolute, "r");
  try {
    const stat = await handle.stat();
    const length = Math.min(stat.size, maxBytes);
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, 0);
    return buffer.toString("utf8");
  } finally {
    await handle.close();
  }
}

async function readJson(absolute: string): Promise<Record<string, unknown> | null> {
  try {
    return JSON.parse(await readText(absolute, 300_000)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function strings(value: unknown): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.keys(value as Record<string, unknown>).slice(0, 250);
}

function detectFrameworks(
  packageJson: Record<string, unknown> | null,
  pythonText: string,
  files: string[],
): string[] {
  const deps = new Set([
    ...strings(packageJson?.dependencies),
    ...strings(packageJson?.devDependencies),
  ]);
  const frameworks: string[] = [];
  const add = (name: string) => {
    if (!frameworks.includes(name)) frameworks.push(name);
  };
  if (deps.has("next")) add("Next.js");
  if (deps.has("react")) add("React");
  if (deps.has("vue")) add("Vue");
  if (deps.has("svelte") || deps.has("@sveltejs/kit")) add("Svelte");
  if (deps.has("@angular/core")) add("Angular");
  if (deps.has("vite")) add("Vite");
  if (deps.has("typescript")) add("TypeScript");
  if (deps.has("tailwindcss")) add("Tailwind CSS");
  if (deps.has("express")) add("Express");
  if (deps.has("fastify")) add("Fastify");
  if (deps.has("jest") || deps.has("vitest")) add("Tests");
  if (/fastapi/i.test(pythonText)) add("FastAPI");
  if (/django/i.test(pythonText)) add("Django");
  if (/flask/i.test(pythonText)) add("Flask");
  if (files.some((file) => file.endsWith(".ipynb"))) add("Notebooks");
  return frameworks;
}

function packageManager(files: string[], packageJson: Record<string, unknown> | null): string {
  const declared = typeof packageJson?.packageManager === "string" ? packageJson.packageManager : "";
  if (declared) return declared.split("@")[0];
  if (files.includes("pnpm-lock.yaml")) return "pnpm";
  if (files.includes("yarn.lock")) return "yarn";
  if (files.includes("bun.lockb") || files.includes("bun.lock")) return "bun";
  if (files.includes("package-lock.json")) return "npm";
  if (files.includes("Cargo.toml")) return "cargo";
  if (files.includes("requirements.txt") || files.includes("pyproject.toml")) return "pip";
  return "unknown";
}

function entryPoints(
  packageJson: Record<string, unknown> | null,
  files: string[],
): string[] {
  const found: string[] = [];
  const push = (value: unknown) => {
    if (typeof value !== "string") return;
    const clean = value.replace(/^\.\//, "");
    if (files.includes(clean) && !found.includes(clean)) found.push(clean);
  };
  push(packageJson?.main);
  push(packageJson?.module);
  for (const candidate of [
    "src/index.tsx",
    "src/index.ts",
    "src/main.tsx",
    "src/main.ts",
    "src/App.tsx",
    "src/App.jsx",
    "app/page.tsx",
    "pages/index.tsx",
    "main.py",
    "app/main.py",
    "src/App.vue",
    "src/App.svelte",
  ]) {
    if (files.includes(candidate) && !found.includes(candidate)) found.push(candidate);
  }
  if (found.length === 0) {
    const first = files.find((file) => isCodeFile(file));
    if (first) found.push(first);
  }
  return found.slice(0, 8);
}

function resolveImport(root: string, from: string, specifier: string): string | null {
  if (!specifier.startsWith(".")) return null;
  const base = path.resolve(root, path.dirname(from), specifier);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.jsx`,
    `${base}.mjs`,
    `${base}.cjs`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
    path.join(base, "index.js"),
    path.join(base, "index.jsx"),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.statSync(candidate).isFile()) {
        return path.relative(root, candidate).split(path.sep).join("/");
      }
    } catch {
      // Try the next extension.
    }
  }
  return null;
}

function packageName(specifier: string): string {
  if (specifier.startsWith("@")) return specifier.split("/").slice(0, 2).join("/");
  return specifier.split("/")[0];
}

interface GraphResult {
  imports: ImportEdge[];
  externalPackages: Set<string>;
  sourceTexts: Map<string, string>;
}

async function buildImportGraph(
  root: string,
  files: string[],
): Promise<GraphResult> {
  const imports: ImportEdge[] = [];
  const externalPackages = new Set<string>();
  const sourceTexts = new Map<string, string>();
  const codeFiles = files.filter(
    (file) => isCodeFile(file) && !file.endsWith(".d.ts"),
  ).slice(0, 900);

  for (const file of codeFiles) {
    let content = "";
    try {
      content = await readText(path.join(root, file), 350_000);
    } catch {
      continue;
    }
    sourceTexts.set(file, content);
    const ext = path.extname(file).toLowerCase();
    if ([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"].includes(ext)) {
      let info: ts.PreProcessedFileInfo;
      try {
        info = ts.preProcessFile(content, true, true);
      } catch {
        continue;
      }
      for (const imported of info.importedFiles.slice(0, 120)) {
        if (imported.fileName.startsWith(".")) {
          const target = resolveImport(root, file, imported.fileName);
          if (target && imports.length < 3000) {
            imports.push({ from: file, to: target, external: false });
          }
        } else {
          const name = packageName(imported.fileName);
          if (name) externalPackages.add(name);
          if (imports.length < 3000) {
            imports.push({ from: file, to: name, external: true });
          }
        }
      }
    } else if (ext === ".py") {
      for (const match of content.matchAll(/^\s*(?:from|import)\s+([A-Za-z_][\w.]*)/gm)) {
        const specifier = match[1];
        if (specifier.startsWith(".")) {
          const base = path.resolve(root, path.dirname(file), specifier.replace(/\./g, "/"));
          for (const candidate of [`${base}.py`, path.join(base, "__init__.py")]) {
            try {
              if (fs.statSync(candidate).isFile()) {
                const target = path.relative(root, candidate).split(path.sep).join("/");
                if (imports.length < 3000) imports.push({ from: file, to: target, external: false });
                break;
              }
            } catch {
              // Try the next Python candidate.
            }
          }
        } else {
          const name = specifier.split(".")[0];
          externalPackages.add(name);
          if (imports.length < 3000) imports.push({ from: file, to: name, external: true });
        }
      }
    }
  }
  return { imports, externalPackages, sourceTexts };
}

function languages(files: string[]): LanguageStat[] {
  const counts = new Map<string, number>();
  let total = 0;
  for (const file of files) {
    const language = languageFor(file);
    if (!language) continue;
    if (!isCodeFile(file)) continue;
    counts.set(language, (counts.get(language) ?? 0) + 1);
    total += 1;
  }
  return [...counts.entries()]
    .map(([name, count]) => ({
      name,
      files: count,
      percent: total ? Math.round((count / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.files - a.files);
}

async function gitBranch(root: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(
      "git",
      ["-C", root, "rev-parse", "--abbrev-ref", "HEAD"],
      { timeout: 5000, windowsHide: true },
    );
    return String(stdout).trim() || null;
  } catch {
    return null;
  }
}

export async function scanProject(
  projectId: string,
  root: string,
): Promise<ProjectIntelligence> {
  const resolved = fs.realpathSync(root);
  const { files, truncated } = await walkProject(resolved);
  const packageJson = await readJson(path.join(resolved, "package.json"));
  let pythonText = "";
  for (const file of ["requirements.txt", "pyproject.toml", "Pipfile"]) {
    try {
      pythonText += await readText(path.join(resolved, file), 100_000);
    } catch {
      // Optional file.
    }
  }
  let readmeExcerpt = "";
  for (const file of ["README.md", "README.txt", "readme.md"]) {
    try {
      readmeExcerpt = (await readText(path.join(resolved, file), 12_000)).slice(0, 3500);
      break;
    } catch {
      // Optional file.
    }
  }

  const graph = await buildImportGraph(resolved, files);
  const deps = strings(packageJson?.dependencies);
  const devDeps = strings(packageJson?.devDependencies);
  const allDeps = [...deps, ...devDeps];
  const sourceTexts = [...graph.sourceTexts.values()].join("\n");
  const unused = allDeps
    .filter((name) => !graph.externalPackages.has(name) && !sourceTexts.includes(name))
    .slice(0, 40);

  const sourceFiles: SourceFile[] = files
    .filter((file) => isCodeFile(file))
    .slice(0, 1500)
    .map((file) => ({ path: file, language: languageFor(file) ?? "Text" }));

  const scripts: Record<string, string> = {};
  if (packageJson?.scripts && typeof packageJson.scripts === "object") {
    for (const [name, value] of Object.entries(packageJson.scripts as Record<string, unknown>)) {
      if (typeof value === "string" && Object.keys(scripts).length < 25) scripts[name] = value;
    }
  }

  const now = new Date().toISOString();
  return {
    projectId,
    root: resolved,
    name:
      (typeof packageJson?.name === "string" && packageJson.name) ||
      path.basename(resolved),
    scannedAt: now,
    fileCount: files.length,
    sourceFileCount: sourceFiles.length,
    languages: languages(files),
    frameworks: detectFrameworks(packageJson, pythonText, files),
    packageManager: packageManager(files, packageJson),
    scripts,
    dependencies: deps.slice(0, 200),
    devDependencies: devDeps.slice(0, 200),
    entryPoints: entryPoints(packageJson, files),
    readmeExcerpt,
    imports: graph.imports.slice(0, 2000),
    unusedDependencies: unused,
    sourceFiles,
    hasGit: fs.existsSync(path.join(resolved, ".git")),
    gitBranch: await gitBranch(resolved),
    truncated,
  };
}

export function projectSummary(intelligence: ProjectIntelligence | null): string {
  if (!intelligence) return "";
  return [
    `${intelligence.name}: ${intelligence.frameworks.join(", ") || "unknown stack"}`,
    `${intelligence.sourceFileCount} source files, ${intelligence.fileCount} total files`,
    `Languages: ${intelligence.languages.map((item) => `${item.name} (${item.files})`).join(", ") || "unknown"}`,
    `Package manager: ${intelligence.packageManager}`,
    `Entry points: ${intelligence.entryPoints.join(", ") || "unknown"}`,
    `Scripts: ${Object.keys(intelligence.scripts).join(", ") || "none"}`,
  ].join("\n");
}
