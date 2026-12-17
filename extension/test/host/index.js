const assert = require("node:assert");
const path = require("node:path");
const vscode = require("vscode");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(label, check, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) {
      return value;
    }
    await sleep(150);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

function codleDiagnostics(uri) {
  return vscode.languages.getDiagnostics(uri).filter((d) => d.source === "codle");
}

function hoverText(hovers) {
  return hovers
    .map((hover) =>
      hover.contents
        .map((part) => (typeof part === "string" ? part : part.value))
        .join("\n")
    )
    .join("\n");
}

async function run() {
  const workspace =
    process.env.CODLE_TEST_WORKSPACE || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  assert.ok(workspace, "a test workspace folder must be open");

  const extension = vscode.extensions.getExtension("codle.codle");
  assert.ok(extension, "the Codle development extension must load");
  await extension.activate();
  assert.ok(extension.isActive, "the Codle extension must be active");
  console.log("HOST step 1: extension active");

  const fixture = vscode.Uri.file(path.join(workspace, "buggy_example.py"));
  const second = vscode.Uri.file(path.join(workspace, "second_file.py"));
  const document = await vscode.workspace.openTextDocument(fixture);
  await vscode.window.showTextDocument(document);
  await sleep(500);
  await vscode.commands.executeCommand("codle.analyzeFile");

  const diagnostics = await waitFor("6 Codle diagnostics", () => {
    const list = codleDiagnostics(fixture);
    return list.length === 6 ? list : undefined;
  });
  console.log(
    "HOST findings:",
    diagnostics.map((d) => `${d.code}@${d.range.start.line + 1}`).join(", ")
  );
  for (const rule of [
    "secret-hardcoded",
    "sql-injection",
    "sync-in-async",
    "todo-fixme",
    "console-log",
    "nested-loop",
  ]) {
    assert.ok(
      diagnostics.some((d) => d.code === rule),
      `missing diagnostic ${rule}`
    );
  }
  const secret = diagnostics.find((d) => d.code === "secret-hardcoded");
  assert.strictEqual(secret.severity, vscode.DiagnosticSeverity.Error);
  assert.strictEqual(secret.range.start.line, 2, "secret is on line 3");
  const sql = diagnostics.find((d) => d.code === "sql-injection");
  assert.strictEqual(sql.severity, vscode.DiagnosticSeverity.Error);
  assert.strictEqual(sql.range.start.line, 5, "SQL injection is on line 6");
  const todo = diagnostics.find((d) => d.code === "todo-fixme");
  assert.strictEqual(todo.severity, vscode.DiagnosticSeverity.Information);
  const consoleLog = diagnostics.find((d) => d.code === "console-log");
  assert.strictEqual(consoleLog.severity, vscode.DiagnosticSeverity.Information);
  const nested = diagnostics.find((d) => d.code === "nested-loop");
  assert.strictEqual(nested.severity, vscode.DiagnosticSeverity.Information);
  console.log("HOST step 2: diagnostics match the local engine");

  const hovers = await vscode.commands.executeCommand(
    "vscode.executeHoverProvider",
    fixture,
    sql.range.start
  );
  const text = hoverText(hovers);
  assert.match(text, /Possible SQL injection/, "hover must show the finding title");
  assert.match(text, /Accept/, "hover must show Accept");
  assert.match(text, /Decline/, "hover must show Decline");
  console.log("HOST step 3: hover card has the title and actions");

  const actions = await vscode.commands.executeCommand(
    "vscode.executeCodeActionProvider",
    fixture,
    consoleLog.range
  );
  const quickFix = actions.find(
    (action) => action.title === "Apply Codle fix: Debug console statement"
  );
  assert.ok(quickFix && quickFix.command, "Quick Fix for the debug statement must exist");
  await vscode.commands.executeCommand(
    quickFix.command.command,
    ...(quickFix.command.arguments || [])
  );
  await waitFor("console.log line to be removed", () => {
    return !document.getText().includes('console.log("debugging")');
  });
  await waitFor("5 Codle diagnostics after the fix", () => {
    const list = codleDiagnostics(fixture);
    return list.length === 5 && !list.some((d) => d.code === "console-log") ? list : undefined;
  });
  console.log("HOST step 4: Quick Fix applied, line removed, 5 findings left");

  await vscode.commands.executeCommand("codle.scanWorkspace");
  const secondDiagnostics = await waitFor("second_file.py diagnostics from workspace scan", () => {
    const list = codleDiagnostics(second);
    return list.length > 0 ? list : undefined;
  });
  console.log(
    "HOST step 5: workspace scan:",
    secondDiagnostics.map((d) => `${d.code}@${d.range.start.line + 1}`).join(", ")
  );
  assert.ok(
    secondDiagnostics.some((d) => d.code === "secret-hardcoded" && d.range.start.line === 0)
  );

  const secondDocument = await vscode.workspace.openTextDocument(second);
  await vscode.window.showTextDocument(secondDocument);
  const edit = new vscode.WorkspaceEdit();
  edit.delete(second, secondDocument.lineAt(0).rangeIncludingLineBreak);
  assert.ok(await vscode.workspace.applyEdit(edit), "the edit must apply");
  await waitFor("diagnostics to clear after the edit", () => {
    return codleDiagnostics(second).length === 0;
  });
  console.log("HOST step 6: debounced re-analysis cleared the edited file");

  await vscode.commands.executeCommand("codle.nextIssue");
  console.log("HOST step 7: nextIssue ran");

  console.log("ALL VS CODE HOST TESTS PASSED");
}

module.exports = { run };
