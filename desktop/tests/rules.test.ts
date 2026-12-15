import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { RulesClient } from "../electron/core/rules";

function issue(overrides: Record<string, unknown>) {
  return {
    id: "rule-1",
    severity: "warning",
    title: "Rule finding",
    message: "A rule matched.",
    line: 1,
    column: 0,
    end_line: 1,
    end_column: 1,
    impact: "Impact",
    explanation: "Explanation",
    suggested_fix: "Apply the fix",
    fix_code: null,
    fix_scope: null,
    fix_start: null,
    fix_end: null,
    best_action: null,
    rule_id: "test-rule",
    ...overrides,
  };
}

test("applies a fragment fix to its exact range, not the whole line", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "codle-rules-"));
  fs.mkdirSync(path.join(root, "src"), { recursive: true });
  const css = "color: red;\n";
  const ts = "const x = 1;\n";
  fs.writeFileSync(path.join(root, "src", "App.css"), css);
  fs.writeFileSync(path.join(root, "src", "Other.ts"), ts);

  const server = http.createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => {
      body += String(chunk);
    });
    request.on("end", () => {
      const parsed = JSON.parse(body) as { file_path: string };
      const issues =
        parsed.file_path.endsWith(".css")
          ? [
              issue({
                line: 1,
                column: 7,
                end_column: 10,
                fix_code: "#166534",
                fix_scope: "fragment",
                fix_start: 7,
                fix_end: 10,
              }),
            ]
          : [
              issue({
                line: 1,
                column: 0,
                end_column: ts.length - 1,
                fix_code: "const x = 1; /* FIXME(codle): review this line */",
                fix_scope: "line",
              }),
            ];
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ issues, analyzed_at: new Date().toISOString() }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const client = new RulesClient(() => ({
    baseUrl: `http://127.0.0.1:${address.port}`,
    token: "test-token",
  }));

  try {
    const result = await client.analyze("p1", root, [
      { path: "src/App.css", language: "css", content: css },
      { path: "src/Other.ts", language: "typescript", content: ts },
    ]);
    assert.equal(result.diagnostics.length, 2);
    assert.equal(result.fixes.size, 1);
    const fix = [...result.fixes.values()][0][0];
    assert.equal(fix.after, "color: #166534;\n");
    assert.equal(fix.before, css);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(root, { recursive: true, force: true });
  }
});
