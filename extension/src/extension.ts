import * as vscode from "vscode";
import { AuthManager } from "./auth";
import { CodleApi, CodleApiError } from "./api";
import { DiagnosticsManager, severityIcon } from "./diagnostics";
import { safeApplyFix } from "./safeApply";
import { registerCodeActions } from "./codeActions";

let debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
// Lines edited since the last analysis — these get the loading shimmer
const pendingEditedLines = new Map<string, Set<number>>();

export function activate(context: vscode.ExtensionContext): void {
  // The API reads the session through this indirection, so the two objects
  // can refer to each other without a circular initializer.
  let readToken: () => Promise<string | undefined> = async () => undefined;
  const api = new CodleApi(() => readToken());
  const auth = new AuthManager(context.secrets, api);
  readToken = () => auth.getToken();
  const diagnostics = new DiagnosticsManager(api);
  registerCodeActions(context, diagnostics);
  let signedIn = false;
  let signingIn = false;
  let authPrompted = false;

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

  function setStatusIdle(issueCount?: number): void {
    if (issueCount !== undefined) {
      lastIssueCount = issueCount;
    }
    if (signingIn) {
      statusBar.text = "$(sync~spin) Codle: signing in…";
      statusBar.tooltip = "Approve the GitHub code in your browser";
      statusBar.backgroundColor = undefined;
      statusBar.command = "codle.login";
      return;
    }
    if (!signedIn) {
      statusBar.text = "$(account) Codle: Sign in";
      statusBar.tooltip = "Connect GitHub to underline code problems in your editor";
      statusBar.backgroundColor = undefined;
      statusBar.command = "codle.login";
      return;
    }
    if (analyzing > 0) {
      statusBar.text = "$(sync~spin) Codle analyzing…";
      statusBar.tooltip = "Codle is analyzing your code";
      statusBar.backgroundColor = undefined;
      return;
    }
    const n = lastIssueCount;
    if (n <= 0) {
      statusBar.text = "$(check) Codle: 0 issues";
      statusBar.tooltip = "No Codle issues in this file — click to re-check";
      statusBar.backgroundColor = undefined;
      statusBar.command = "codle.analyzeFile";
    } else {
      statusBar.text = `$(warning) Codle: ${n} issue${n === 1 ? "" : "s"}`;
      statusBar.tooltip = "Click to jump to the next Codle issue";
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

  function showSignInPrompt(): void {
    if (authPrompted) {
      return;
    }
    authPrompted = true;
    void vscode.window
      .showWarningMessage(
        "Codle: connect GitHub to underline code problems in this editor.",
        "Connect GitHub"
      )
      .then((choice) => {
        authPrompted = false;
        if (choice) {
          void signIn();
        }
      });
  }

  async function signIn(): Promise<boolean> {
    if (signingIn) {
      return false;
    }
    signingIn = true;
    setStatusIdle();
    try {
      const ok = await auth.login();
      signedIn = ok || (await auth.isAuthenticated());
      if (ok) {
        for (const editor of vscode.window.visibleTextEditors) {
          if (editor.document.uri.scheme === "file") {
            void runAnalysis(editor.document);
          }
        }
      }
      return ok;
    } finally {
      signingIn = false;
      refreshStatusBar();
    }
  }

  async function runAnalysis(document: vscode.TextDocument): Promise<number> {
    if (!signedIn) {
      return 0;
    }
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
      if (err instanceof CodleApiError && err.status === 401) {
        diagnostics.clearDiagnostics(document.uri);
        signedIn = false;
        await auth.clearSession();
        setStatusIdle();
        showSignInPrompt();
        return 0;
      }
      if (err instanceof CodleApiError && err.status === 429) {
        // Keep the last underlines. The next edit starts a fresh analysis when
        // the hourly request budget has room again.
        vscode.window.setStatusBarMessage(
          "$(clock) Codle: analysis limit reached. The next edit retries.",
          8000
        );
        return 0;
      }
      diagnostics.clearDiagnostics(document.uri);
      if (!backendWarned) {
        backendWarned = true;
        const detail =
          err instanceof Error ? err.message : "The request failed.";
        vscode.window.showErrorMessage(`Codle: ${detail}`);
      }
      return 0;
    }
  }

  async function scanWorkspace(): Promise<void> {
    if (!signedIn && !(await signIn())) {
      return;
    }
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

  /** Check the saved session once, then start live analysis. */
  async function initialize(): Promise<void> {
    const user = await auth.validateSession();
    // A network failure keeps the token and is reported by analysis. Only a
    // 401 clears it, so the user is not asked to sign in again while offline.
    signedIn = Boolean(user) || (await auth.isAuthenticated());
    setStatusIdle();
    if (!signedIn) {
      if (vscode.window.visibleTextEditors.some((e) => e.document.uri.scheme === "file")) {
        showSignInPrompt();
      }
      return;
    }
    // Analyze files that are already open when the extension starts.
    for (const editor of vscode.window.visibleTextEditors) {
      if (editor.document.uri.scheme === "file") {
        void runAnalysis(editor.document);
      }
    }
  }

  void initialize();

  // Debounced real-time analysis
  function scheduleAnalysis(document: vscode.TextDocument): void {
    if (!signedIn) {
      return;
    }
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
        signedIn &&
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

          const hasFix = issue.fix_code !== null && issue.fix_code !== undefined;
          if (hasFix) {
            const replacement = issue.fix_code!.trim()
              ? `**\`${issue.fix_code!.trim()}\`**`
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
          // Always show Accept — if no fix_code came from the backend, applyFix
          // synthesizes a safe full-line fallback so the button never vanishes.
          md.appendMarkdown(
            `[$(check) Accept](command:codle.applyFix?${args} "Apply this fix") &nbsp;&nbsp; ` +
              `[$(close) Decline](command:codle.dismiss?${args} "Decline this issue") &nbsp;&nbsp; ` +
              `[$(book) Explain](command:codle.showIssue?${args} "Show more detail")`
          );

          return new vscode.Hover(md, diagnostics.getRange(issue.id));
        },
      }
    ),

    vscode.commands.registerCommand("codle.login", async () => {
      await signIn();
    }),

    vscode.commands.registerCommand("codle.logout", async () => {
      await auth.clearSession();
      signedIn = false;
      for (const editor of vscode.window.visibleTextEditors) {
        diagnostics.clearDocument(editor.document.uri);
      }
      setStatusIdle(0);
      vscode.window.showInformationMessage("Codle: Signed out.");
    }),

    vscode.commands.registerCommand("codle.scanWorkspace", scanWorkspace),

    vscode.commands.registerCommand("codle.analyzeFile", async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showWarningMessage("No active file to analyze.");
        return;
      }
      if (!signedIn && !(await signIn())) {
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

      const uri = vscode.Uri.parse(issue.documentUri);
      const document = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(document, { preserveFocus: false });
      const acceptedLine = range.start.line;

      // If the backend omitted fix_code, still Accept with a safe full-line note.
      if (issue.fix_code === null || issue.fix_code === undefined) {
        const lineText = document.lineAt(acceptedLine).text;
        const advice = issue.suggested_fix || issue.message || "review this line";
        const isPy = document.languageId === "python";
        issue.fix_code = isPy
          ? `${lineText.replace(/\s+$/, "")}  # FIXME(codle): ${advice}`
          : `${lineText.replace(/\s+$/, "")} /* FIXME(codle): ${advice} */`;
      }

      // Snapshot → apply → verify → auto-repair if needed → never leave new errors.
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
