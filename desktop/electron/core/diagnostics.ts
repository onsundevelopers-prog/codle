import fs from "node:fs";
import path from "node:path";

import type {
  Diagnostic,
  DiagnosticFix,
  ProjectIntelligence,
} from "../../shared/types";
import { analyzeMarkupFiles } from "./markup";
import { checkPythonFiles } from "./python";
import { RulesClient } from "./rules";
import { analyzeTypeScript } from "./typescript";

export interface AnalysisResult {
  diagnostics: Diagnostic[];
  fixes: Map<string, DiagnosticFix[]>;
  notes: string[];
  analyzedAt: string;
}

function languageForFile(file: string): string {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".py") return "python";
  if (ext === ".html" || ext === ".htm") return "html";
  if (ext === ".css") return "css";
  if (ext === ".scss") return "scss";
  if (ext === ".less") return "less";
  if (ext === ".json") return "json";
  if (ext === ".ts") return "typescript";
  if (ext === ".tsx") return "typescriptreact";
  if (ext === ".jsx") return "javascriptreact";
  if (ext === ".js" || ext === ".mjs" || ext === ".cjs") return "javascript";
  return "text";
}

function ruleFiles(
  root: string,
  intelligence: ProjectIntelligence,
): Array<{ path: string; language: string; content: string }> {
  const files = intelligence.sourceFiles
    .filter((file) => /\.(py|html?|css|scss|less|ts|tsx|js|jsx|mjs|cjs)$/i.test(file.path))
    .slice(0, 60);
  const output: Array<{ path: string; language: string; content: string }> = [];
  for (const file of files) {
    try {
      const content = fs.readFileSync(path.join(root, file.path), "utf8");
      if (content.length > 300_000) continue;
      output.push({ path: file.path, language: languageForFile(file.path), content });
    } catch {
      // Skip unreadable files.
    }
  }
  return output;
}

export async function analyzeProject(
  projectId: string,
  root: string,
  intelligence: ProjectIntelligence,
  rules: RulesClient,
): Promise<AnalysisResult> {
  const relativeFiles = intelligence.sourceFiles.map((file) => file.path);
  const typescript = analyzeTypeScript(projectId, root, relativeFiles);
  const python = await checkPythonFiles(projectId, root, relativeFiles);
  const markup = analyzeMarkupFiles(projectId, root, relativeFiles);
  const ruleResult = await rules.analyze(projectId, root, ruleFiles(root, intelligence));

  const diagnostics: Diagnostic[] = [];
  const seen = new Set<string>();
  for (const diagnostic of [
    ...typescript.diagnostics,
    ...python.diagnostics,
    ...markup.diagnostics,
    ...ruleResult.diagnostics,
  ]) {
    const key = `${diagnostic.file}:${diagnostic.line}:${diagnostic.column}:${diagnostic.title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    diagnostics.push(diagnostic);
  }

  const rank = { critical: 0, warning: 1, suggestion: 2, info: 3 } as const;
  diagnostics.sort(
    (a, b) =>
      rank[a.severity] - rank[b.severity] ||
      a.file.localeCompare(b.file) ||
      a.line - b.line ||
      a.column - b.column,
  );

  const fixes = new Map<string, DiagnosticFix[]>();
  for (const map of [typescript.fixes, ruleResult.fixes]) {
    for (const [id, value] of map) fixes.set(id, value);
  }

  const notes = [typescript.note, python.note, ruleResult.note].filter(
    (note): note is string => Boolean(note),
  );
  return {
    diagnostics: diagnostics.slice(0, 500),
    fixes,
    notes,
    analyzedAt: new Date().toISOString(),
  };
}
