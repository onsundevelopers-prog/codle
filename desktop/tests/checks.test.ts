import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { runPackageScript } from "../electron/core/checks";

function project(scripts: Record<string, string>) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "codle-check-"));
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "check-fixture", scripts }));
  return root;
}

test("runs a declared package script and captures its output", async () => {
  const root = project({
    check: "node -e \"console.log('project check passed')\"",
  });
  try {
    const result = await runPackageScript(root, "npm", "check");
    assert.equal(result.ok, true, result.output);
    assert.match(result.output, /project check passed/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("refuses a script name with shell characters", async () => {
  const root = project({ check: "node -e \"console.log('ok')\"" });
  try {
    const result = await runPackageScript(root, "npm", "check; echo unsafe");
    assert.equal(result.ok, false);
    assert.match(result.output, /characters/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("reports a failing package script", async () => {
  const root = project({
    check: "node -e \"console.error('broken'); process.exit(2)\"",
  });
  try {
    const result = await runPackageScript(root, "npm", "check");
    assert.equal(result.ok, false);
    assert.match(result.output, /broken/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
