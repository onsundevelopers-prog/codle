/*
 * Runs the extension's real local-engine client and underline logic with a
 * small VS Code stub and a loopback HTTP stand-in for the desktop engine. It
 * proves four things without an editor:
 *   1. an API issue becomes a Problems entry;
 *   2. the underline decoration draws a real bottom border;
 *   3. the API reads desktop-engine.json and sends its token;
 *   4. a restarted engine (new token) is picked up after one 401.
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
// Test 2: the API finds the desktop engine file and sends its token
// ---------------------------------------------------------------------------
async function testLocalEngine() {
  const fs = require("node:fs");
  const os = require("node:os");
  const http = require("node:http");
  const { CodleApi, CodleApiError } = require(path.join(__dirname, "..", "out", "api.js"));

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "codle-engine-test-"));
  const previousConfigDir = process.env.CODLE_CONFIG_DIR;
  process.env.CODLE_CONFIG_DIR = tempDir;

  let expectedToken = "a".repeat(64);
  const seen = [];
  const server = http.createServer((req, res) => {
    seen.push({ url: req.url, method: req.method, auth: req.headers.authorization });
    if (req.url === "/health/live") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok" }));
      return;
    }
    if (req.headers.authorization !== `Bearer ${expectedToken}`) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ detail: "Invalid token" }));
      return;
    }
    if (req.method === "POST" && req.url === "/api/v1/analyze") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          issues: [{ id: "local-1", line: 2, rule_id: "hardcoded-secret" }],
          analyzed_at: new Date().toISOString(),
        })
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const engineFile = path.join(tempDir, "desktop-engine.json");
  const writeEngine = (token) =>
    fs.writeFileSync(
      engineFile,
      JSON.stringify({ url: `http://127.0.0.1:${port}`, token, pid: 4242 })
    );

  try {
    const api = new CodleApi();

    // No engine file yet: say to start the desktop app. Do not call a hosted API.
    await assert.rejects(
      () => api.analyze("/tmp/demo.py", "python", "x"),
      (error) => {
        assert.ok(error instanceof CodleApiError, "expected CodleApiError");
        assert.strictEqual(error.status, 0);
        assert.match(error.message, /Start the Codle desktop app/);
        return true;
      }
    );
    assert.strictEqual(await api.isAvailable(), false, "no engine file means unavailable");

    writeEngine(expectedToken);
    assert.strictEqual(await api.isAvailable(), true, "engine health must answer");
    const response = await api.analyze("/tmp/demo.py", "python", "x");
    assert.strictEqual(response.issues.length, 1);
    assert.strictEqual(seen.at(-1).auth, `Bearer ${expectedToken}`, "bearer token sent");
    assert.ok(
      seen.every((item) => item.url.startsWith("/api/") || item.url === "/health/live"),
      "requests go to the loopback engine only"
    );

    // Engine restarted with a new token: one 401, then re-read and retry.
    expectedToken = "b".repeat(64);
    writeEngine(expectedToken);
    const retried = await api.analyze("/tmp/demo.py", "python", "x");
    assert.strictEqual(retried.issues.length, 1, "retry after token rotation succeeds");
    assert.strictEqual(seen.at(-1).auth, `Bearer ${expectedToken}`);
  } finally {
    server.close();
    if (previousConfigDir === undefined) {
      delete process.env.CODLE_CONFIG_DIR;
    } else {
      process.env.CODLE_CONFIG_DIR = previousConfigDir;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
  console.log("PASS: local engine discovery, bearer token and token-rotation retry work");
}

(async () => {
  await testUnderlines();
  await testLocalEngine();
  console.log("ALL EXTENSION HARNESS TESTS PASSED");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
