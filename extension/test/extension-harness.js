/*
 * Runs the extension's real sign-in and underline logic with a small VS Code
 * stub. It proves three things without an editor:
 *   1. a GitHub device code becomes a saved Codle session;
 *   2. an API issue becomes a Problems entry;
 *   3. the underline decoration draws a real bottom border.
 *
 * It does not replace a VS Code extension-host test. It catches the wiring
 * mistakes that left the editor with no underlines.
 */
const assert = require("node:assert");
const Module = require("node:module");
const path = require("node:path");

// ---------------------------------------------------------------------------
// VS Code stub
// ---------------------------------------------------------------------------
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

const decorationTypes = [];
const decorationPaints = [];
const diagnosticsSets = [];

const documentUri = "file:///tmp/demo.py";
const lines = [
  "import os",
  "password = 'hunter2'",
  "print(password)",
];
const document = {
  uri: { toString: () => documentUri, scheme: "file", fsPath: "/tmp/demo.py" },
  fileName: "/tmp/demo.py",
  languageId: "python",
  lineCount: lines.length,
  lineAt(line) {
    const text = lines[line] ?? "";
    return {
      text,
      range: new Range(line, 0, line, text.length),
      rangeIncludingLineBreak: new Range(line, 0, line + 1, 0),
    };
  },
  getText(range) {
    if (!range) {
      return lines.join("\n");
    }
    if (range.start.line === range.end.line) {
      return (lines[range.start.line] ?? "").slice(range.start.character, range.end.character);
    }
    return lines.slice(range.start.line, range.end.line + 1).join("\n");
  },
};

const editor = {
  document,
  setDecorations(type, ranges) {
    if (ranges.length > 0) {
      decorationPaints.push({ type, ranges });
    }
  },
};

const vscode = {
  Range,
  Position,
  Uri: {
    parse: (value) => ({ toString: () => value, scheme: "file", fsPath: value }),
  },
  DecorationRangeBehavior: { ClosedClosed: 1 },
  OverviewRulerLane: { Right: 4 },
  DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2, Hint: 3 },
  Diagnostic: class Diagnostic {
    constructor(range, message, severity) {
      this.range = range;
      this.message = message;
      this.severity = severity;
      this.source = undefined;
      this.code = undefined;
    }
  },
  languages: {
    createDiagnosticCollection: () => ({
      set: (uri, diagnostics) => diagnosticsSets.push({ uri, diagnostics }),
      delete: () => {},
      dispose: () => {},
    }),
  },
  window: {
    createTextEditorDecorationType: (options) => {
      const type = { options, dispose() {} };
      decorationTypes.push(type);
      return type;
    },
    visibleTextEditors: [editor],
    activeTextEditor: editor,
    showErrorMessage: async () => undefined,
    showInformationMessage: async () => undefined,
    showWarningMessage: async () => undefined,
    withProgress: async (_options, task) =>
      task(
        { report: () => {} },
        {
          isCancellationRequested: false,
          onCancellationRequested: () => ({ dispose: () => {} }),
        }
      ),
  },
  workspace: {
    getConfiguration: () => ({
      get: (_key, fallback) => fallback,
    }),
    getWorkspaceFolder: () => undefined,
  },
  env: {
    openExternal: async () => true,
    clipboard: { writeText: async () => {} },
  },
  ProgressLocation: { Notification: 15 },
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "vscode") {
    return vscode;
  }
  return originalLoad.call(this, request, parent, isMain);
};

// ---------------------------------------------------------------------------
// Test 1: an issue becomes a diagnostic and a bottom-border decoration
// ---------------------------------------------------------------------------
async function testUnderlines() {
  const { DiagnosticsManager } = require(path.join(__dirname, "..", "out", "diagnostics.js"));
  const issue = {
    id: "issue-1",
    severity: "critical",
    title: "Hardcoded secret",
    message: "A password is written in the source.",
    line: 2,
    column: 11,
    end_column: 20,
    impact: "Anyone with the code can read the password.",
    explanation: "Secrets must come from the environment.",
    rule_id: "hardcoded-secret",
    fix_code: null,
  };
  const api = {
    analyze: async () => ({ issues: [issue], analyzed_at: new Date().toISOString() }),
  };

  const manager = new DiagnosticsManager(api);
  const count = await manager.analyzeDocument(document, []);
  assert.strictEqual(count, 1, "one issue should be stored");

  const published = diagnosticsSets.at(-1);
  assert.ok(published, "diagnostics must be published");
  assert.strictEqual(published.diagnostics.length, 1, "one Problems entry expected");
  assert.strictEqual(published.diagnostics[0].source, "codle");
  assert.strictEqual(published.diagnostics[0].severity, 0, "critical is an Error");
  assert.strictEqual(published.diagnostics[0].range.start.line, 1, "line 2 is index 1");

  assert.ok(decorationPaints.length > 0, "an underline decoration must be painted");
  const criticalPaint = decorationPaints.find(
    (paint) => paint.type.options.borderColor === "#FF4D4F"
  );
  assert.ok(criticalPaint, "critical color underline expected");
  assert.strictEqual(
    criticalPaint.type.options.borderWidth,
    "0 0 2px 0",
    "only the bottom border is drawn"
  );
  assert.strictEqual(criticalPaint.type.options.borderStyle, "solid");
  assert.strictEqual(criticalPaint.ranges.length, 1);
  assert.strictEqual(criticalPaint.ranges[0].start.line, 1);
  assert.ok(criticalPaint.ranges[0].end.character > criticalPaint.ranges[0].start.character);

  const hovered = manager.issueAt(document.uri, new Position(1, 12));
  assert.ok(hovered, "hover lookup must find the issue");
  assert.strictEqual(hovered.id, "issue-1");
  assert.strictEqual(manager.getRange("issue-1").start.line, 1);
  manager.dispose();
  console.log("PASS: an API issue becomes a Problems entry and a solid bottom underline");
}

// ---------------------------------------------------------------------------
// Test 2: GitHub device flow becomes a saved Codle session
// ---------------------------------------------------------------------------
async function testDeviceLogin() {
  const { CodleApi } = require(path.join(__dirname, "..", "out", "api.js"));
  const { AuthManager } = require(path.join(__dirname, "..", "out", "auth.js"));
  const secrets = new Map();
  const secretStorage = {
    get: async (key) => secrets.get(key),
    store: async (key, value) => {
      secrets.set(key, value);
    },
    delete: async (key) => {
      secrets.delete(key);
    },
  };

  const realFetch = global.fetch;
  const realSetTimeout = global.setTimeout;
  global.setTimeout = (fn, _ms, ...args) => realSetTimeout(fn, 0, ...args);
  global.fetch = async (url) => {
    if (String(url).includes("/github/device/start")) {
      return new Response(
        JSON.stringify({
          device_code: "device-123",
          user_code: "AB12-CD34",
          verification_uri: "https://github.com/login/device",
          expires_in: 900,
          interval: 5,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (String(url).includes("/github/device/poll")) {
      return new Response(
        JSON.stringify({
          status: "ok",
          access_token: "session-token",
          token_type: "bearer",
          user: { id: "github:42", email: "dev@example.com", name: "Dev", plan: "free" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    throw new Error(`unexpected URL ${url}`);
  };

  try {
    const api = new CodleApi(async () => secrets.get("codle.accessToken"));
    const auth = new AuthManager(secretStorage, api);
    const ok = await auth.login();
    assert.strictEqual(ok, true, "device approval must complete sign-in");
    assert.strictEqual(secrets.get("codle.accessToken"), "session-token");
    assert.deepStrictEqual(JSON.parse(secrets.get("codle.user")).name, "Dev");
    assert.strictEqual(await auth.isAuthenticated(), true);
    await auth.clearSession();
    assert.strictEqual(await auth.isAuthenticated(), false);
  } finally {
    global.fetch = realFetch;
    global.setTimeout = realSetTimeout;
  }
  console.log("PASS: GitHub device flow stores and clears a Codle session");
}

(async () => {
  await testUnderlines();
  await testDeviceLogin();
  console.log("ALL EXTENSION HARNESS TESTS PASSED");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
