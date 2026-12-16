/*
 * End-to-end check without a VS Code host:
 *   real backend /api/v1/analyze -> real extension API client ->
 *   real DiagnosticsManager -> Problems entry + underline decoration.
 *
 * Start a development backend on CODLE_TEST_BACKEND_URL first.
 */
const assert = require("node:assert");
const Module = require("node:module");
const path = require("node:path");

const backendUrl = process.env.CODLE_TEST_BACKEND_URL || "http://127.0.0.1:8010";

class Position {
  constructor(line, character) {
    this.line = line;
    this.character = character;
  }
}
class Range {
  constructor(startLine, startCharacter, endLine, endCharacter) {
    this.start = new Position(startLine, startCharacter);
    this.end = new Position(endLine, endCharacter);
  }
  contains(position) {
    const afterStart =
      position.line > this.start.line ||
      (position.line === this.start.line && position.character >= this.start.character);
    const beforeEnd =
      position.line < this.end.line ||
      (position.line === this.end.line && position.character <= this.end.character);
    return afterStart && beforeEnd;
  }
  isEqual(other) {
    return (
      this.start.line === other.start.line &&
      this.start.character === other.start.character &&
      this.end.line === other.end.line &&
      this.end.character === other.end.character
    );
  }
}

const code = [
  'import sqlite3',
  'API_KEY = "sk-live-1234567890"',
  '',
  'def get_user(name):',
  '    conn = sqlite3.connect("app.db")',
  '    return conn.execute("SELECT * FROM users WHERE name = \'" + name + "\'").fetchall()',
  '',
].join("\n");
const lines = code.split("\n");
const uri = "file:///tmp/live_demo.py";

const document = {
  uri: { toString: () => uri, scheme: "file", fsPath: "/tmp/live_demo.py" },
  fileName: "/tmp/live_demo.py",
  languageId: "python",
  lineCount: lines.length,
  lineAt(line) {
    const text = lines[line] ?? "";
    return { text, range: new Range(line, 0, line, text.length) };
  },
  getText(range) {
    if (!range) return code;
    if (range.start.line === range.end.line) {
      return (lines[range.start.line] ?? "").slice(range.start.character, range.end.character);
    }
    return lines.slice(range.start.line, range.end.line + 1).join("\n");
  },
};

const paint = [];
const published = [];
const editor = {
  document,
  setDecorations(type, ranges) {
    if (ranges.length > 0) paint.push({ type, ranges });
  },
};

const vscode = {
  Range,
  Position,
  Uri: { parse: (value) => ({ toString: () => value, scheme: "file", fsPath: value }) },
  DecorationRangeBehavior: { ClosedClosed: 1 },
  OverviewRulerLane: { Right: 4 },
  DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2, Hint: 3 },
  Diagnostic: class Diagnostic {
    constructor(range, message, severity) {
      this.range = range;
      this.message = message;
      this.severity = severity;
    }
  },
  languages: {
    createDiagnosticCollection: () => ({
      set: (docUri, diagnostics) => published.push({ docUri, diagnostics }),
      delete: () => {},
      dispose: () => {},
    }),
  },
  window: {
    createTextEditorDecorationType: (options) => ({ options, dispose() {} }),
    visibleTextEditors: [editor],
    activeTextEditor: editor,
  },
  workspace: {
    getConfiguration: () => ({
      get: (key, fallback) => (key === "backendUrl" ? backendUrl : fallback),
    }),
    getWorkspaceFolder: () => undefined,
  },
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "vscode") return vscode;
  return originalLoad.call(this, request, parent, isMain);
};

(async () => {
  const { CodleApi } = require(path.join(__dirname, "..", "out", "api.js"));
  const { DiagnosticsManager } = require(path.join(__dirname, "..", "out", "diagnostics.js"));
  const api = new CodleApi(async () => undefined);

  const response = await api.analyze(document.fileName, "python", code);
  assert.ok(Array.isArray(response.issues), "the API must return issues");
  assert.ok(response.issues.length > 0, "the sample must produce real findings");
  console.log(
    "backend findings:",
    response.issues.map((issue) => `${issue.severity}:${issue.rule_id}@${issue.line}`).join(", ")
  );

  const manager = new DiagnosticsManager(api);
  const count = await manager.analyzeDocument(document, []);
  assert.strictEqual(count, response.issues.length, "every finding must be stored");
  const last = published.at(-1);
  assert.strictEqual(last.diagnostics.length, response.issues.length, "Problems entries");
  assert.ok(paint.length > 0, "underlines must be painted");
  assert.ok(
    paint.some((item) => item.type.options.borderWidth === "0 0 2px 0" && item.type.options.borderStyle === "solid"),
    "solid bottom border expected"
  );
  assert.ok(
    last.diagnostics.every((diagnostic) => diagnostic.source === "codle"),
    "every Problems entry must come from Codle"
  );
  const first = manager.getIssuesForDocument(document.uri)[0];
  assert.ok(first && first.fix_code !== undefined, "issue must carry fix data");
  manager.dispose();
  console.log("PASS: real backend findings become Problems entries and underlines");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
