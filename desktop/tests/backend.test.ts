import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { BackendSupervisor } from "../electron/core/backend";

test("starts the real Python core with a local token and answers analyze", async () => {
  const backendDir = path.resolve(process.cwd(), "../backend");
  const venv =
    process.platform === "win32"
      ? path.join(backendDir, ".venv", "Scripts", "python.exe")
      : path.join(backendDir, ".venv", "bin", "python");
  // An explicit CODLE_PYTHON wins (CI sets it); otherwise use the local
  // virtualenv when present, then the platform default interpreter.
  const configured = process.env.CODLE_PYTHON?.trim();
  const python =
    configured ||
    (fs.existsSync(venv)
      ? venv
      : process.platform === "win32"
        ? "python"
        : "python3");
  if (!fs.existsSync(path.join(backendDir, "app", "main.py"))) {
    console.log("SKIP backend integration: backend folder is missing");
    return;
  }
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "codle-core-"));
  const previous = process.env.CODLE_PYTHON;
  process.env.CODLE_PYTHON = python;
  const core = new BackendSupervisor({
    userDataDir: data,
    backendDir,
    resourcesPath: data,
    isPackaged: false,
    ai: {
      provider: "local",
      model: "",
      baseUrl: "http://127.0.0.1:9/v1",
      apiKey: "",
    },
  });
  try {
    await core.start();
    const status = core.getStatus();
    assert.equal(status.state, "ready", status.error ?? "");
    const health = await core.request<{ status: string }>("/health/live");
    assert.equal(health.status, "ok");

    const analysis = await core.request<{ issues: unknown[]; analyzed_at: string }>(
      "/api/v1/analyze",
      {
        method: "POST",
        body: JSON.stringify({
          file_path: "sample.py",
          language: "python",
          content: "print('hello')\n",
          project_root: data,
        }),
      },
    );
    assert.ok(Array.isArray(analysis.issues));
    assert.ok(analysis.analyzed_at);

    const endpoint = core.endpoint();
    assert.ok(endpoint);
    const noAuth = await fetch(`${endpoint.baseUrl}/api/v1/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        file_path: "sample.py",
        language: "python",
        content: "print('hello')\n",
        project_root: data,
      }),
    });
    assert.equal(noAuth.status, 401);
  } finally {
    await core.stop();
    if (previous === undefined) delete process.env.CODLE_PYTHON;
    else process.env.CODLE_PYTHON = previous;
    fs.rmSync(data, { recursive: true, force: true });
  }
});
