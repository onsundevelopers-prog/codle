import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  applyChange,
  ChangeStore,
  createChange,
  rejectChange,
  rollbackChange,
  type VerifyChange,
} from "../electron/core/changes";

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "codle-change-"));
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "codle-data-"));
  fs.mkdirSync(path.join(root, "src"), { recursive: true });
  fs.writeFileSync(path.join(root, "src", "a.ts"), "export const a = 1;\n");
  return { root, data, store: new ChangeStore(data) };
}

test("previews, applies, and rolls back a change", async () => {
  const { root, data, store } = fixture();
  try {
    const record = createChange(store, root, {
      projectId: "p1",
      title: "Change one",
      summary: "Update the value",
      source: "assistant",
      confidence: "suggested",
      files: [
        {
          path: "src/a.ts",
          before: "export const a = 1;\n",
          after: "export const a = 2;\n",
        },
      ],
    });
    assert.equal(record.status, "pending");
    assert.match(record.diff, /\+export const a = 2/);

    const verify: VerifyChange = async () => ({ ok: true, message: "syntax ok" });
    const applied = await applyChange(store, record, root, [
      {
        path: "src/a.ts",
        before: "export const a = 1;\n",
        after: "export const a = 2;\n",
      },
    ], verify);
    assert.equal(applied.status, "applied");
    assert.equal(fs.readFileSync(path.join(root, "src", "a.ts"), "utf8"), "export const a = 2;\n");

    const rolledBack = rollbackChange(store, applied, root);
    assert.equal(rolledBack.status, "rolled-back");
    assert.equal(fs.readFileSync(path.join(root, "src", "a.ts"), "utf8"), "export const a = 1;\n");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(data, { recursive: true, force: true });
  }
});

test("refuses a stale file", async () => {
  const { root, data, store } = fixture();
  try {
    const record = createChange(store, root, {
      projectId: "p1",
      title: "Stale",
      summary: "",
      source: "assistant",
      confidence: "suggested",
      files: [
        {
          path: "src/a.ts",
          before: "export const a = 1;\n",
          after: "export const a = 3;\n",
        },
      ],
    });
    fs.writeFileSync(path.join(root, "src", "a.ts"), "export const a = 9;\n");
    await assert.rejects(
      applyChange(store, record, root, [
        {
          path: "src/a.ts",
          before: "export const a = 1;\n",
          after: "export const a = 3;\n",
        },
      ], async () => ({ ok: true, message: "ok" })),
      /changed after the preview/,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(data, { recursive: true, force: true });
  }
});

test("rejects paths outside the project", () => {
  const { root, data, store } = fixture();
  try {
    assert.throws(
      () =>
        createChange(store, root, {
          projectId: "p1",
          title: "Escape",
          summary: "",
          source: "assistant",
          confidence: "suggested",
          files: [{ path: "../escape.ts", before: "", after: "x" }],
        }),
      /outside the authorized project/,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(data, { recursive: true, force: true });
  }
});

test("restores the backup when verification fails", async () => {
  const { root, data, store } = fixture();
  try {
    const record = createChange(store, root, {
      projectId: "p1",
      title: "Broken",
      summary: "",
      source: "assistant",
      confidence: "suggested",
      files: [
        {
          path: "src/a.ts",
          before: "export const a = 1;\n",
          after: "export const a = ;\n",
        },
      ],
    });
    const failed = await applyChange(
      store,
      record,
      root,
      [{ path: "src/a.ts", before: "export const a = 1;\n", after: "export const a = ;\n" }],
      async () => ({ ok: false, message: "syntax error" }),
    );
    assert.equal(failed.status, "failed");
    assert.equal(fs.readFileSync(path.join(root, "src", "a.ts"), "utf8"), "export const a = 1;\n");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(data, { recursive: true, force: true });
  }
});

test("keeps change history after a reload", () => {
  const { root, data, store } = fixture();
  try {
    createChange(store, root, {
      projectId: "p1",
      title: "Persist me",
      summary: "",
      source: "assistant",
      confidence: "suggested",
      files: [{ path: "src/a.ts", before: "export const a = 1;\n", after: "export const a = 2;\n" }],
    });
    const reloaded = new ChangeStore(data);
    assert.equal(reloaded.list().length, 1);
    assert.equal(reloaded.list()[0].title, "Persist me");
    assert.equal(reloaded.list()[0].status, "failed");
    assert.match(reloaded.list()[0].error ?? "", /expired/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(data, { recursive: true, force: true });
  }
});

test("does not delete a file when its rollback backup is missing", async () => {
  const { root, data, store } = fixture();
  try {
    const record = createChange(store, root, {
      projectId: "p1",
      title: "No backup",
      summary: "",
      source: "assistant",
      confidence: "suggested",
      files: [{ path: "src/a.ts", before: "export const a = 1;\n", after: "export const a = 2;\n" }],
    });
    const applied = await applyChange(
      store,
      record,
      root,
      [{ path: "src/a.ts", before: "export const a = 1;\n", after: "export const a = 2;\n" }],
      async () => ({ ok: true, message: "ok" }),
    );
    fs.rmSync(path.join(data, "backups", record.id), { recursive: true, force: true });
    assert.throws(() => rollbackChange(store, applied, root), /backup for .* is missing/i);
    assert.equal(
      fs.readFileSync(path.join(root, "src", "a.ts"), "utf8"),
      "export const a = 2;\n",
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(data, { recursive: true, force: true });
  }
});

test("rejects the same file twice in one change", () => {
  const { root, data, store } = fixture();
  try {
    assert.throws(
      () =>
        createChange(store, root, {
          projectId: "p1",
          title: "Duplicate",
          summary: "",
          source: "assistant",
          confidence: "suggested",
          files: [
            { path: "src/a.ts", before: "export const a = 1;\n", after: "export const a = 2;\n" },
            { path: "src/a.ts", before: "export const a = 1;\n", after: "export const a = 3;\n" },
          ],
        }),
      /appears twice/,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(data, { recursive: true, force: true });
  }
});

test("removes a project's changes and backups", async () => {
  const { root, data, store } = fixture();
  try {
    const record = createChange(store, root, {
      projectId: "p1",
      title: "Remove me",
      summary: "",
      source: "assistant",
      confidence: "suggested",
      files: [{ path: "src/a.ts", before: "export const a = 1;\n", after: "export const a = 2;\n" }],
    });
    await applyChange(
      store,
      record,
      root,
      [{ path: "src/a.ts", before: "export const a = 1;\n", after: "export const a = 2;\n" }],
      async () => ({ ok: true, message: "ok" }),
    );
    assert.ok(fs.existsSync(store.backupDir(record.id)));
    store.removeProject("p1");
    assert.equal(store.list().length, 0);
    assert.equal(fs.existsSync(store.backupDir(record.id)), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(data, { recursive: true, force: true });
  }
});

test("rejects a pending change", () => {
  const { root, data, store } = fixture();
  try {
    const record = createChange(store, root, {
      projectId: "p1",
      title: "Reject me",
      summary: "",
      source: "assistant",
      confidence: "suggested",
      files: [{ path: "src/a.ts", before: "export const a = 1;\n", after: "export const a = 2;\n" }],
    });
    assert.equal(rejectChange(store, record).status, "rejected");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(data, { recursive: true, force: true });
  }
});
