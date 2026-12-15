export type Severity = "critical" | "warning" | "suggestion" | "opportunity" | "vibe";

export interface CodeIssue {
  id: string;
  severity: Severity;
  title: string;
  message: string;
  line: number;
  column: number;
  end_line?: number;
  end_column?: number;
  impact: string;
  explanation: string;
  layman?: string | null;
  suggested_fix?: string | null;
  fix_code?: string | null;
  learning_insight?: string | null;
  best_action?: string | null;
  action_steps?: string[] | null;
  rule_id: string;
}

export interface AnalyzeResponse {
  issues: CodeIssue[];
  analyzed_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: {
    id: string;
    email: string;
    name: string;
    picture?: string | null;
    plan: string;
    github_login?: string | null;
  };
}

export interface StoredIssue extends CodeIssue {
  filePath: string;
  documentUri: string;
  originalText: string;
}
