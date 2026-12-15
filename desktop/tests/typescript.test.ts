import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { analyzeTypeScript, verifyTypeScriptSyntax } from "../electron/core/typescript";

test("finds an unclosed JSX tag and prepares a verified fix", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "codle-ts-"));
  try {
    fs.mkdirSync(path.join(root, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "tsconfig.json"),
      JSON.stringify({ compilerOptions: { jsx: "preserve", allowJs: true } }),
    );
    fs.writeFileSync(
      path.join(root, "src", "App.tsx"),
      `export default function App() {
  return (
    <div>
      <h1>Hello</h1>
    );
}
`,
    );
    const result = analyzeTypeScript("p1", root, ["src/App.tsx"]);
    const broken = result.diagnostics.find((item) => item.code === "TS17008");
    assert.ok(broken, JSON.stringify(result.diagnostics.map((item) => item.code)));
    assert.equal(broken.file, "src/App.tsx");
    assert.ok(broken.why.length > 20);
    assert.ok(broken.recommendation.length > 20);
    assert.equal(broken.fixAvailable, true);
    const fix = result.fixes.get(broken.id);
    assert.ok(fix && fix.length > 0);
    assert.match(fix[0].after, /<\/h1>\s*<\/div>/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("syntax verification catches broken JSX", () => {
  assert.ok(verifyTypeScriptSyntax("const x = <div>;", "x.tsx"));
  assert.equal(verifyTypeScriptSyntax("export const x = 1;", "x.ts"), null);
});
