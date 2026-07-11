import * as vscode from "vscode";
import { CodleApi } from "./api";
import { StoredIssue } from "./types";

/**
 * Self-correcting Accept flow:
 *
 *  1. Snapshot the document.
 *  2. Apply the fix.
 *  3. Verify the whole file still parses (backend syntax check).
 *  4. Valid   -> brief green checkmark, popup closes, re-analysis runs.
 *     Invalid -> roll back to the snapshot, build a guaranteed-safe fallback
 *                (comment-annotated original line), verify it, and type it in
 *                with a typewriter animation. If even that fails, leave the
 *                user's code untouched and tell them why.
 */

const checkmarkDecoration = vscode.window.createTextEditorDecorationType({
  after: {
    contentText: "  ✓ Codle fixed",
    color: "#3fb950",
    fontStyle: "italic",
  },
});

export type ApplyOutcome =
  | { status: "applied" }
  | { status: "self-corrected" }
  | { status: "rolled-back"; reason: string }
  | { status: "failed" };

function languageFor(document: vscode.TextDocument): string {
  return document.languageId === "python" ? "python" : document.languageId;
}

function syntaxErrorCount(uri: vscode.Uri): number {
  return vscode.languages
    .getDiagnostics(uri)
    .filter(
      (d) => d.severity === vscode.DiagnosticSeverity.Error && d.source !== "codle"
    ).length;
}

/** Give the language service a moment to re-lint, then count fresh errors. */
async function newErrorsAfterEdit(uri: vscode.Uri, baseline: number): Promise<number> {
  await new Promise((r) => setTimeout(r, 900));
  return Math.max(0, syntaxErrorCount(uri) - baseline);
}

/** Local instant sanity check so obviously broken fixes never touch the file. */
function bracketsBalanced(text: string): boolean {
  const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  const noStrings = text.replace(
    /('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)/g,
    ""
  );
  const counts: Record<string, number> = { "(": 0, "[": 0, "{": 0 };
  for (const ch of noStrings) {
    if (ch in counts) {
      counts[ch]++;
    } else if (ch in pairs) {
      counts[pairs[ch]]--;
    }
  }
  return Object.values(counts).every((n) => n >= -2); // fragments may close outer scopes
}

async function replaceWholeDocument(
  document: vscode.TextDocument,
  newText: string
): Promise<boolean> {
  const fullRange = new vscode.Range(
    document.positionAt(0),
    document.positionAt(document.getText().length)
  );
  const edit = new vscode.WorkspaceEdit();
  edit.replace(document.uri, fullRange, newText);
  return vscode.workspace.applyEdit(edit);
}

function flashCheckmark(document: vscode.TextDocument, line: number): void {
  const editor = vscode.window.visibleTextEditors.find(
    (e) => e.document.uri.toString() === document.uri.toString()
  );
  if (!editor) {
    return;
  }
  const safeLine = Math.min(line, document.lineCount - 1);
  const range = document.lineAt(safeLine).range;
  editor.setDecorations(checkmarkDecoration, [range]);
  setTimeout(() => editor.setDecorations(checkmarkDecoration, []), 1800);
}

/** Type the replacement in progressively — visual only, runs after validation. */
async function typewriterReplace(
  document: vscode.TextDocument,
  range: vscode.Range,
  replacement: string
): Promise<boolean> {
  const editor = await vscode.window.showTextDocument(document, { preserveFocus: false });
  // Clear the target range first
  const cleared = await editor.edit((b) => b.replace(range, ""));
  if (!cleared) {
    return false;
  }
  const steps = Math.min(replacement.length, 40);
  const chunk = Math.ceil(replacement.length / steps);
  let written = 0;
  let cursor = range.start;
  while (written < replacement.length) {
    const piece = replacement.slice(written, written + chunk);
    const ok = await editor.edit((b) => b.insert(cursor, piece), {
      undoStopBefore: false,
      undoStopAfter: false,
    });
    if (!ok) {
      return false;
    }
    written += piece.length;
    const newlines = piece.split("\n").length - 1;
    cursor = newlines
      ? new vscode.Position(cursor.line + newlines, piece.length - piece.lastIndexOf("\n") - 1)
      : cursor.translate(0, piece.length);
    await new Promise((r) => setTimeout(r, 12));
  }
  return true;
}

function buildCommentFallback(
  document: vscode.TextDocument,
  line: number,
  issue: StoredIssue
): string {
  const original = document.lineAt(Math.min(line, document.lineCount - 1)).text;
  const advice = issue.suggested_fix || issue.message || "review this line";
  const lang = languageFor(document);
  // CSS/HTML: NEVER return a bare value — keep the full declaration line.
  if (
    lang === "css" ||
    lang === "scss" ||
    lang === "less" ||
    lang === "html" ||
    (original.includes(":") && /\d+px/.test(original))
  ) {
    return `${original.replace(/\s+$/, "")} /* FIXME(codle): ${advice} */`;
  }
  if (lang === "python") {
    return `${original.replace(/\s+$/, "")}  # FIXME(codle): ${advice}`;
  }
  return `${original.replace(/\s+$/, "")} /* FIXME(codle): ${advice} */`;
}

export async function safeApplyFix(
  api: CodleApi,
  document: vscode.TextDocument,
  issue: StoredIssue,
  range: vscode.Range
): Promise<ApplyOutcome> {
  const fixCode = (issue.fix_code ?? "")
    .replace(/^```[\w]*\n?/, "")
    .replace(/\n?```$/, "");
  const snapshot = document.getText();
  const language = languageFor(document);
  // Errors that existed BEFORE we touched anything (from other linters etc.)
  const baselineErrors = syntaxErrorCount(document.uri);

  // Gate 0: instant local sanity check before we touch the file at all.
  if (fixCode.trim() !== "" && !bracketsBalanced(fixCode)) {
    return { status: "rolled-back", reason: "the fix had unbalanced brackets" };
  }

  // CSS/HTML safety: never apply a fix that would wipe a property name
  // (e.g. replacing "    padding: 50px;" with "50px /* FIXME */").
  const originalLine = document.lineAt(range.start.line).text;
  if (
    originalLine.includes(":") &&
    !fixCode.includes(":") &&
    /^\s*\d+(?:px|rem|em|%)/.test(fixCode.trim())
  ) {
    return { status: "rolled-back", reason: "CSS fix would delete the property name" };
  }

  // Apply (same semantics as before: deletions collapse blank lines, other
  // fixes replace whole lines so we never splice mid-token).
  const edit = new vscode.WorkspaceEdit();
  if (fixCode.trim() === "") {
    const lineRange = document.lineAt(range.start.line).rangeIncludingLineBreak;
    const lineText = document.lineAt(range.start.line).text;
    const remainder = (
      lineText.slice(0, range.start.character) + lineText.slice(range.end.character)
    ).trim();
    if (remainder === "") {
      edit.delete(document.uri, lineRange);
    } else {
      edit.replace(document.uri, range, "");
    }
  } else {
    const fullRange = new vscode.Range(
      document.lineAt(range.start.line).range.start,
      document.lineAt(range.end.line).range.end
    );
    edit.replace(document.uri, fullRange, fixCode);
  }

  const applied = await vscode.workspace.applyEdit(edit);
  if (!applied) {
    return { status: "failed" };
  }

  // Gate 1: backend whole-file syntax check after the edit. Backend
  // unreachable -> fall through to the editor-diagnostics gate below.
  const verdict = await api.verify(language, document.getText());
  let broke = verdict ? !verdict.valid : false;
  let reason = verdict?.error ?? "";

  // Gate 2: VS Code's own language service. Catches everything the backend
  // check can't (TS type-level syntax, JSX, etc.). Fully automatic — the
  // user never has to click anything for this to run.
  if (!broke) {
    const fresh = await newErrorsAfterEdit(document.uri, baselineErrors);
    if (fresh > 0) {
      broke = true;
      reason = `${fresh} new editor error${fresh === 1 ? "" : "s"} after the fix`;
    }
  }

  if (!broke) {
    flashCheckmark(document, range.start.line);
    return { status: "applied" };
  }

  // The fix broke the file: restore the exact pre-edit state automatically.
  const restored = await replaceWholeDocument(document, snapshot);
  if (!restored) {
    await vscode.commands.executeCommand("undo");
  }

  // Auto-repair WITHOUT another user click: ask the backend for a real fix
  // (may add missing imports / define DB vars / rewrite the block). Verify
  // before applying so we never leave the user with new errors.
  const repair = await api.repair({
    language,
    content: snapshot,
    line: range.start.line + 1,
    endLine: range.end.line + 1,
    title: issue.title,
    message: issue.message,
    failedFix: fixCode,
    error: reason || "fix introduced syntax/editor errors",
  });

  if (repair?.fix_code) {
    const startLine = Math.min(Math.max(0, repair.line - 1), document.lineCount - 1);
    const endLine = Math.min(
      Math.max(startLine, repair.end_line - 1),
      document.lineCount - 1
    );
    const repairRange = new vscode.Range(
      document.lineAt(startLine).range.start,
      document.lineAt(endLine).range.end
    );
    const typed = await typewriterReplace(document, repairRange, repair.fix_code);
    if (typed) {
      const repairBroke =
        (await api.verify(language, document.getText()))?.valid === false ||
        (await newErrorsAfterEdit(document.uri, baselineErrors)) > 0;
      if (!repairBroke) {
        flashCheckmark(document, startLine);
        return { status: "self-corrected" };
      }
      await replaceWholeDocument(document, snapshot);
    }
  }

  // Last resort: comment annotation only (never invents new errors).
  const fallback = buildCommentFallback(document, range.start.line, issue);
  const fallbackContent = document
    .getText()
    .split("\n")
    .map((ln, i) => (i === range.start.line ? fallback : ln))
    .join("\n");
  const fallbackVerdict = await api.verify(language, fallbackContent);
  if (fallbackVerdict && !fallbackVerdict.valid) {
    return {
      status: "rolled-back",
      reason: reason || "the fix would have broken the file",
    };
  }

  const lineRange = document.lineAt(
    Math.min(range.start.line, document.lineCount - 1)
  ).range;
  const typed = await typewriterReplace(document, lineRange, fallback);
  if (!typed) {
    return {
      status: "rolled-back",
      reason: reason || "the fix would have broken the file",
    };
  }

  const stillBroken = await newErrorsAfterEdit(document.uri, baselineErrors);
  if (stillBroken > 0) {
    await replaceWholeDocument(document, snapshot);
    return {
      status: "rolled-back",
      reason: reason || "the fix would have broken the file",
    };
  }

  flashCheckmark(document, range.start.line);
  return { status: "self-corrected" };
}
