import { spawn } from "node:child_process";

import type { ProjectCheckResult } from "../../shared/types";

/**
 * Run one script declared in package.json. The script name is checked by the
 * caller; this function never runs a shell command line and never runs an
 * arbitrary string from the renderer.
 */
export function runPackageScript(
  root: string,
  packageManager: string,
  script: string,
  timeoutMs = 180_000,
): Promise<ProjectCheckResult> {
  if (!/^[A-Za-z0-9:_-]+$/.test(script)) {
    return Promise.resolve({
      script,
      ok: false,
      output: "The script name contains characters Codle will not run.",
      durationMs: 0,
    });
  }
  const commands: Record<string, { command: string; args: string[] }> = {
    npm: { command: "npm", args: ["run", script] },
    pnpm: { command: "pnpm", args: ["run", script] },
    yarn: { command: "yarn", args: ["run", script] },
    bun: { command: "bun", args: ["run", script] },
  };
  const selected = commands[packageManager] ?? commands.npm;
  const start = Date.now();

  return new Promise((resolve) => {
    const child = spawn(selected.command, selected.args, {
      cwd: root,
      windowsHide: true,
      // Windows resolves npm/pnpm/yarn/bun through cmd.exe. The script name is
      // checked above, so no renderer or package text reaches the shell.
      shell: process.platform === "win32",
      env: { ...process.env, CI: "1", FORCE_COLOR: "0" },
    });
    let output = "";
    let settled = false;
    const append = (chunk: Buffer) => {
      output += String(chunk);
      if (output.length > 60_000) output = output.slice(-40_000);
    };
    child.stdout.on("data", append);
    child.stderr.on("data", append);
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      resolve({
        script,
        ok: false,
        output: `${output}\nThe check did not finish within ${Math.round(timeoutMs / 1000)} seconds.`,
        durationMs: Date.now() - start,
      });
    }, timeoutMs);
    child.on("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        script,
        ok: false,
        output: error.message,
        durationMs: Date.now() - start,
      });
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        script,
        ok: code === 0,
        output: output.trim().slice(-12_000) || `Exited with code ${code}.`,
        durationMs: Date.now() - start,
      });
    });
  });
}
