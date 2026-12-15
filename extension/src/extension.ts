import * as vscode from "vscode";
import { AuthManager } from "./auth";
import { CodleApi, CodleApiError, DEFAULT_BACKEND_URL } from "./api";
import { DiagnosticsManager, severityIcon } from "./diagnostics";
import { canApplyFix } from "./fixPolicy";
import { safeApplyFix } from "./safeApply";
import { registerCodeActions } from "./codeActions";

let debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
// Lines edited since the last analysis — these get the loading shimmer
const pendingEditedLines = new Map<string, Set<number>>();

export function activate(context: vscode.ExtensionContext): void {
  const auth = new AuthManager(context.secrets);
  const api = new CodleApi(() => auth.getToken());
  const diagnostics = new DiagnosticsManager(api);
  registerCodeActions(context, diagnostics);

  // Status bar (bottom-left): always shows how many Codle issues are open.
  // Click jumps to the next issue popup.
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 1000);
  statusBar.command = "codle.nextIssue";
  statusBar.text = "$(shield) Codle";
  statusBar.tooltip = "Codle — click to jump to the next issue";
  statusBar.show();

  let analyzing = 0;
  let backendWarned = false;
  let lastIssueCount = 0;
  let accountLabel: string | null = null;

  async function refreshAccount(): Promise<void> {
    try {
      const [token, user] = await Promise.all([auth.getToken(), auth.getUser()]);
      if (token && user) {
        accountLabel = `signed in as ${user.name || user.github_login || user.email || user.id}`;
      } else if (token) {
        accountLabel = "signed in";
      } else {
        accountLabel = null;
      }
    } catch {
      accountLabel = null;
    }
    setStatusIdle(lastIssueCount);
  }

  function setStatusIdle(issueCount?: number): void {
    if (issueCount !== undefined) {
      lastIssueCount = issueCount;
    }
    const account = accountLabel ?? "not signed in — run \"Codle: Connect GitHub\"";
    if (analyzing > 0) {
      statusBar.text = "$(sync~spin) Codle analyzing…";
      statusBar.tooltip = `Codle is analyzing your code · ${account}`;
      statusBar.backgroundColor = undefined;
      return;
    }
    const n = lastIssueCount;
    if (n <= 0) {
      statusBar.text = "$(check) Codle: 0 issues";
      statusBar.tooltip = `No Codle issues in this file — click to re-check · ${account}`;
      statusBar.backgroundColor = undefined;
      statusBar.command = "codle.analyzeFile";
    } else {
      statusBar.text = `$(warning) Codle: ${n} issue${n === 1 ? "" : "s"}`;
      statusBar.tooltip = `Click to jump to the next Codle issue · ${account}`;
      statusBar.backgroundColor = new vscode.ThemeColor("statusBarItem.warningBackground");
      statusBar.command = "codle.nextIssue";
    }
  }

  async function showIssueHover(issueId: string): Promise<void> {
    const issue = diagnostics.getIssue(issueId);
    const range = diagnostics.getRange(issueId);
    if (!issue || !range) {
      return;
    }
    const editor = vscode.window.visibleTextEditors.find(
      (e) => e.document.uri.toString() === issue.documentUri
    );
    if (!editor) {
      return;
    }
    editor.selection = new vscode.Selection(range.start, range.start);
    editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    await vscode.commands.executeCommand("editor.action.showHover");
  }

  async function advanceToNextIssue(
    document: vscode.TextDocument,
    afterLineZeroBased: number
  ): Promise<void> {
    // Re-analyze first so the next popup reflects the post-fix file.
    const count = await runAnalysis(document);
    setStatusIdle(count);
    if (count <= 0) {
      return;
    }
    const next = diagnostics.getNextIssue(document.uri, afterLineZeroBased);
    if (next) {
      await showIssueHover(next.id);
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
      backendWarned = false;
      setStatusIdle(count);
      return count;
    } catch (err) {
      diagnostics.clearLoading(document.uri);
      diagnostics.clearDiagnostics(document.uri);
      analyzing--;
      setStatusIdle();
      if (!backendWarned) {
        backendWarned = true;
        const backendUrl = vscode.workspace
          .getConfiguration("codle")
          .get<string>("backendUrl", DEFAULT_BACKEND_URL);
        const status = err instanceof CodleApiError ? err.status : 0;
        if (status === 401) {
          vscode.window.showErrorMessage(
            "Codle: sign in with \"Codle: Connect GitHub\", or check codle.backendUrl in Settings."
          );
        } else if (status === 429) {
          vscode.window.showWarningMessage(
            "Codle: request limit reached. Wait a moment and try again."
          );
        } else if (status >= 400) {
          vscode.window.showErrorMessage(
            `Codle: the backend refused the analysis (HTTP ${status}). Check codle.backendUrl in Settings.`
          );
        } else {
          vscode.window.showErrorMessage(
            "Codle: can't reach the backend at " +
              backendUrl +
              ". Check codle.backendUrl in Settings and your network."
          );
        }
      }
      return 0;
    }
  }

  async function scanWorkspace(): Promise<void> {
    if (!vscode.workspace.workspaceFolders?.length) {
      vscode.window.showWarningMessage("Codle: open a workspace folder before scanning.");
      return;
    }

    const limit = Math.max(
      1,
      vscode.workspace.getConfiguration("codle").get<number>("scanWorkspaceLimit", 100)
    );
    const uris = await vscode.workspace.findFiles(
      "**/*.{py,js,jsx,ts,tsx,css,scss,less,html}",
      "**/{node_modules,.git,dist,out,build,coverage}/**"
    );
    if (uris.length === 0) {
      vscode.window.showInformationMessage("Codle: no supported source files found.");
      return;
    }

    const selected = uris.slice(0, limit);
    let scanned = 0;
    let issues = 0;
    let failed = 0;
    let cancelled = false;

    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: "Codle: scanning workspace",
        cancellable: true,
      },
      async (progress, token) => {
        for (let index = 0; index < selected.length; index++) {
          if (token.isCancellationRequested) {
            cancelled = true;
            break;
          }
          progress.report({
            message: `${index + 1}/${selected.length}`,
            increment: 100 / selected.length,
          });
          try {
            const document = await vscode.workspace.openTextDocument(selected[index]);
            issues += await diagnostics.analyzeDocument(document);
            scanned++;
          } catch {
            failed++;
          }
        }
      }
    );

    const skipped = Math.max(0, uris.length - selected.length);
    const parts = [`${scanned} file${scanned === 1 ? "" : "s"} scanned`, `${issues} issue${issues === 1 ? "" : "s"}`];
    if (skipped > 0) {
      parts.push(`${skipped} skipped by the ${limit}-file limit`);
    }
    if (failed > 0) {
      parts.push(`${failed} failed`);
    }
    if (cancelled) {
      parts.push("cancelled");
    }
    vscode.window.showInformationMessage(`Codle: ${parts.join(", ")}.`);
  }

  async function refreshStatusBar(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (editor) {
      setStatusIdle(diagnostics.getIssuesForDocument(editor.document.uri).length);
    } else {
      setStatusIdle(lastIssueCount);
    }
  }

  refreshStatusBar();
  void refreshAccount();

  // Analyze files that are already open when the extension starts
  for (const editor of vscode.window.visibleTextEditors) {
    if (editor.document.uri.scheme === "file") {
      runAnalysis(editor.document);
    }
  }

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
      if (editor) {
        setStatusIdle(diagnostics.getIssuesForDocument(editor.document.uri).length);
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

          const hasFix = canApplyFix(issue);
          if (hasFix) {
            const replacement = issue.fix_code!.trim()
              ? `**\`${issue.fix_code!.trim()}\`**`
              : "*(remove)*";
            md.appendMarkdown(`~~\`${issue.originalText.trim()}\`~~ → ${replacement}\n\n`);
          } else {
            md.appendMarkdown("*No verified automatic fix for this finding. Apply the guidance by hand.*\n\n");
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
          // Accept appears only when a real, applicable fix exists. A comment
          // marker is never offered as a repair.
          const actions: string[] = [];
          if (hasFix) {
            actions.push(`[$(check) Accept](command:codle.applyFix?${args} "Apply this fix")`);
          }
          actions.push(`[$(close) Decline](command:codle.dismiss?${args} "Decline this issue")`);
          actions.push(`[$(book) Explain](command:codle.showIssue?${args} "Show more detail")`);
          md.appendMarkdown(actions.join(" &nbsp;&nbsp; "));

          return new vscode.Hover(md, diagnostics.getRange(issue.id));
        },
      }
    ),

    vscode.commands.registerCommand("codle.login", async () => {
      const backendUrl = vscode.workspace
        .getConfiguration("codle")
        .get<string>("backendUrl", DEFAULT_BACKEND_URL);
      const controller = new AbortController();
      try {
        const user = await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: "Codle: signing in with GitHub",
            cancellable: true,
          },
          async (progress, token) => {
            token.onCancellationRequested(() => controller.abort());
            return auth.login(
              backendUrl,
              async (info) => {
                progress.report({ message: `Enter code ${info.userCode}` });
                const uri = /^https?:\/\//i.test(info.verificationUri)
                  ? info.verificationUri
                  : `https://${info.verificationUri}`;
                await vscode.env.openExternal(vscode.Uri.parse(uri));
                void vscode.window.showInformationMessage(
                  `Codle: enter code ${info.userCode} at ${uri} to finish signing in.`
                );
              },
              controller.signal
            );
          }
        );
        await refreshAccount();
        refreshStatusBar();
        vscode.window.showInformationMessage(
          `Codle: signed in as ${user.name || user.github_login || user.email || user.id}.`
        );
      } catch (err) {
        await refreshAccount();
        refreshStatusBar();
        const message = err instanceof Error ? err.message : "GitHub sign-in failed.";
        if (/cancelled/i.test(message)) {
          vscode.window.showInformationMessage("Codle: sign-in cancelled.");
        } else {
          vscode.window.showErrorMessage(`Codle: ${message}`);
        }
      }
    }),

    vscode.commands.registerCommand("codle.logout", async () => {
      await auth.clearSession();
      await refreshAccount();
      refreshStatusBar();
      vscode.window.showInformationMessage("Codle: Signed out.");
    }),

    vscode.commands.registerCommand("codle.scanWorkspace", scanWorkspace),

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
      await showIssueHover(issueId);
    }),

    vscode.commands.registerCommand("codle.nextIssue", async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        return;
      }
      const cursorLine = editor.selection.active.line;
      let next = diagnostics.getNextIssue(editor.document.uri, cursorLine);
      if (!next) {
        await runAnalysis(editor.document);
        next = diagnostics.getNextIssue(editor.document.uri, cursorLine);
      }
      if (next) {
        await showIssueHover(next.id);
      } else {
        vscode.window.showInformationMessage("Codle: no issues in this file.");
      }
    }),

    vscode.commands.registerCommand("codle.dismiss", (issueId: string) => {
      diagnostics.dismiss(issueId);
      const editor = vscode.window.activeTextEditor;
      if (editor) {
        setStatusIdle(diagnostics.getIssuesForDocument(editor.document.uri).length);
      }
    }),

    vscode.commands.registerCommand("codle.applyFix", async (issueId: string) => {
      const issue = diagnostics.getIssue(issueId);
      if (!issue) {
        return;
      }
      const range = diagnostics.getRange(issueId);
      if (!range) {
        return;
      }

      if (!canApplyFix(issue)) {
        vscode.window.showWarningMessage(
          "Codle: this finding has no verified automatic fix. Apply the guidance by hand."
        );
        return;
      }

      const uri = vscode.Uri.parse(issue.documentUri);
      const document = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(document, { preserveFocus: false });
      const acceptedLine = range.start.line;

      // Snapshot → apply → verify → verified repair only when needed.
      const outcome = await safeApplyFix(api, document, issue, range);

      switch (outcome.status) {
        case "applied":
        case "self-corrected":
          diagnostics.dismiss(issueId);
          diagnostics.settleLine(document.uri, acceptedLine);
          vscode.window.setStatusBarMessage(
            outcome.status === "applied"
              ? `$(check) Codle: fixed "${issue.title}"`
              : `$(check) Codle: auto-repaired "${issue.title}"`,
            3000
          );
          // Automatically open the next issue popup — no extra click.
          await advanceToNextIssue(document, acceptedLine);
          break;
        case "refused":
          vscode.window.showWarningMessage(`Codle: ${outcome.reason}`);
          break;
        case "rolled-back":
          vscode.window.showWarningMessage(
            `Codle: the automatic fix was not safe (${outcome.reason}). ` +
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
