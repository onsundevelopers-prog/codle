import type { Diagnostic, DiagnosticFix, Severity } from "../../shared/types";

interface RuleIssue {
  id: string;
  severity: string;
  title: string;
  message: string;
  line: number;
  column?: number;
  end_line?: number | null;
  end_column?: number | null;
  impact: string;
  explanation: string;
  suggested_fix?: string | null;
  fix_code?: string | null;
  fix_scope?: "line" | "fragment" | null;
  fix_start?: number | null;
  fix_end?: number | null;
  best_action?: string | null;
  rule_id: string;
}

interface RuleFile {
  path: string;
  language: string;
  content: string;
}

export interface RulesResult {
  diagnostics: Diagnostic[];
  fixes: Map<string, DiagnosticFix[]>;
  note: string | null;
}

function severity(value: string): Severity {
  if (value === "critical") return "critical";
  if (value === "warning") return "warning";
  if (value === "opportunity" || value === "suggestion") return "suggestion";
  return "info";
}

function replaceLines(content: string, start: number, end: number, replacement: string): string {
  const lines = content.split("\n");
  if (start < 1 || start > lines.length) return content;
  const last = Math.min(Math.max(start, end), lines.length);
  return [
    ...lines.slice(0, start - 1),
    ...replacement.split("\n"),
    ...lines.slice(last),
  ].join("\n");
}

function replaceRange(
  content: string,
  line: number,
  start: number,
  end: number,
  replacement: string,
): string {
  const lines = content.split("\n");
  const index = line - 1;
  if (index < 0 || index >= lines.length) return content;
  const text = lines[index];
  if (start < 0 || end < start || end > text.length) return content;
  lines[index] = text.slice(0, start) + replacement + text.slice(end);
  return lines.join("\n");
}

export class RulesClient {
  constructor(
    private readonly endpoint: () => { baseUrl: string; token: string } | null,
  ) {}

  async analyze(
    projectId: string,
    projectRoot: string,
    files: RuleFile[],
  ): Promise<RulesResult> {
    const endpoint = this.endpoint();
    if (!endpoint) {
      return {
        diagnostics: [],
        fixes: new Map(),
        note: "The local core is not ready; rule checks are unavailable.",
      };
    }
    const diagnostics: Diagnostic[] = [];
    const fixes = new Map<string, DiagnosticFix[]>();
    let note: string | null = null;

    for (const file of files) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const response = await fetch(`${endpoint.baseUrl}/api/v1/analyze`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${endpoint.token}`,
          },
          body: JSON.stringify({
            file_path: file.path,
            language: file.language,
            content: file.content,
            project_root: projectRoot,
            focus_lines: [],
          }),
          signal: controller.signal,
        });
        if (!response.ok) {
          if (response.status === 401) note = "The local core rejected its own token.";
          continue;
        }
        const payload = (await response.json()) as { issues?: RuleIssue[] };
        (payload.issues ?? []).slice(0, 40).forEach((issue, index) => {
          const line = Math.max(1, Number(issue.line) || 1);
          const end = Math.max(line, Number(issue.end_line) || line);
          const id = `rule:${file.path}:${line}:${issue.rule_id}:${index}`;
          const fragment = issue.fix_scope === "fragment";
          const hasFix =
            typeof issue.fix_code === "string" &&
            (fragment || issue.fix_code.trim().length > 0);
          // The backend uses a FIXME comment when it cannot produce a real
          // correction. Do not present that as an applicable fix.
          const commentOnly = /FIXME\(codle\)|TODO\(codle\)/.test(issue.fix_code ?? "");
          const canFix = hasFix && !commentOnly && line <= file.content.split("\n").length;
          if (canFix) {
            const after = fragment
              ? replaceRange(
                  file.content,
                  line,
                  Number(issue.fix_start ?? -1),
                  Number(issue.fix_end ?? -1),
                  issue.fix_code ?? "",
                )
              : replaceLines(file.content, line, end, issue.fix_code ?? "");
            if (after !== file.content) {
              fixes.set(id, [
                {
                  path: file.path,
                  before: file.content,
                  after,
                  description: issue.suggested_fix || "Apply the Codle rule fix",
                },
              ]);
            }
          }
          diagnostics.push({
            id,
            projectId,
            file: file.path,
            line,
            column: Math.max(1, Number(issue.column) || 1),
            endLine: issue.end_line ?? undefined,
            severity: severity(issue.severity),
            title: issue.title || "Code rule",
            message: issue.message,
            why: issue.impact || issue.explanation || issue.message,
            recommendation:
              issue.best_action ||
              issue.suggested_fix ||
              issue.explanation ||
              "Review the line and apply the smallest safe change.",
            confidence: "high",
            source: "codle-rule",
            code: issue.rule_id,
            fixAvailable: fixes.has(id),
            fixDescription: fixes.has(id) ? issue.suggested_fix || "Apply fix" : undefined,
          });
        });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          note = "Rule analysis timed out on one file.";
        }
      } finally {
        clearTimeout(timer);
      }
    }
    return { diagnostics, fixes, note };
  }
}
