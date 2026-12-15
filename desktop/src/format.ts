import type {
  ChangeRecord,
  Confidence,
  Diagnostic,
  DiagnosticSource,
  ProjectRecord,
  Severity,
  WorkspaceInfo,
} from "../shared/types";

export function relativeTime(value: string | null | undefined): string {
  if (!value) return "Not yet";
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return "Unknown";
  const seconds = Math.max(0, Math.round((Date.now() - time) / 1000));
  if (seconds < 45) return "Just now";
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.round(seconds / 86400)}d ago`;
  return new Date(value).toLocaleDateString();
}

export function severityLabel(severity: Severity): string {
  if (severity === "critical") return "Error";
  if (severity === "warning") return "Warning";
  if (severity === "suggestion") return "Suggestion";
  return "Info";
}

export function confidenceLabel(confidence: Confidence): string {
  if (confidence === "confirmed") return "Compiler-confirmed";
  if (confidence === "high") return "Rule match";
  return "AI suggestion";
}

export function sourceLabel(source: DiagnosticSource): string {
  if (source === "typescript") return "TypeScript";
  if (source === "python") return "Python";
  if (source === "codle-rule") return "Codle rule";
  if (source === "markup") return "Markup";
  if (source === "json") return "JSON";
  return "AI";
}

export function providerLabel(provider: string): string {
  if (provider === "gemini") return "Google Gemini";
  if (provider === "openai") return "OpenAI";
  if (provider === "local") return "Local model";
  return "Not configured";
}

export function changeStatusLabel(status: ChangeRecord["status"]): string {
  if (status === "rolled-back") return "Rolled back";
  if (status === "failed") return "Failed";
  if (status === "applied") return "Applied";
  if (status === "rejected") return "Rejected";
  return "Pending";
}

export function diffStats(diff: string): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+") && !line.startsWith("+++")) added += 1;
    if (line.startsWith("-") && !line.startsWith("---")) removed += 1;
  }
  return { added, removed };
}

export function healthScore(diagnostics: Diagnostic[]): number {
  const critical = diagnostics.filter((item) => item.severity === "critical").length;
  const warning = diagnostics.filter((item) => item.severity === "warning").length;
  const suggestion = diagnostics.filter((item) => item.severity === "suggestion").length;
  return Math.max(
    0,
    Math.min(100, Math.round(100 - critical * 15 - warning * 5 - suggestion * 0.5)),
  );
}

export function healthLabel(score: number): string {
  if (score >= 90) return "Healthy";
  if (score >= 70) return "Needs attention";
  if (score >= 40) return "At risk";
  return "Critical";
}

export function fileName(file: string): string {
  return file.split("/").pop() || file;
}

export function shorten(value: string, max = 72): string {
  if (value.length <= max) return value;
  return `${value.slice(0, Math.floor(max / 2) - 2)}…${value.slice(-Math.floor(max / 2) + 1)}`;
}

export function severityCounts(diagnostics: Diagnostic[]) {
  return {
    critical: diagnostics.filter((item) => item.severity === "critical").length,
    warning: diagnostics.filter((item) => item.severity === "warning").length,
    suggestion: diagnostics.filter((item) => item.severity === "suggestion").length,
    info: diagnostics.filter((item) => item.severity === "info").length,
  };
}

export function unconnectedWorkspaces(
  projects: ProjectRecord[],
  workspaces: WorkspaceInfo[],
): WorkspaceInfo[] {
  const known = new Set(
    projects.map((project) => project.root.replace(/\\/g, "/").toLowerCase()),
  );
  return workspaces.filter(
    (workspace) =>
      !known.has(workspace.folder.replace(/\\/g, "/").toLowerCase()),
  );
}
