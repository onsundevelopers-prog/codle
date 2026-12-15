import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import type { ProjectIntelligence, ProjectRecord } from "../shared/types";
import { AssistantService } from "../electron/core/assistant";
import { applyChange, ChangeStore } from "../electron/core/changes";
import type { BackendSupervisor } from "../electron/core/backend";

function tempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("assistant proposals keep their drafts and apply only after approval", async () => {
  const root = tempDir("codle-assistant-project-");
  const dataDir = tempDir("codle-assistant-data-");
  const before = "def load(name):\n    return eval(name)\n";
  const after = "def load(name):\n    return name\n";
  fs.writeFileSync(path.join(root, "app.py"), before, "utf8");

  const project: ProjectRecord = {
    id: "project-1",
    name: "demo",
    root,
    addedAt: new Date(0).toISOString(),
    lastScanAt: null,
    monitor: false,
  };
  const intelligence: ProjectIntelligence = {
    projectId: project.id,
    root,
    name: project.name,
    scannedAt: new Date(0).toISOString(),
    fileCount: 1,
    sourceFileCount: 1,
    languages: [{ name: "Python", files: 1, percent: 100 }],
    frameworks: [],
    packageManager: "none",
    scripts: {},
    dependencies: [],
    devDependencies: [],
    entryPoints: [],
    readmeExcerpt: "",
    imports: [],
    unusedDependencies: [],
    sourceFiles: [{ path: "app.py", language: "python" }],
    hasGit: false,
    gitBranch: null,
    truncated: false,
  };

  const requests: string[] = [];
  const core = {
    request: async <T>(endpoint: string): Promise<T> => {
      requests.push(endpoint);
      return {
        answer: "Removed eval because it runs arbitrary input.",
        changes: [{ path: "app.py", content: after, summary: "Return the name instead of evaluating it" }],
        provider: "local",
        model: "test-model",
      } as T;
    },
  } as unknown as BackendSupervisor;

  const store = new ChangeStore(dataDir);
  const service = new AssistantService(() => core, store, () => []);
  try {
    const result = await service.ask(project, intelligence, {
      projectId: project.id,
      task: "fix",
      filePath: "app.py",
      instruction: "Remove eval.",
      includeDiagnostics: false,
    });

    assert.deepEqual(requests, ["/api/v1/assistant"]);
    assert.equal(result.answer.answer, "Removed eval because it runs arbitrary input.");
    assert.ok(result.answer.change, "a change record is proposed");
    assert.ok(result.drafts, "the in-memory drafts are returned to the controller");
    assert.equal(result.drafts?.length, 1);
    assert.equal(result.answer.change?.source, "assistant");
    assert.equal(result.answer.change?.status, "pending");

    // The proposal is a preview only: the project file is untouched.
    assert.equal(fs.readFileSync(path.join(root, "app.py"), "utf8"), before);
    assert.equal(store.list().length, 1);

    // Apply uses the drafts that the controller stored after the answer.
    const applied = await applyChange(
      store,
      result.answer.change!,
      root,
      result.drafts!,
      async () => ({ ok: true, message: "Verified" }),
    );
    assert.equal(applied.status, "applied");
    assert.equal(fs.readFileSync(path.join(root, "app.py"), "utf8"), after);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("assistant answers without file changes carry no drafts", async () => {
  const root = tempDir("codle-assistant-project-");
  const dataDir = tempDir("codle-assistant-data-");
  fs.writeFileSync(path.join(root, "app.py"), "print('ok')\n", "utf8");
  const project: ProjectRecord = {
    id: "project-2",
    name: "demo",
    root,
    addedAt: new Date(0).toISOString(),
    lastScanAt: null,
    monitor: false,
  };
  const intelligence = {
    projectId: project.id,
    root,
    name: project.name,
    scannedAt: new Date(0).toISOString(),
    fileCount: 1,
    sourceFileCount: 1,
    languages: [],
    frameworks: [],
    packageManager: "none",
    scripts: {},
    dependencies: [],
    devDependencies: [],
    entryPoints: [],
    readmeExcerpt: "",
    imports: [],
    unusedDependencies: [],
    sourceFiles: [{ path: "app.py", language: "python" }],
    hasGit: false,
    gitBranch: null,
    truncated: false,
  } as ProjectIntelligence;
  const core = {
    request: async <T>(): Promise<T> =>
      ({ answer: "It prints ok.", changes: [], provider: "local", model: "test-model" }) as T,
  } as unknown as BackendSupervisor;
  const store = new ChangeStore(dataDir);
  const service = new AssistantService(() => core, store, () => []);
  try {
    const result = await service.ask(project, intelligence, {
      projectId: project.id,
      task: "explain",
      filePath: "app.py",
      instruction: "What does this do?",
      includeDiagnostics: true,
    });
    assert.equal(result.answer.change, null);
    assert.equal(result.drafts, null);
    assert.equal(store.list().length, 0);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
