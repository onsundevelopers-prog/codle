import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

import { verifyContent, type BackendOptions } from "./backend";
import { appendRepairHistory, backupDir } from "./config";
import { createDiff } from "./diff";
import { languageForFile } from "./scan";
import type { RepairPreview, RepairResult, RepairStrategy, ScanFinding } from "./types";

function stripFences(value: string): string {
  return value.replace(/^```[\w-]*\n?/, "").replace(/\n?```$/, "");
}

export function buildPatch(
  original: string,
  issue: ScanFinding,
  fixCode: string
): { patched: string; strategy: RepairStrategy; startLine: number; endLine: number } {
  const lines = original.split("\n");
  const startLine = Math.max(1, issue.line);
  const endLine = Math.max(startLine, issue.end_line || startLine);
  if (startLine > lines.length) {
    throw new Error(`Issue line ${startLine} is outside the file`);
  }
  const lineStrategy =
    fixCode.includes("\n") ||
    issue.rule_id.startsWith("ai-") ||
    issue.rule_id.startsWith("vibe-") ||
    endLine > startLine;

  if (lineStrategy) {
    const start = startLine - 1;
    const stop = Math.min(lines.length, endLine);
    const replacement = fixCode.split("\n");
    return {
      patched: [...lines.slice(0, start), ...replacement, ...lines.slice(stop)].join("\n"),
      strategy: "line",
      startLine,
      endLine: stop,
    };
  }

  const column = issue.column;
  const endColumn = issue.end_column;
  if (column === null || column === undefined || endColumn === null || endColumn === undefined) {
    throw new Error(
      "This finding has no precise column range. Codle will not replace a whole line for a fragment fix."
    );
  }
  const lineText = lines[startLine - 1] ?? "";
  const safeStart = Math.min(Math.max(0, column), lineText.length);
  const safeEnd = Math.min(Math.max(safeStart, endColumn), lineText.length);
  if (safeEnd <= safeStart) {
    throw new Error("This finding has an empty edit range.");
  }
  const nextLine = lineText.slice(0, safeStart) + fixCode + lineText.slice(safeEnd);
  return {
    patched: [...lines.slice(0, startLine - 1), nextLine, ...lines.slice(startLine)].join("\n"),
    strategy: "span",
    startLine,
    endLine: startLine,
  };
}

function looksLikeAnnotation(fixCode: string): boolean {
  return /FIXME\(codle\)|TODO\(codle\)/i.test(fixCode);
}

function looksLikeNote(issue: ScanFinding, fixCode: string): boolean {
  if (fixCode.trim() !== "") {
    return false;
  }
  return /todo|fixme|note/i.test(`${issue.rule_id} ${issue.title}`);
}

function looksLikeTupleAssignment(line: string): boolean {
  return /^\s*[A-Za-z_]\w*\s*=\s*[^#\n]+,\s*\([^)]*\)\s*$/.test(line);
}

function missingPythonImport(patched: string, fixCode: string): string | null {
  const modules = ["os", "ast", "json", "asyncio", "logging", "aiofiles", "re", "sys", "subprocess"];
  for (const moduleName of modules) {
    if (!new RegExp(`\\b${moduleName}\\.`).test(fixCode)) {
      continue;
    }
    const imported = new RegExp(
      `(^|\\n)\\s*(import\\s+${moduleName}\\b|from\\s+${moduleName}\\b)`
    ).test(patched);
    if (!imported) {
      return moduleName;
    }
  }
  return null;
}

export async function previewRepair(
  filePath: string,
  issue: ScanFinding,
  opts: BackendOptions = {}
): Promise<RepairPreview> {
  const language = languageForFile(filePath);
  if (!language) {
    throw new Error(`Unsupported file type: ${filePath}`);
  }
  const fixCode = issue.fix_code;
  if (fixCode === null || fixCode === undefined) {
    throw new Error("This finding has no fix.");
  }
  const original = await fs.readFile(filePath, "utf8");
  const cleanFix = stripFences(fixCode);
  const patch = buildPatch(original, issue, cleanFix);
  const previewBase = {
    file: filePath,
    issue,
    original,
    originalHash: createHash("sha256").update(original).digest("hex"),
    patched: patch.patched,
    diff: createDiff(path.basename(filePath), original, patch.patched),
    strategy: patch.strategy,
    startLine: patch.startLine,
    endLine: patch.endLine,
  };
  if (cleanFix.trim() !== "" && looksLikeAnnotation(cleanFix)) {
    return {
      ...previewBase,
      verified: false,
      verifyError: "This finding returns a review comment, not a code repair. Codle will not apply it.",
    };
  }
  if (looksLikeNote(issue, cleanFix)) {
    return {
      ...previewBase,
      verified: false,
      verifyError: "This finding is a review note, not a code repair. Codle will not apply it.",
    };
  }
  if (patch.strategy === "span") {
    const patchedLine = patch.patched.split("\n")[patch.startLine - 1] ?? "";
    if (looksLikeTupleAssignment(patchedLine)) {
      return {
        ...previewBase,
        verified: false,
        verifyError:
          "This fragment would turn the line into a tuple assignment. Codle will not apply a repair that changes the statement shape without a test.",
      };
    }
  }
  if (language === "python") {
    const missing = missingPythonImport(patch.patched, cleanFix);
    if (missing) {
      return {
        ...previewBase,
        verified: false,
        verifyError: `The fix uses ${missing} but the file does not import ${missing}. Codle will not apply it.`,
      };
    }
  }
  const verdict = await verifyContent(language, patch.patched, opts);
  return {
    ...previewBase,
    verified: verdict.valid,
    verifyError: verdict.error ?? null,
  };
}

export async function applyRepair(
  preview: RepairPreview,
  opts: BackendOptions = {}
): Promise<RepairResult> {
  if (!preview.verified) {
    return {
      ok: false,
      file: preview.file,
      verified: false,
      error: preview.verifyError || "The patch did not pass verification.",
    };
  }
  const current = await fs.readFile(preview.file, "utf8").catch(() => null);
  if (current === null) {
    return {
      ok: false,
      file: preview.file,
      verified: false,
      error: "The file could not be read. The patch was not applied.",
    };
  }
  if (current !== preview.original) {
    return {
      ok: false,
      file: preview.file,
      verified: false,
      error: "The file changed after the preview. Preview the repair again. The file was not changed.",
    };
  }
  const language = languageForFile(preview.file);
  if (!language) {
    return { ok: false, file: preview.file, verified: false, error: "Unsupported file type." };
  }

  const dir = backupDir();
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backup = path.join(dir, `${stamp}-${path.basename(preview.file)}`);
  await fs.copyFile(preview.file, backup);

  const info = await fs.stat(preview.file);
  const temp = path.join(
    path.dirname(preview.file),
    `.${path.basename(preview.file)}.codle-${process.pid}.tmp`
  );
  try {
    await fs.writeFile(temp, preview.patched, { mode: info.mode });
    try {
      await fs.rename(temp, preview.file);
    } catch {
      await fs.rm(preview.file, { force: true });
      await fs.rename(temp, preview.file);
    }
    const after = await fs.readFile(preview.file, "utf8");
    const verdict = await verifyContent(language, after, opts);
    if (!verdict.valid) {
      await fs.copyFile(backup, preview.file);
      await appendRepairHistory({
        timestamp: new Date().toISOString(),
        file: preview.file,
        issueId: preview.issue.id,
        title: preview.issue.title,
        backup,
        ok: false,
        verified: false,
        error: verdict.error || "Post-write verification failed",
      });
      return {
        ok: false,
        file: preview.file,
        backup,
        verified: false,
        error: verdict.error || "The file did not pass verification after writing; the backup was restored.",
      };
    }
    await appendRepairHistory({
      timestamp: new Date().toISOString(),
      file: preview.file,
      issueId: preview.issue.id,
      title: preview.issue.title,
      backup,
      ok: true,
      verified: true,
    });
    return { ok: true, file: preview.file, backup, verified: true };
  } catch (error) {
    await fs.copyFile(backup, preview.file).catch(() => undefined);
    await fs.rm(temp, { force: true }).catch(() => undefined);
    return {
      ok: false,
      file: preview.file,
      backup,
      verified: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
