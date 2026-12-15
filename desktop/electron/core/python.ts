import { execFile, spawn } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

import type { Diagnostic } from "../../shared/types";
import { explainPython } from "./explain";

const execFileAsync = promisify(execFile);

const CHECK_SCRIPT = String.raw`
import json, sys
try:
    files = json.load(sys.stdin)
except Exception:
    files = []
out = []
for path in files:
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as handle:
            source = handle.read()
        compile(source, path, "exec")
    except SyntaxError as exc:
        out.append({
            "file": path,
            "line": int(exc.lineno or 1),
            "column": int(exc.offset or 1),
            "message": str(exc.msg or "invalid syntax"),
        })
    except Exception as exc:
        out.append({"file": path, "line": 1, "column": 1, "message": str(exc)})
print(json.dumps(out))
`;

export interface PythonCheckResult {
  diagnostics: Diagnostic[];
  note: string | null;
}

async function findPython(): Promise<string | null> {
  const candidates = [
    process.env.CODLE_PYTHON,
    process.platform === "win32" ? "python" : "python3",
    "python",
  ].filter((value): value is string => Boolean(value));
  for (const candidate of candidates) {
    try {
      await execFileAsync(candidate, ["--version"], { timeout: 5000, windowsHide: true });
      return candidate;
    } catch {
      // Try the next interpreter.
    }
  }
  return null;
}

export async function checkPythonFiles(
  projectId: string,
  root: string,
  relativeFiles: string[],
): Promise<PythonCheckResult> {
  const files = relativeFiles.filter((file) => file.endsWith(".py")).slice(0, 80);
  if (files.length === 0) return { diagnostics: [], note: null };
  const python = await findPython();
  if (!python) {
    return {
      diagnostics: [],
      note: "Python was not found on PATH. Python syntax checks are off.",
    };
  }

  const absolute = files.map((file) => path.join(root, file));
  const result = await new Promise<{ stdout: string; stderr: string; code: number | null }>(
    (resolve) => {
      const child = spawn(python, ["-c", CHECK_SCRIPT], {
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      });
      let stdout = "";
      let stderr = "";
      let settled = false;
      const finish = (code: number | null) => {
        if (settled) return;
        settled = true;
        resolve({ stdout, stderr, code });
      };
      const timer = setTimeout(() => {
        child.kill();
        finish(null);
      }, 15000);
      child.stdout.on("data", (chunk) => {
        stdout += String(chunk);
      });
      child.stderr.on("data", (chunk) => {
        stderr += String(chunk);
      });
      child.on("error", () => {
        clearTimeout(timer);
        finish(null);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        finish(code);
      });
      child.stdin.on("error", () => {
        // The process can exit before the payload is written.
      });
      child.stdin.write(JSON.stringify(absolute));
      child.stdin.end();
    },
  );

  if (!result.stdout.trim()) {
    return {
      diagnostics: [],
      note: result.stderr.trim()
        ? `Python check could not run: ${result.stderr.trim().slice(0, 300)}`
        : "Python check did not return a result.",
    };
  }

  let rows: Array<{ file: string; line: number; column: number; message: string }> = [];
  try {
    const parsed = JSON.parse(result.stdout) as unknown;
    if (!Array.isArray(parsed)) {
      return { diagnostics: [], note: "Python check returned unreadable output." };
    }
    rows = parsed as typeof rows;
  } catch {
    return { diagnostics: [], note: "Python check returned unreadable output." };
  }

  const diagnostics: Diagnostic[] = [];
  for (const row of rows) {
    const absoluteFile = path.resolve(row.file);
    const relative = path.relative(root, absoluteFile);
    if (relative.startsWith("..") || path.isAbsolute(relative)) continue;
    let message = row.message || "Python syntax error";
    // Python includes the source line in the message; keep it to one line.
    message = message.split("\n")[0];
    const explanation = explainPython(message);
    const file = relative.split(path.sep).join("/");
    diagnostics.push({
      id: `py:${file}:${row.line}:${row.column}`,
      projectId,
      file,
      line: Math.max(1, row.line),
      column: Math.max(1, row.column),
      severity: "critical",
      title: explanation.title,
      message,
      why: explanation.why,
      recommendation: explanation.recommendation,
      confidence: "confirmed",
      source: "python",
      code: "Python",
      fixAvailable: false,
    });
  }
    return { diagnostics, note: null };
}
