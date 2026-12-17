export type Severity = "critical" | "warning" | "suggestion" | "opportunity" | "vibe";

export interface Issue {
  id: string;
  severity: Severity;
  title: string;
  message: string;
  line: number;
  column?: number | null;
  end_line?: number | null;
  end_column?: number | null;
  impact?: string;
  explanation?: string;
  layman?: string | null;
  suggested_fix?: string | null;
  fix_code?: string | null;
  learning_insight?: string | null;
  best_action?: string | null;
  action_steps?: string[] | null;
  rule_id: string;
}

export interface AnalyzeResponse {
  issues: Issue[];
  analyzed_at: string;
}

export interface ScanFinding extends Issue {
  file: string;
}

export interface ScanError {
  file: string;
  error: string;
}

export interface ScanResult {
  root: string;
  files: number;
  skipped: number;
  findings: ScanFinding[];
  errors: ScanError[];
  startedAt: string;
  finishedAt: string;
}

export interface ScanProgress {
  scanned: number;
  total: number;
  file: string;
  findings: number;
}

export interface FileScanDetails {
  path: string;
  name: string;
  directory: string;
  language: string;
  size: number;
  lines: number;
}

export interface FileScanResult extends ScanResult {
  file: FileScanDetails;
  source: string;
}

export type RepairStrategy = "line" | "span";

export interface RepairPreview {
  file: string;
  issue: ScanFinding;
  original: string;
  originalHash: string;
  patched: string;
  diff: string;
  strategy: RepairStrategy;
  startLine: number;
  endLine: number;
  verified: boolean;
  verifyError?: string | null;
}

export interface RepairResult {
  ok: boolean;
  file: string;
  backup?: string;
  error?: string;
  verified: boolean;
}

export interface ExtensionInfo {
  editor: string;
  id: string;
  name: string;
  publisher: string;
  version: string;
  path: string;
  repository?: string;
  engines?: string;
}

export interface AppConfig {
  backendUrl: string;
  xaiModel: string;
}

export interface RepairHistoryEntry {
  timestamp: string;
  file: string;
  issueId: string;
  title: string;
  backup?: string;
  ok: boolean;
  verified: boolean;
  error?: string;
}
