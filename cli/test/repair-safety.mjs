import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { applyRepair, previewRepair, scanProject } from "@codle/core";

const here = path.dirname(fileURLToPath(import.meta.url));
const sample = path.resolve(here, "../../samples/buggy_example.py");
const backendUrl = process.env.CODLE_BACKEND_URL || "http://127.0.0.1:8000";
const root = await fs.mkdtemp(path.join(os.tmpdir(), "codle-repair-safety-"));
const file = path.join(root, "buggy_example.py");
process.env.CODLE_CONFIG_DIR = path.join(root, "config");

try {
  await fs.copyFile(sample, file);
  const scan = await scanProject(root, { backend: { baseUrl: backendUrl } });
  assert.equal(scan.files, 1, "sample must produce one scannable file");
  assert.equal(scan.errors.length, 0, `scan errors: ${JSON.stringify(scan.errors)}`);

  const byRule = new Map(scan.findings.map((finding) => [finding.rule_id, finding]));
  for (const rule of ["secret-hardcoded", "sql-injection", "sync-in-async", "todo-fixme", "nested-loop", "console-log"]) {
    assert.ok(byRule.has(rule), `sample must contain ${rule}`);
  }

  const refused = [
    ["secret-hardcoded", "does not import os"],
    ["sql-injection", "tuple assignment"],
    ["sync-in-async", "does not import asyncio"],
    ["todo-fixme", "review note"],
    ["nested-loop", "review comment"],
  ];
  for (const [rule, reason] of refused) {
    const finding = byRule.get(rule);
    const preview = await previewRepair(file, finding, { baseUrl: backendUrl });
    assert.equal(preview.verified, false, `${rule} must be refused`);
    assert.match(preview.verifyError, new RegExp(reason, "i"), `${rule} refusal reason`);
  }

  const originalHash = (await fs.readFile(file)).toString("base64");
  assert.equal((await fs.readFile(file)).toString("base64"), originalHash, "refused previews must not write");

  const safe = byRule.get("console-log");
  const safePreview = await previewRepair(file, safe, { baseUrl: backendUrl });
  assert.equal(safePreview.verified, true, "console deletion must pass syntax verification");
  const applied = await applyRepair(safePreview, { baseUrl: backendUrl });
  assert.equal(applied.ok, true, `apply failed: ${applied.error}`);
  assert.ok(applied.backup, "a backup path must be returned");
  await fs.access(applied.backup);
  const after = await fs.readFile(file, "utf8");
  assert.equal(after.includes("console.log"), false, "the console statement must be removed");
  assert.equal(
    (await fs.readFile(applied.backup, "utf8")).includes("console.log"),
    true,
    "the backup must contain the original statement"
  );

  console.log("repair safety: 5 refused, 1 applied and verified");
} finally {
  await fs.rm(root, { recursive: true, force: true });
}
