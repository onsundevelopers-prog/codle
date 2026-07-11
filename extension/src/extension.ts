import * as vscode from "vscode";
import { AuthManager } from "./auth";
import { CodleApi } from "./api";
import { DiagnosticsManager, severityIcon } from "./diagnostics";
import { safeApplyFix } from "./safeApply";

let debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
// Lines edited since the last analysis — these get the loading shimmer
const pendingEditedLines = new Map<string, Set<number>>();

export function activate(context: vscode.ExtensionContext): void {
  const auth = new AuthManager(context.secrets);
  const api = new CodleApi(() => auth.getToken());
  const diagnostics = new DiagnosticsManager(api);

  // Status bar
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBar.command = "codle.login";
  statusBar.text = "$(shield) Codle";
  statusBar.tooltip = "Codle — click to sign in";
  statusBar.show();

  let analyzing = 0;
  let backendWarned = false;

  function setStatusIdle(issueCount?: number): void {
    if (analyzing > 0) {
      statusBar.text = "$(sync~spin) Codle: analyzing…";
      statusBar.tooltip = "Codle is analyzing your code";
    } else if (issueCount !== undefined) {
      statusBar.text = `$(shield) Codle: ${issueCount} issue${issueCount === 1 ? "" : "s"}`;
      statusBar.tooltip = "Codle analysis complete";
    } else {
      statusBar.text = "$(shield) Codle";
      statusBar.tooltip = "Codle is active";
    }
  }

  async function runAnalysis(document: vscode.TextDocument): Promise<number> {
    analyzing++;
    setStatusIdle();

    const key = document.uri.toString();
    const edited = [...(pendingEditedLines.get(key) ?? [])];
    pendingEditedLines.delete(key);
    diagnostics.showLoading(document, edited);

    try {
      const count = await diagnostics.analyzeDocument(document, edited);
      diagnostics.clearLoading(document.uri);
      analyzing--;
      setStatusIdle(count);
      return count;
    } catch (err) {
      diagnostics.clearLoading(document.uri);
      analyzing--;
      setStatusIdle();
      if (!backendWarned) {
        backendWarned = true;
        vscode.window.showErrorMessage(
          "Codle: Can't reach the backend at " +
            vscode.workspace.getConfiguration("codle").get("backendUrl") +
            ". Is the server running?"
        );
      }
      return 0;
    }
  }

  async function refreshStatusBar(): Promise<void> {
    const user = await auth.getUser();
    if (user) {
      statusBar.command = undefined;
    } else {
      statusBar.text = "$(shield) Codle: Sign in";
      statusBar.command = "codle.login";
    }
  }

  refreshStatusBar();

  // Analyze files that are already open when the extension starts
  for (const editor of vscode.window.visibleTextEditors) {
    if (editor.document.uri.scheme === "file") {
      runAnalysis(editor.document);
    }
  }

  // Auto-login prompt on first launch
  auth.isAuthenticated().then(async (ok) => {
    if (!ok) {
      const choice = await vscode.window.showInformationMessage(
        "Welcome to Codle! Sign in to start analyzing your code.",
        "Continue with Google",
        "Later"
      );
      if (choice === "Continue with Google") {
        await auth.login();
        refreshStatusBar();
      }
    }
  });

  // Debounced real-time analysis
  function scheduleAnalysis(document: vscode.TextDocument): void {
    const key = document.uri.toString();
    const existing = debounceTimers.get(key);
    if (existing) {
      clearTimeout(existing);
    }

    const debounceMs = vscode.workspace.getConfiguration("codle").get<number>("debounceMs", 400);
    const timer = setTimeout(() => {
      runAnalysis(document);
      debounceTimers.delete(key);
    }, debounceMs);
    debounceTimers.set(key, timer);
  }

  context.subscriptions.push(
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.scheme === "file") {
        const key = e.document.uri.toString();
        let lines = pendingEditedLines.get(key);
        if (!lines) {
          lines = new Set<number>();
          pendingEditedLines.set(key, lines);
        }
        for (const change of e.contentChanges) {
          const addedLines = change.text.split("\n").length - 1;
          const endLine = change.range.start.line + Math.max(addedLines, 0);
          for (let line = change.range.start.line; line <= endLine; line++) {
            lines.add(line);
          }
        }
        scheduleAnalysis(e.document);
      }
    }),

    vscode.workspace.onDidOpenTextDocument((doc) => {
      if (doc.uri.scheme === "file") {
        scheduleAnalysis(doc);
      }
    }),

    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (
        editor &&
        editor.document.uri.scheme === "file" &&
        diagnostics.getIssuesForDocument(editor.document.uri).length === 0
      ) {
        scheduleAnalysis(editor.document);
      }
    }),

    // Redraw underlines when editors become visible (e.g. switching tabs back)
    vscode.window.onDidChangeVisibleTextEditors((editors) => {
      for (const editor of editors) {
        diagnostics.refreshDecorations(editor.document.uri);
      }
    }),

    // Grammarly-style: clicking an underlined issue opens the native VS Code
    // hover card at the cursor (one consistent UI everywhere).
    vscode.window.onDidChangeTextEditorSelection((e) => {
      if (e.kind !== vscode.TextEditorSelectionChangeKind.Mouse) {
        return;
      }
      const selection = e.selections[0];
      if (!selection || !selection.isEmpty) {
        return;
      }
      const issue = diagnostics.issueAt(e.textEditor.document.uri, selection.active);
      if (issue) {
        vscode.commands.executeCommand("editor.action.showHover");
      }
    }),

    vscode.workspace.onDidCloseTextDocument((doc) => {
      diagnostics.clearDocument(doc.uri);
      debounceTimers.delete(doc.uri.toString());
      pendingEditedLines.delete(doc.uri.toString());
    }),

    // Hover mini-card with Accept / Dismiss links
    vscode.languages.registerHoverProvider(
      { scheme: "file" },
      {
        provideHover(document, position) {
          const issue = diagnostics.issueAt(document.uri, position);
          if (!issue) {
            return undefined;
          }

          const args = encodeURIComponent(JSON.stringify([issue.id]));
          const md = new vscode.MarkdownString(undefined, true);
          md.isTrusted = true;

          md.appendMarkdown(`**${severityIcon(issue.severity)} ${issue.title}**\n\n`);

          if (issue.fix_code !== null && issue.fix_code !== undefined) {
            const replacement = issue.fix_code.trim()
              ? `**\`${issue.fix_code.trim()}\`**`
              : "*(remove)*";
            md.appendMarkdown(`~~\`${issue.originalText.trim()}\`~~ → ${replacement}\n\n`);
          }

          // Technical description first, then the same thing in everyday words
          md.appendMarkdown(`${issue.message}\n\n`);
          const plain = issue.layman || issue.explanation;
          if (plain && plain !== issue.message) {
            md.appendMarkdown(`**In plain English:** ${plain}\n\n`);
          }
          if (issue.best_action) {
            md.appendMarkdown(`$(compass) Best move: ${issue.best_action}\n\n`);
          }
          md.appendMarkdown(`---\n\n`);
          md.appendMarkdown(
            (issue.fix_code !== null && issue.fix_code !== undefined
              ? `[$(check) Accept](command:codle.applyFix?${args} "Apply this fix") &nbsp;&nbsp; `
              : "") +
              `[$(close) Decline](command:codle.dismiss?${args} "Decline this issue") &nbsp;&nbsp; ` +
              `[$(book) Explain](command:codle.showIssue?${args} "Open the Codle card")`
          );

          return new vscode.Hover(md, diagnostics.getRange(issue.id));
        },
      }
    ),

    vscode.commands.registerCommand("codle.login", async () => {
      await auth.login();
      refreshStatusBar();
    }),

    vscode.commands.registerCommand("codle.logout", async () => {
      await auth.clearSession();
      refreshStatusBar();
      vscode.window.showInformationMessage("Codle: Signed out.");
    }),

    vscode.commands.registerCommand("codle.analyzeFile", async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showWarningMessage("No active file to analyze.");
        return;
      }
      const count = await runAnalysis(editor.document);
      vscode.window.showInformationMessage(`Codle: Analysis complete — ${count} issue(s) found.`);
    }),

    vscode.commands.registerCommand("codle.showIssue", async (issueId: string) => {
      const issue = diagnostics.getIssue(issueId);
      const range = diagnostics.getRange(issueId);
      if (!issue || !range) {
        return;
      }
      const editor = vscode.window.visibleTextEditors.find(
        (e) => e.document.uri.toString() === issue.documentUri
      );
      if (editor) {
        // Native VS Code hover is the single Codle UI — no custom popups
        editor.selection = new vscode.Selection(range.start, range.start);
        editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
        await vscode.commands.executeCommand("editor.action.showHover");
      }
    }),

    vscode.commands.registerCommand("codle.dismiss", (issueId: string) => {
      diagnostics.dismiss(issueId);
    }),

    vscode.commands.registerCommand("codle.applyFix", async (issueId: string) => {
      const issue = diagnostics.getIssue(issueId);
      if (!issue || issue.fix_code === null || issue.fix_code === undefined) {
        return;
      }
      const range = diagnostics.getRange(issueId);
      if (!range) {
        return;
      }

      const uri = vscode.Uri.parse(issue.documentUri);
      const document = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(document, { preserveFocus: false });

      // Snapshot → apply → verify → checkmark, or rollback + self-correct.
      const outcome = await safeApplyFix(api, document, issue, range);

      switch (outcome.status) {
        case "applied":
          diagnostics.dismiss(issueId);
          diagnostics.settleLine(document.uri, range.start.line);
          vscode.window.setStatusBarMessage(`$(check) Codle: fixed "${issue.title}"`, 3000);
          runAnalysis(document);
          break;
        case "self-corrected":
          diagnostics.dismiss(issueId);
          diagnostics.settleLine(document.uri, range.start.line);
          vscode.window.setStatusBarMessage(
            `$(check) Codle: applied a safe version of "${issue.title}"`,
            4000
          );
          runAnalysis(document);
          break;
        case "rolled-back":
          vscode.window.showWarningMessage(
            `Codle: that fix would have broken the file (${outcome.reason}). ` +
              `Your code was restored — nothing changed.`
          );
          break;
        case "failed":
          vscode.window.showWarningMessage("Codle: couldn't apply the fix. Nothing changed.");
          break;
      }
    }),

    diagnostics,
    statusBar
  );
}

export function deactivate(): void {
  debounceTimers.forEach(clearTimeout);
  debounceTimers.clear();
}
