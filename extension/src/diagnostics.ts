import * as vscode from "vscode";
import { CodleApi } from "./api";
import { CodeIssue, Severity, StoredIssue } from "./types";

// Grammarly-style solid underlines, one color per severity.
// "vibe" (AI-generated design cliches) gets an ANIMATED rainbow underline:
// decorations can't run CSS animations, so we cycle the border color on a timer.
const SEVERITY_COLORS: Record<Exclude<Severity, "vibe">, string> = {
  critical: "#FF4D4F",
  warning: "#FA8C16",
  suggestion: "#E8B500",
  opportunity: "#52C41A",
};

const RAINBOW_COLORS = ["#ef4444", "#f59e0b", "#eab308", "#10b981", "#3b82f6", "#8b5cf6"];
const RAINBOW_TICK_MS = 160;

// Gray shimmer shown under code while an analysis request is in flight.
const SHIMMER_COLORS = ["#3f3f46", "#52525b", "#71717a", "#a1a1aa", "#71717a", "#52525b"];
const SHIMMER_TICK_MS = 110;

/**
 * Draw a solid bottom line, like a grammar checker.
 *
 * VS Code decoration types accept CSS border properties, and
 * borderWidth "0 0 2px 0" keeps only the bottom edge. The older build put a
 * full CSS declaration list into `textDecoration`, which VS Code does not
 * render as a border. This form is native and visible in every theme.
 */
function underlineOptions(color: string): vscode.DecorationRenderOptions {
  return {
    borderWidth: "0 0 2px 0",
    borderStyle: "solid",
    borderColor: color,
    rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
    overviewRulerColor: color,
    overviewRulerLane: vscode.OverviewRulerLane.Right,
  };
}

const STATIC_SEVERITIES: Exclude<Severity, "vibe">[] = [
  "critical",
  "warning",
  "suggestion",
  "opportunity",
];

export class DiagnosticsManager {
  private readonly staticTypes: Record<
    Exclude<Severity, "vibe">,
    vscode.TextEditorDecorationType
  >;
  private readonly vibePhaseTypes: vscode.TextEditorDecorationType[];
  private vibePhase = 0;
  private vibeTimer: ReturnType<typeof setInterval> | undefined;
  private readonly vibeRanges = new Map<string, vscode.Range[]>();

  private readonly shimmerPhaseTypes: vscode.TextEditorDecorationType[];
  private shimmerPhase = 0;
  private shimmerTimer: ReturnType<typeof setInterval> | undefined;
  private readonly loadingRanges = new Map<string, vscode.Range[]>();

  private readonly issueStore = new Map<string, StoredIssue>();
  private readonly issueRanges = new Map<string, vscode.Range>();
  private readonly dismissed = new Set<string>();
  private readonly diagnosticsCollection: vscode.DiagnosticCollection;
  // Lines where the user accepted a fix — final. AI must not re-flag them,
  // otherwise Codle keeps rewriting its own output in a loop.
  private readonly settledLines = new Map<string, Set<number>>();
  // A newer analysis must win over an older response that arrives late.
  private readonly analysisGeneration = new Map<string, number>();

  constructor(private readonly api: CodleApi) {
    this.diagnosticsCollection = vscode.languages.createDiagnosticCollection("codle");
    this.staticTypes = {} as Record<Exclude<Severity, "vibe">, vscode.TextEditorDecorationType>;
    for (const severity of STATIC_SEVERITIES) {
      this.staticTypes[severity] = vscode.window.createTextEditorDecorationType(
        underlineOptions(SEVERITY_COLORS[severity])
      );
    }
    this.vibePhaseTypes = RAINBOW_COLORS.map((color) =>
      vscode.window.createTextEditorDecorationType(underlineOptions(color))
    );
    this.shimmerPhaseTypes = SHIMMER_COLORS.map((color) =>
      vscode.window.createTextEditorDecorationType(underlineOptions(color))
    );
  }

  dispose(): void {
    this.diagnosticsCollection.dispose();
    this.stopRainbow();
    this.stopShimmer();
    for (const severity of STATIC_SEVERITIES) {
      this.staticTypes[severity].dispose();
    }
    for (const type of this.vibePhaseTypes) {
      type.dispose();
    }
    for (const type of this.shimmerPhaseTypes) {
      type.dispose();
    }
  }

  private startRainbow(): void {
    if (this.vibeTimer) {
      return;
    }
    this.vibeTimer = setInterval(() => {
      const previous = this.vibePhase;
      this.vibePhase = (this.vibePhase + 1) % this.vibePhaseTypes.length;
      for (const editor of vscode.window.visibleTextEditors) {
        const ranges = this.vibeRanges.get(editor.document.uri.toString());
        if (ranges && ranges.length > 0) {
          editor.setDecorations(this.vibePhaseTypes[previous], []);
          editor.setDecorations(this.vibePhaseTypes[this.vibePhase], ranges);
        }
      }
    }, RAINBOW_TICK_MS);
  }

  private stopRainbow(): void {
    if (this.vibeTimer) {
      clearInterval(this.vibeTimer);
      this.vibeTimer = undefined;
    }
  }

  private startShimmer(): void {
    if (this.shimmerTimer) {
      return;
    }
    this.shimmerTimer = setInterval(() => {
      const previous = this.shimmerPhase;
      this.shimmerPhase = (this.shimmerPhase + 1) % this.shimmerPhaseTypes.length;
      for (const editor of vscode.window.visibleTextEditors) {
        const ranges = this.loadingRanges.get(editor.document.uri.toString());
        if (ranges && ranges.length > 0) {
          editor.setDecorations(this.shimmerPhaseTypes[previous], []);
          editor.setDecorations(this.shimmerPhaseTypes[this.shimmerPhase], ranges);
        }
      }
    }, SHIMMER_TICK_MS);
  }

  private stopShimmer(): void {
    if (this.shimmerTimer) {
      clearInterval(this.shimmerTimer);
      this.shimmerTimer = undefined;
    }
  }

  /**
   * Show the animated loading shimmer while suggestions are being fetched.
   * Shimmers the lines the user just edited, plus every currently flagged
   * spot being re-checked. On a fresh file (nothing edited, nothing flagged
   * yet) it sweeps the visible code instead, like a scan.
   */
  showLoading(document: vscode.TextDocument, editedLines: number[]): void {
    const uriStr = document.uri.toString();
    const ranges: vscode.Range[] = [];
    const usedLines = new Set<number>();

    const addLine = (line: number): void => {
      if (line < 0 || line >= document.lineCount || usedLines.has(line)) {
        return;
      }
      usedLines.add(line);
      const text = document.lineAt(line).text;
      const firstNonWs = text.search(/\S/);
      if (firstNonWs === -1) {
        return;
      }
      ranges.push(new vscode.Range(line, firstNonWs, line, text.length));
    };

    for (const line of editedLines) {
      addLine(line);
    }

    for (const [id, issue] of this.issueStore) {
      if (issue.documentUri !== uriStr) {
        continue;
      }
      const range = this.issueRanges.get(id);
      if (range && !usedLines.has(range.start.line)) {
        usedLines.add(range.start.line);
        ranges.push(range);
      }
    }

    // First scan of a fresh file: sweep what's on screen
    if (ranges.length === 0) {
      const editor = vscode.window.visibleTextEditors.find(
        (e) => e.document.uri.toString() === uriStr
      );
      for (const visible of editor?.visibleRanges ?? []) {
        for (let line = visible.start.line; line <= visible.end.line; line++) {
          addLine(line);
        }
      }
    }

    if (ranges.length === 0) {
      return;
    }

    this.loadingRanges.set(uriStr, ranges);
    for (const editor of vscode.window.visibleTextEditors) {
      if (editor.document.uri.toString() === uriStr) {
        editor.setDecorations(this.shimmerPhaseTypes[this.shimmerPhase], ranges);
      }
    }
    this.startShimmer();
  }

  clearLoading(uri: vscode.Uri): void {
    this.loadingRanges.delete(uri.toString());
    for (const editor of vscode.window.visibleTextEditors) {
      if (editor.document.uri.toString() === uri.toString()) {
        for (const type of this.shimmerPhaseTypes) {
          editor.setDecorations(type, []);
        }
      }
    }
    if (this.loadingRanges.size === 0) {
      this.stopShimmer();
    }
  }

  getIssue(id: string): StoredIssue | undefined {
    return this.issueStore.get(id);
  }

  getRange(id: string): vscode.Range | undefined {
    return this.issueRanges.get(id);
  }

  getIssuesForDocument(uri: vscode.Uri): StoredIssue[] {
    return [...this.issueStore.values()]
      .filter((i) => i.documentUri === uri.toString())
      .sort((a, b) => a.line - b.line || a.column - b.column);
  }

  /** Next issue after `afterLine` (0-based), wrapping to the first issue. */
  getNextIssue(uri: vscode.Uri, afterLineZeroBased: number): StoredIssue | undefined {
    const issues = this.getIssuesForDocument(uri);
    if (issues.length === 0) {
      return undefined;
    }
    return (
      issues.find((i) => i.line - 1 > afterLineZeroBased) ?? issues[0]
    );
  }

  issueAt(uri: vscode.Uri, position: vscode.Position): StoredIssue | undefined {
    for (const [id, issue] of this.issueStore) {
      if (issue.documentUri !== uri.toString()) {
        continue;
      }
      const range = this.issueRanges.get(id);
      if (range?.contains(position)) {
        return issue;
      }
    }
    return undefined;
  }

  private dismissKey(issue: { documentUri: string; rule_id: string; line: number }): string {
    return `${issue.documentUri}|${issue.rule_id}|${issue.line}`;
  }

  /** Mark a line as accepted-and-final so AI suggestions can't churn on it. */
  settleLine(uri: vscode.Uri, zeroBasedLine: number): void {
    const key = uri.toString();
    let lines = this.settledLines.get(key);
    if (!lines) {
      lines = new Set<number>();
      this.settledLines.set(key, lines);
    }
    lines.add(zeroBasedLine);
  }

  dismiss(id: string): void {
    const issue = this.issueStore.get(id);
    if (!issue) {
      return;
    }
    this.dismissed.add(this.dismissKey(issue));
    this.issueStore.delete(id);
    this.issueRanges.delete(id);
    const uri = vscode.Uri.parse(issue.documentUri);
    this.refreshDecorations(uri);
    this.publishDiagnostics(uri);
  }

  async analyzeDocument(
    document: vscode.TextDocument,
    focusLinesZeroBased?: number[]
  ): Promise<number> {
    const config = vscode.workspace.getConfiguration("codle");
    if (!config.get<boolean>("enabled", true)) {
      return 0;
    }

    const workspaceFolder = vscode.workspace.getWorkspaceFolder(document.uri);
    const uriStr = document.uri.toString();
    const generation = (this.analysisGeneration.get(uriStr) ?? 0) + 1;
    this.analysisGeneration.set(uriStr, generation);
    // Backend expects 1-based line numbers
    const focusLines = focusLinesZeroBased
      ?.filter((l) => l >= 0 && l < document.lineCount)
      .map((l) => l + 1);
    const result = await this.api.analyze(
      document.fileName,
      document.languageId,
      document.getText(),
      workspaceFolder?.uri.fsPath,
      focusLines
    );

    // Typing started another analysis while this request was in flight. Keep
    // the newer one's state instead of painting stale ranges under new text.
    if (this.analysisGeneration.get(uriStr) !== generation) {
      return this.getIssuesForDocument(document.uri).length;
    }

    // Drop stale issues for this document
    for (const [id, issue] of this.issueStore) {
      if (issue.documentUri === uriStr) {
        this.issueStore.delete(id);
        this.issueRanges.delete(id);
      }
    }

    const maxLine = document.lineCount;

    for (const issue of result.issues) {
      const line = Math.min(Math.max(0, issue.line - 1), maxLine - 1);
      // Prefer full-line ranges for AI fixes so Accept replaces a whole statement
      // instead of splicing mid-expression (which creates syntax errors).
      const isAi = issue.rule_id.startsWith("ai-") || issue.rule_id === "ai-detected";
      const isCssLike =
        document.languageId === "css" ||
        document.languageId === "scss" ||
        document.languageId === "less" ||
        document.languageId === "html" ||
        issue.rule_id.startsWith("vibe-");
      const endLine = Math.min(
        issue.end_line ? issue.end_line - 1 : line,
        maxLine - 1
      );
      let range: vscode.Range;
      if (isAi || isCssLike || (issue.fix_code && issue.fix_code.includes("\n"))) {
        const start = document.lineAt(line).range.start;
        const end = document.lineAt(endLine).range.end;
        range = new vscode.Range(start, end);
      } else {
        const lineLength = document.lineAt(line).text.length;
        const col = Math.min(Math.max(0, issue.column), lineLength);
        let endCol = Math.min(
          issue.end_column ?? lineLength,
          document.lineAt(endLine).text.length
        );
        if (endCol <= col) {
          endCol = Math.min(lineLength, col + 1);
        }
        // An empty line has no visible text. Extend by one column so the
        // underline and the Problems entry still point at the line.
        if (endCol <= col) {
          endCol = col + 1;
        }
        range = new vscode.Range(line, col, endLine, endCol);
      }

      const stored: StoredIssue = {
        ...issue,
        filePath: document.fileName,
        documentUri: uriStr,
        originalText: document.getText(range),
      };

      if (this.dismissed.has(this.dismissKey(stored))) {
        continue;
      }

      // Accepted lines are final: suppress fresh AI churn on them.
      // Deterministic rule hits still show (they only fire on real regressions).
      if (isAi && this.settledLines.get(uriStr)?.has(range.start.line)) {
        continue;
      }

      this.issueStore.set(issue.id, stored);
      this.issueRanges.set(issue.id, range);
    }

    this.refreshDecorations(document.uri);
    this.publishDiagnostics(document.uri);
    return this.getIssuesForDocument(document.uri).length;
  }

  /** Remove Codle entries from the Problems panel for one document. */
  clearDiagnostics(uri: vscode.Uri): void {
    this.diagnosticsCollection.delete(uri);
  }

  private publishDiagnostics(uri: vscode.Uri): void {
    const diagnostics: vscode.Diagnostic[] = [];
    for (const issue of this.getIssuesForDocument(uri)) {
      const range = this.issueRanges.get(issue.id);
      if (!range) {
        continue;
      }
      const diagnostic = new vscode.Diagnostic(
        range,
        issue.message,
        diagnosticSeverity(issue.severity)
      );
      diagnostic.source = "codle";
      diagnostic.code = issue.rule_id;
      diagnostics.push(diagnostic);
    }
    this.diagnosticsCollection.set(uri, diagnostics);
  }

  refreshDecorations(uri: vscode.Uri): void {
    const editors = vscode.window.visibleTextEditors.filter(
      (e) => e.document.uri.toString() === uri.toString()
    );
    if (editors.length === 0) {
      return;
    }

    const bySeverity: Record<Severity, vscode.Range[]> = {
      critical: [],
      warning: [],
      suggestion: [],
      opportunity: [],
      vibe: [],
    };

    for (const [id, issue] of this.issueStore) {
      if (issue.documentUri !== uri.toString()) {
        continue;
      }
      const range = this.issueRanges.get(id);
      if (range) {
        bySeverity[issue.severity].push(range);
      }
    }

    this.vibeRanges.set(uri.toString(), bySeverity.vibe);

    for (const editor of editors) {
      for (const severity of STATIC_SEVERITIES) {
        editor.setDecorations(this.staticTypes[severity], bySeverity[severity]);
      }
      // Clear all rainbow phases, then paint the current one
      for (const type of this.vibePhaseTypes) {
        editor.setDecorations(type, []);
      }
      editor.setDecorations(this.vibePhaseTypes[this.vibePhase], bySeverity.vibe);
    }

    // Only run the animation timer while rainbow underlines are on screen
    const anyVibe = [...this.vibeRanges.values()].some((r) => r.length > 0);
    if (anyVibe) {
      this.startRainbow();
    } else {
      this.stopRainbow();
    }
  }

  clearDocument(uri: vscode.Uri): void {
    // Invalidate an in-flight response for this document too.
    this.analysisGeneration.delete(uri.toString());
    for (const [id, issue] of this.issueStore) {
      if (issue.documentUri === uri.toString()) {
        this.issueStore.delete(id);
        this.issueRanges.delete(id);
      }
    }
    this.settledLines.delete(uri.toString());
    this.clearDiagnostics(uri);
    this.refreshDecorations(uri);
  }
}

function diagnosticSeverity(severity: Severity): vscode.DiagnosticSeverity {
  switch (severity) {
    case "critical":
      return vscode.DiagnosticSeverity.Error;
    case "warning":
      return vscode.DiagnosticSeverity.Warning;
    case "suggestion":
    case "opportunity":
      return vscode.DiagnosticSeverity.Information;
    case "vibe":
      return vscode.DiagnosticSeverity.Hint;
    default:
      return vscode.DiagnosticSeverity.Information;
  }
}

/** VS Code codicon markup for hovers (no emojis). */
export function severityIcon(severity: CodeIssue["severity"]): string {
  switch (severity) {
    case "critical": return "$(error)";
    case "warning": return "$(warning)";
    case "suggestion": return "$(lightbulb)";
    case "opportunity": return "$(rocket)";
    case "vibe": return "$(wand)";
    default: return "$(circle-outline)";
  }
}
