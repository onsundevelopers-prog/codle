import fs from "node:fs";
import path from "node:path";

import ts from "typescript";

import type { Diagnostic, DiagnosticFix, Severity } from "../../shared/types";
import { explainTypeScript, titleFromMessage } from "./explain";
import { closeUnclosedJsx } from "./jsxFix";

const CODE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
const MAX_FILES = 700;
const MAX_DIAGNOSTICS = 400;

export interface TypeScriptResult {
  diagnostics: Diagnostic[];
  fixes: Map<string, DiagnosticFix[]>;
  note: string | null;
}

function isCode(file: string): boolean {
  return CODE_EXTENSIONS.has(path.extname(file).toLowerCase()) && !file.endsWith(".d.ts");
}

function severityOf(category: ts.DiagnosticCategory): Severity {
  if (category === ts.DiagnosticCategory.Error) return "critical";
  if (category === ts.DiagnosticCategory.Warning) return "warning";
  return "suggestion";
}

function flatten(message: ts.DiagnosticMessageChain | string): string {
  return ts.flattenDiagnosticMessageText(message, "\n");
}

function loadProgram(root: string, relativeFiles: string[]) {
  const configPath = ts.findConfigFile(root, ts.sys.fileExists, "tsconfig.json");
  let options: ts.CompilerOptions = {
    allowJs: true,
    checkJs: false,
    jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    esModuleInterop: true,
    resolveJsonModule: true,
    skipLibCheck: true,
    noEmit: true,
    strict: false,
  };
  let rootNames = relativeFiles.filter(isCode).map((file) => path.join(root, file));

  if (configPath) {
    const read = ts.readConfigFile(configPath, ts.sys.readFile);
    if (!read.error && read.config) {
      const parsed = ts.parseJsonConfigFileContent(
        read.config,
        ts.sys,
        path.dirname(configPath),
        undefined,
        configPath,
      );
      options = {
        ...parsed.options,
        noEmit: true,
        skipLibCheck: true,
        allowJs: parsed.options.allowJs ?? true,
      };
      rootNames = parsed.fileNames
        .filter((file) => {
          const normalized = file.split(path.sep).join("/");
          return (
            isCode(file) &&
            !normalized.includes("/node_modules/") &&
            normalized.startsWith(root.split(path.sep).join("/"))
          );
        })
        .slice(0, MAX_FILES);
    }
  }

  if (rootNames.length === 0) {
    return { program: null, options, rootNames, configPath, dependenciesInstalled: false };
  }

  const dependenciesInstalled = fs.existsSync(path.join(root, "node_modules"));
  if (!configPath && !dependenciesInstalled) {
    // Without React's types, ReactJSX mode reports a wall of module errors.
    // Preserve still parses JSX and catches syntax errors.
    options = { ...options, jsx: ts.JsxEmit.Preserve };
  }

  const program = ts.createProgram({
    rootNames,
    options,
  });
  return { program, options, rootNames, configPath, dependenciesInstalled };
}

export function analyzeTypeScript(
  projectId: string,
  root: string,
  relativeFiles: string[],
): TypeScriptResult {
  const { program, dependenciesInstalled, rootNames } = loadProgram(root, relativeFiles);
  if (!program) {
    return { diagnostics: [], fixes: new Map(), note: "No TypeScript or JavaScript files found." };
  }

  const allowed = new Set(
    rootNames
      .filter((file) => isCode(file))
      .map((file) => path.resolve(file).toLowerCase()),
  );
  const collected: ts.Diagnostic[] = [];
  for (const sourceFile of program.getSourceFiles()) {
    const absolute = path.resolve(sourceFile.fileName);
    if (!allowed.has(absolute.toLowerCase())) continue;
    if (sourceFile.fileName.includes("node_modules")) continue;
    collected.push(
      ...program.getSyntacticDiagnostics(sourceFile),
      ...program.getSemanticDiagnostics(sourceFile),
    );
  }

  const diagnostics: Diagnostic[] = [];
  const fixes = new Map<string, DiagnosticFix[]>();
  const seen = new Set<string>();

  for (const diagnostic of collected) {
    if (!diagnostic.file || diagnostic.start === undefined) continue;
    if (!dependenciesInstalled && [2307, 7016, 2792, 2304].includes(diagnostic.code)) {
      // Missing packages are expected before `npm install`; do not flood the
      // list with module-resolution noise. Other semantic errors still show.
      if (diagnostic.code !== 2304) continue;
    }
    const sourceFile = diagnostic.file;
    const relative = path.relative(root, sourceFile.fileName);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) continue;
    const position = sourceFile.getLineAndCharacterOfPosition(diagnostic.start);
    const line = position.line + 1;
    const column = position.character + 1;
    const file = relative.split(path.sep).join("/");
    const message = flatten(diagnostic.messageText);
    const id = `ts:${file}:${line}:${column}:${diagnostic.code}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const explanation = explainTypeScript(
      diagnostic.code,
      message,
      titleFromMessage(message),
    );
    let fixList: DiagnosticFix[] = [];
    let fixDescription = "";
    if (diagnostic.category === ts.DiagnosticCategory.Error && diagnostic.code === 17008) {
      const content = sourceFile.getFullText();
      const patched = closeUnclosedJsx(content);
      if (patched) {
        fixList = [
          {
            path: file,
            before: content,
            after: patched.content,
            description: `Close ${patched.inserted.join(", ")}`,
          },
        ];
        fixDescription = `Close the unclosed ${patched.inserted.join(", ")} tag`;
      }
    }
    if (fixList.length > 0) fixes.set(id, fixList);

    diagnostics.push({
      id,
      projectId,
      file,
      line,
      column,
      endLine: diagnostic.start + (diagnostic.length ?? 0) > diagnostic.start
        ? sourceFile.getLineAndCharacterOfPosition(
            diagnostic.start + (diagnostic.length ?? 0),
          ).line + 1
        : undefined,
      severity: severityOf(diagnostic.category),
      title: explanation.title,
      message,
      why: explanation.why,
      recommendation: explanation.recommendation,
      confidence: "confirmed",
      source: "typescript",
      code: `TS${diagnostic.code}`,
      fixAvailable: fixList.length > 0,
      fixDescription: fixDescription || undefined,
    });
    if (diagnostics.length >= MAX_DIAGNOSTICS) break;
  }

  diagnostics.sort((a, b) => {
    const rank: Record<Severity, number> = {
      critical: 0,
      warning: 1,
      suggestion: 2,
      info: 3,
    };
    return rank[a.severity] - rank[b.severity] || a.file.localeCompare(b.file) || a.line - b.line;
  });

  return {
    diagnostics,
    fixes,
    note: dependenciesInstalled
      ? null
      : "node_modules is not installed: showing syntax checks and non-module type errors only.",
  };
}

export function verifyTypeScriptSyntax(content: string, fileName: string): string | null {
  const result = ts.transpileModule(content, {
    fileName,
    reportDiagnostics: true,
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  });
  const errors = (result.diagnostics ?? []).filter(
    (diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error,
  );
  if (errors.length === 0) return null;
  const diagnostic = errors[0];
  return flatten(diagnostic.messageText);
}
