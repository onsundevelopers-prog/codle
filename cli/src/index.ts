#!/usr/bin/env node
import path from "node:path";

import {
  applyRepair,
  backendHealth,
  configPath,
  discoverExtensions,
  editorRootPaths,
  languageForFile,
  loadScanCache,
  previewRepair,
  readConfig,
  saveScanCache,
  scanProject,
  writeConfig,
  xaiChat,
  DEFAULT_XAI_MODEL,
  type ScanFinding,
  type ScanResult,
  type Severity,
  type XaiMessage,
} from "@codle/core";

const VERSION = "0.1.0";

type FlagValue = string | boolean;
interface Args {
  command: string;
  positionals: string[];
  flags: Record<string, FlagValue>;
}

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 0,
  warning: 1,
  suggestion: 2,
  opportunity: 3,
  vibe: 4,
};

const tty = Boolean(process.stdout.isTTY);
const paint = {
  red: (s: string) => (tty ? `\x1b[31m${s}\x1b[0m` : s),
  yellow: (s: string) => (tty ? `\x1b[33m${s}\x1b[0m` : s),
  green: (s: string) => (tty ? `\x1b[32m${s}\x1b[0m` : s),
  cyan: (s: string) => (tty ? `\x1b[36m${s}\x1b[0m` : s),
  dim: (s: string) => (tty ? `\x1b[2m${s}\x1b[0m` : s),
  bold: (s: string) => (tty ? `\x1b[1m${s}\x1b[0m` : s),
};

function parseArgs(argv: string[]): Args {
  const positionals: string[] = [];
  const flags: Record<string, FlagValue> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      positionals.push(arg);
      continue;
    }
    const body = arg.slice(2);
    const eq = body.indexOf("=");
    if (eq >= 0) {
      flags[body.slice(0, eq)] = body.slice(eq + 1);
      continue;
    }
    const next = argv[i + 1];
    if (next && !next.startsWith("-")) {
      flags[body] = next;
      i += 1;
    } else {
      flags[body] = true;
    }
  }
  return {
    command: positionals.shift() || "help",
    positionals,
    flags,
  };
}

function flagString(args: Args, name: string): string | undefined {
  const value = args.flags[name];
  return typeof value === "string" ? value : undefined;
}

function hasFlag(args: Args, name: string): boolean {
  return Boolean(args.flags[name]);
}

function severityFilter(args: Args): Set<Severity> | null {
  const raw = flagString(args, "severity");
  if (!raw) {
    return null;
  }
  const allowed = new Set<Severity>();
  for (const part of raw.split(",")) {
    const value = part.trim() as Severity;
    if (value in SEVERITY_RANK) {
      allowed.add(value);
    }
  }
  return allowed.size ? allowed : null;
}

function filtered(findings: ScanFinding[], args: Args): ScanFinding[] {
  const allowed = severityFilter(args);
  const list = allowed ? findings.filter((item) => allowed.has(item.severity)) : findings;
  return [...list].sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      a.file.localeCompare(b.file) ||
      a.line - b.line
  );
}

function resolveFindingFile(root: string, relative: string): string {
  const base = path.resolve(root);
  const target = path.resolve(base, relative);
  const rel = path.relative(base, target);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Finding path is outside the scanned project.");
  }
  return target;
}

function severityLabel(value: Severity): string {
  const label = value.toUpperCase().padEnd(11);
  if (value === "critical") return paint.red(label);
  if (value === "warning") return paint.yellow(label);
  if (value === "suggestion") return paint.cyan(label);
  if (value === "opportunity") return paint.green(label);
  return paint.dim(label);
}

function printFinding(finding: ScanFinding): void {
  const location = `${finding.file}:${finding.line}${finding.column !== null && finding.column !== undefined ? `:${finding.column}` : ""}`;
  console.log(
    `${severityLabel(finding.severity)} ${paint.bold(finding.title)}  ${paint.dim(location)}  ${paint.dim(`[${finding.rule_id}]`)}`
  );
  console.log(`  ${paint.dim(finding.message)}`);
  console.log(`  id: ${finding.id}`);
}

function printSummary(result: ScanResult): void {
  console.log("");
  console.log(
    `${paint.bold("Scanned")} ${result.files} files, ${result.findings.length} findings, ${result.skipped} skipped, ${result.errors.length} errors`
  );
  if (result.errors.length) {
    for (const error of result.errors.slice(0, 10)) {
      console.log(paint.red(`  ${error.file}: ${error.error}`));
    }
    if (result.errors.length > 10) {
      console.log(paint.dim(`  ... ${result.errors.length - 10} more errors`));
    }
  }
}

function usage(): void {
  console.log(`Codle CLI ${VERSION}

Usage:
  codle scan [path] [--json] [--severity critical,warning] [--max-files 500] [--backend URL]
  codle findings [path] [--json] [--severity critical,warning]
  codle repair <finding-id> [path] [--apply]
  codle explain <finding-id> [path]
  codle extensions [--json]
  codle status
  codle config get
  codle config set backend <url>
  codle config set model <model>
  codle login | logout
  codle version

Notes:
  The backend must be running for scan, repair and explain.
  AI is optional. Set XAI_API_KEY in the current shell for Grok; the CLI does not store keys.
  The desktop app stores the Grok key in the OS secure store.
`);
}

async function commandScan(args: Args): Promise<number> {
  const root = path.resolve(args.positionals[0] || process.cwd());
  const maxFiles = Number(flagString(args, "max-files") || 500);
  const json = hasFlag(args, "json");
  const backend = flagString(args, "backend");
  const result = await scanProject(root, {
    maxFiles: Number.isFinite(maxFiles) ? maxFiles : 500,
    backend: backend ? { baseUrl: backend } : undefined,
    onProgress: (progress) => {
      if (!json && process.stderr.isTTY) {
        process.stderr.write(
          `\r${paint.dim(`scanning ${progress.scanned}/${progress.total}  ${progress.file}`)}`
        );
      }
    },
  });
  if (!json && process.stderr.isTTY) {
    process.stderr.write("\r\x1b[2K");
  }
  await saveScanCache(root, result);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
    return 0;
  }
  const list = filtered(result.findings, args);
  for (const finding of list) {
    printFinding(finding);
  }
  printSummary(result);
  if (list.length && result.findings.length !== list.length) {
    console.log(paint.dim(`Filtered to ${list.length} findings.`));
  }
  console.log(paint.dim(`Scan cache saved. Run "codle findings ${root}".`));
  return 0;
}

async function commandFindings(args: Args): Promise<number> {
  const root = path.resolve(args.positionals[0] || process.cwd());
  const result = await loadScanCache(root);
  if (!result) {
    console.error(paint.red("No scan found for this path. Run `codle scan` first."));
    return 1;
  }
  const list = filtered(result.findings, args);
  if (hasFlag(args, "json")) {
    console.log(JSON.stringify({ ...result, findings: list }, null, 2));
    return 0;
  }
  for (const finding of list) {
    printFinding(finding);
  }
  printSummary(result);
  return 0;
}

async function commandRepair(args: Args): Promise<number> {
  const id = args.positionals[0];
  if (!id) {
    console.error(paint.red("Usage: codle repair <finding-id> [path] [--apply]"));
    return 2;
  }
  const root = path.resolve(args.positionals[1] || process.cwd());
  const result = await loadScanCache(root);
  if (!result) {
    console.error(paint.red("No scan found. Run `codle scan` first."));
    return 1;
  }
  const finding = result.findings.find((item) => item.id === id);
  if (!finding) {
    console.error(paint.red(`Finding not found: ${id}`));
    return 1;
  }
  const file = resolveFindingFile(root, finding.file);
  const backend = flagString(args, "backend");
  const opts = backend ? { baseUrl: backend } : {};
  const preview = await previewRepair(file, finding, opts);
  console.log(paint.bold(`${finding.title}`));
  console.log(paint.dim(`${finding.file}:${finding.line}  strategy=${preview.strategy}`));
  console.log(preview.diff);
  console.log(
    preview.verified
      ? paint.green("Verification: patch passes the backend syntax check.")
      : paint.red(`Verification: ${preview.verifyError || "patch failed."}`)
  );
  if (!preview.verified) {
    console.log(paint.yellow("Not applied. The original file is untouched."));
    return 1;
  }
  if (!hasFlag(args, "apply")) {
    console.log(paint.dim("Preview only. Re-run with --apply to write the patch."));
    return 0;
  }
  const applied = await applyRepair(preview, opts);
  if (!applied.ok) {
    console.error(paint.red(`Repair failed: ${applied.error}`));
    if (applied.backup) {
      console.error(paint.dim(`Backup: ${applied.backup}`));
    }
    return 1;
  }
  console.log(paint.green(`Applied and verified. Backup: ${applied.backup}`));
  return 0;
}

async function commandExplain(args: Args): Promise<number> {
  const id = args.positionals[0];
  if (!id) {
    console.error(paint.red("Usage: codle explain <finding-id> [path]"));
    return 2;
  }
  const root = path.resolve(args.positionals[1] || process.cwd());
  const result = await loadScanCache(root);
  if (!result) {
    console.error(paint.red("No scan found. Run `codle scan` first."));
    return 1;
  }
  const finding = result.findings.find((item) => item.id === id);
  if (!finding) {
    console.error(paint.red(`Finding not found: ${id}`));
    return 1;
  }
  console.log(paint.bold(finding.title));
  console.log(`${finding.file}:${finding.line}:${finding.column ?? 0}  ${finding.severity}  ${finding.rule_id}`);
  console.log("");
  console.log(finding.message);
  if (finding.explanation) {
    console.log("");
    console.log(finding.explanation);
  }
  if (finding.layman) {
    console.log("");
    console.log(`In plain English: ${finding.layman}`);
  }
  if (finding.suggested_fix) {
    console.log("");
    console.log(`Suggested fix: ${finding.suggested_fix}`);
  }
  if (finding.fix_code) {
    console.log("");
    console.log("Fix preview:");
    console.log(finding.fix_code);
  }

  const key = process.env.XAI_API_KEY;
  if (!key) {
    console.log("");
    console.log(paint.yellow("No XAI_API_KEY is set. AI was not called. The deterministic explanation above is complete."));
    return 0;
  }
  const config = await readConfig();
  console.log("");
  console.log(paint.dim(`Asking Grok (${config.xaiModel})...`));
  const messages: XaiMessage[] = [
    {
      role: "system",
      content:
        "You are Codle, a code review assistant. Explain the finding in plain English. Do not claim the code was fixed. Do not invent vulnerabilities. Keep it under 220 words.",
    },
    {
      role: "user",
      content: `Title: ${finding.title}\nRule: ${finding.rule_id}\nSeverity: ${finding.severity}\nMessage: ${finding.message}\nExplanation: ${finding.explanation || ""}\nSuggested fix: ${finding.suggested_fix || ""}`,
    },
  ];
  const response = await xaiChat(key, config.xaiModel, messages);
  if (!response.ok) {
    console.log(paint.red(`Grok error: ${response.error}`));
    return 1;
  }
  console.log(response.text);
  return 0;
}

async function commandExtensions(args: Args): Promise<number> {
  const list = await discoverExtensions();
  if (hasFlag(args, "json")) {
    console.log(JSON.stringify(list, null, 2));
    return 0;
  }
  if (!list.length) {
    console.log("No installed VS Code-compatible extensions found.");
    console.log(paint.dim("Checked:"));
    for (const root of editorRootPaths()) {
      console.log(paint.dim(`  ${root}`));
    }
    return 0;
  }
  console.log(paint.bold(`${list.length} installed extensions`));
  for (const item of list) {
    console.log(
      `${item.editor.padEnd(18)} ${`${item.publisher}.${item.name}`.padEnd(46)} ${item.version.padEnd(14)} ${item.repository || paint.dim("no declared repository")}`
    );
  }
  console.log("");
  console.log(paint.dim("Repository links are read from each extension's own package.json. No repository is invented."));
  console.log(paint.dim("GitHub advisory checks are not connected in this build."));
  return 0;
}

async function commandStatus(): Promise<number> {
  const config = await readConfig();
  const healthy = await backendHealth({ baseUrl: config.backendUrl });
  const extensions = await discoverExtensions();
  const current = await loadScanCache(process.cwd());
  console.log(`Codle CLI        ${VERSION}`);
  console.log(`Config           ${configPath()}`);
  console.log(`Backend          ${config.backendUrl} ${healthy ? paint.green("online") : paint.red("offline")}`);
  console.log(`Grok key         ${process.env.XAI_API_KEY ? paint.green("set in this shell") : paint.dim("not set")}`);
  console.log(`Model            ${config.xaiModel}`);
  console.log(`Extensions       ${extensions.length} installed`);
  console.log(`Last scan        ${current ? `${current.findings.length} findings` : paint.dim("none for this directory")}`);
  return healthy ? 0 : 1;
}

async function commandConfig(args: Args): Promise<number> {
  const action = args.positionals[0] || "get";
  if (action === "get") {
    console.log(configPath());
    console.log(JSON.stringify(await readConfig(), null, 2));
    return 0;
  }
  if (action === "set") {
    const key = args.positionals[1];
    const value = args.positionals[2];
    if (!key || !value) {
      console.error(paint.red("Usage: codle config set backend <url> | model <name>"));
      return 2;
    }
    const config = await readConfig();
    if (key === "backend") {
      await writeConfig({ ...config, backendUrl: value });
    } else if (key === "model") {
      await writeConfig({ ...config, xaiModel: value || DEFAULT_XAI_MODEL });
    } else if (key === "xai-key") {
      console.error(paint.red("The CLI does not store AI keys in plaintext."));
      console.error("Set XAI_API_KEY in the current shell, or use the desktop app's OS secure storage.");
      return 2;
    } else {
      console.error(paint.red(`Unknown config key: ${key}`));
      return 2;
    }
    console.log(JSON.stringify(await readConfig(), null, 2));
    return 0;
  }
  console.error(paint.red("Usage: codle config get | codle config set backend <url> | codle config set model <name>"));
  return 2;
}

async function main(): Promise<number> {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.includes("--version") || rawArgs.includes("-v")) {
    console.log(VERSION);
    return 0;
  }
  if (rawArgs.includes("--help") || rawArgs.includes("-h")) {
    usage();
    return 0;
  }
  const args = parseArgs(rawArgs);
  switch (args.command) {
    case "scan":
      return commandScan(args);
    case "findings":
      return commandFindings(args);
    case "repair":
      return commandRepair(args);
    case "explain":
      return commandExplain(args);
    case "extensions":
      return commandExtensions(args);
    case "status":
      return commandStatus();
    case "config":
      return commandConfig(args);
    case "version":
    case "--version":
    case "-v":
      console.log(VERSION);
      return 0;
    case "help":
    case "--help":
    case "-h":
      usage();
      return 0;
    case "login":
    case "logout":
      console.error(paint.yellow("Authentication is not configured in this build."));
      console.error("Supabase and GitHub OAuth credentials are not available to this process.");
      return 2;
    default:
      console.error(paint.red(`Unknown command: ${args.command}`));
      usage();
      return 2;
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(paint.red(error instanceof Error ? error.message : String(error)));
    process.exitCode = 1;
  });

export { languageForFile };
