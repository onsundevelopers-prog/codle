import * as vscode from "vscode";
import { DiagnosticsManager } from "./diagnostics";
import { canApplyFix } from "./fixPolicy";

/**
 * Quick Fix actions backed by real Codle issues. The action delegates to the
 * existing safe-apply command, so the edit still goes through snapshot,
 * verification and rollback. Findings without a real fix (including
 * comment-only markers) do not offer a Quick Fix.
 */
export function registerCodeActions(
  context: vscode.ExtensionContext,
  diagnostics: DiagnosticsManager
): void {
  const provider: vscode.CodeActionProvider = {
    provideCodeActions(document, range) {
      const issue = diagnostics.issueAt(document.uri, range.start);
      const issueRange = issue ? diagnostics.getRange(issue.id) : undefined;
      if (!issue || !issueRange || !canApplyFix(issue)) {
        return [];
      }

      const action = new vscode.CodeAction(
        `Apply Codle fix: ${issue.title}`,
        vscode.CodeActionKind.QuickFix
      );
      action.command = {
        command: "codle.applyFix",
        title: "Apply Codle fix",
        arguments: [issue.id],
      };
      action.isPreferred = true;
      action.diagnostics = vscode.languages
        .getDiagnostics(document.uri)
        .filter(
          (diagnostic) =>
            diagnostic.source === "codle" &&
            diagnostic.code === issue.rule_id &&
            diagnostic.range.isEqual(issueRange)
        );
      return [action];
    },
  };

  context.subscriptions.push(
    vscode.languages.registerCodeActionsProvider(
      { scheme: "file" },
      provider,
      { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] }
    )
  );
}
