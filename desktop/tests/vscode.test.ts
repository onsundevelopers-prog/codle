import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  buildGotoArgs,
  buildGotoTarget,
  detectVSCode,
  labelForPath,
  parseCodeStatus,
} from "../electron/core/vscode";

test("parses VS Code status windows and folders", () => {
  const output = `
Version:          Code 1.96.0
Window 1 (my-app) [1]
  Folder: file:///home/dev/projects/my-app
  File:   file:///home/dev/projects/my-app/src/App.tsx
Window 2 (api)
  Workspace: file:///home/dev/projects/api
`;
  const workspaces = parseCodeStatus(output);
  assert.equal(workspaces.length, 2);
  assert.equal(workspaces[0].folder, "/home/dev/projects/my-app");
  assert.equal(workspaces[0].title, "my-app");
  assert.equal(workspaces[1].folder, "/home/dev/projects/api");
});

test("deduplicates workspaces and falls back to file URIs", () => {
  const output = `
Window 1
  Folder: file:///home/dev/app
Window 2
  Folder: file:///home/dev/app
  file:///home/dev/second
`;
  const workspaces = parseCodeStatus(output);
  assert.deepEqual(
    workspaces.map((item) => item.folder),
    ["/home/dev/app", "/home/dev/second"],
  );
});

test("builds a safe goto argument list", () => {
  assert.equal(buildGotoTarget("/tmp/my file.tsx", 4, 2), "/tmp/my file.tsx:4:2");
  assert.deepEqual(buildGotoArgs("/tmp/a.tsx", 10, 3), [
    "--goto",
    "/tmp/a.tsx:10:3",
    "--reuse-window",
  ]);
});

test("labels editor builds", () => {
  assert.equal(labelForPath("C:\\Users\\a\\Cursor.exe"), "Cursor");
  assert.equal(labelForPath("/Applications/Visual Studio Code.app/bin/code"), "Visual Studio Code");
  assert.equal(labelForPath("/usr/bin/code-insiders"), "VS Code Insiders");
});

test("detects a real executable and reads its version", async () => {
  if (process.platform === "win32") return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "codle-code-"));
  const fake = path.join(dir, "code");
  fs.writeFileSync(fake, "#!/bin/sh\necho '1.96.0'\necho 'abcdef'\n", { mode: 0o755 });
  try {
    const info = await detectVSCode(fake);
    assert.equal(info.found, true);
    assert.equal(info.path, fake);
    assert.equal(info.version, "1.96.0");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
