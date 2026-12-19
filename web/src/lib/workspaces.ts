import { API_URL, api } from "@/lib/api";

export type SyncState =
  | "in_sync"
  | "visual_only"
  | "proposed"
  | "ready_for_implementation"
  | "implemented"
  | "out_of_sync"
  | "verification_failed";

export type Column = {
  id: string;
  title: string;
  position: number;
  color?: string | null;
};

export type Card = {
  id: string;
  column_id: string;
  type: string;
  title: string;
  body: string;
  meta?: Record<string, unknown>;
  source_key?: string | null;
  generated?: boolean;
  edited?: boolean;
  protected?: boolean;
  missing?: boolean;
  color?: string | null;
  sync_state?: SyncState | string;
  done?: boolean;
  position: number;
  created_at?: string;
  updated_at?: string;
};

export type Connector = {
  id: string;
  from: string;
  to: string;
  label?: string;
  style?: "solid" | "dashed" | string;
  generated?: boolean;
  source_key?: string | null;
  applied_at?: string | null;
};

export type Board = {
  id: string;
  template: string;
  title: string;
  description?: string;
  position: number;
  columns: Column[];
  cards: Card[];
  connectors: Connector[];
  created_at?: string;
  updated_at?: string;
};

export type RemovedItem = {
  kind: "card" | "connector" | string;
  source_key: string;
  board_id?: string;
  title?: string;
  removed_at?: string;
};

export type WorkspaceDocument = {
  version?: number;
  source?: string;
  owner?: string;
  repo?: string;
  ref?: string | null;
  generated_at?: string;
  updated_at?: string;
  boards: Board[];
  removed?: RemovedItem[];
};

export type WorkspaceSnapshot = {
  id: string;
  graph_hash?: string;
  reason: string;
  created_at: string;
};

export type AffectedFile = {
  path: string;
  reason: string;
  direct: boolean;
  language?: string;
  imported_by?: string[];
  routes?: unknown[];
};

export type ProposalPlan = {
  intent?: string;
  ai_state?: string;
  affected_files?: AffectedFile[];
  risks?: string[];
  steps?: string[];
  changed_cards?: { id: string; title: string; type: string; sync_state?: string }[];
  changed_connectors?: { id: string; from: string; to: string; label?: string }[];
  removed?: RemovedItem[];
  static_only?: boolean;
};

export type ProposalChange = {
  path: string;
  kind: "create" | "modify" | string;
  summary?: string;
  before?: string | null;
  after?: string;
  diff?: string;
  language?: string;
  verifiable?: boolean;
};

export type Proposal = {
  id: string;
  workspace_id: string;
  title: string;
  intent: string;
  description: string;
  status: "proposed" | "ready" | "needs_ai" | "applied" | "verification_failed" | string;
  summary: string;
  plan?: ProposalPlan | Record<string, never>;
  changes: ProposalChange[];
  base_version?: number;
  created_at?: string;
  updated_at?: string;
  applied_at?: string | null;
};

export type WorkspaceStats = {
  file_count?: number;
  edge_count?: number;
  route_count?: number;
  env_count?: number;
  table_count?: number;
  relationship_count?: number;
  finding_count?: number;
  issue_count?: number;
  service_count?: number;
  total_lines?: number;
};

export type Workspace = {
  id: string;
  name: string;
  source: "github" | "local" | string;
  owner?: string;
  repo?: string;
  ref?: string | null;
  scan_id?: string | null;
  root_path?: string | null;
  version: number;
  created_at?: string;
  updated_at?: string;
  document: WorkspaceDocument;
  stats?: WorkspaceStats;
  frameworks?: string[];
  proposals?: Proposal[];
  snapshots?: WorkspaceSnapshot[];
};

export type WorkspaceSummary = {
  id: string;
  name: string;
  source: string;
  owner?: string;
  repo?: string;
  ref?: string | null;
  scan_id?: string | null;
  version: number;
  updated_at?: string;
  stats?: WorkspaceStats;
  frameworks?: string[];
  board_count?: number;
  card_count?: number;
  user_card_count?: number;
  out_of_sync_count?: number;
  pending_proposal_count?: number;
};

export type SourceFile = {
  path: string;
  content: string;
  truncated: boolean;
  language: string;
  total_lines: number;
  line?: number | null;
  github_url?: string | null;
  source: string;
};

export type RescanSummary = {
  added_cards: number;
  updated_cards: number;
  missing_cards: number;
  restored_cards: number;
  conflicts: number;
  user_cards_kept: number;
  new_connectors: number;
  removed_connectors: number;
  changed: boolean;
  graph_changed: boolean;
};

export type RescanResult = {
  workspace: Workspace;
  rescan: RescanSummary;
};

export type ApplyResult = {
  applied: boolean;
  files: string[];
  backups: string;
  syntax_checked?: string[];
  content_checked?: string[];
  graph_warning?: string | null;
  proposal: Proposal;
  workspace: Workspace;
};

export const SYNC_STATE_LABELS: Record<string, string> = {
  in_sync: "In sync",
  visual_only: "Visual only",
  proposed: "Proposal open",
  ready_for_implementation: "Diff ready",
  implemented: "Implemented",
  out_of_sync: "Out of sync",
  verification_failed: "Verification failed",
};

export const PROPOSAL_STATUS_LABELS: Record<string, string> = {
  proposed: "Plan only",
  ready: "Ready",
  needs_ai: "Needs AI",
  applied: "Applied",
  verification_failed: "Verification failed",
};

export const CARD_TYPE_LABELS: Record<string, string> = {
  code: "Code",
  note: "Note",
  table: "Table",
  finding: "Finding",
  link: "Link",
  checklist: "Checklist",
  group: "Group",
  route: "Route",
  env: "Env",
  service: "Service",
  issue: "Issue",
  todo: "Todo",
};

export function listWorkspaces(token: string) {
  return api<{ workspaces: WorkspaceSummary[] }>("/workspaces", token);
}

export function getWorkspace(token: string, id: string) {
  return api<Workspace>(`/workspaces/${encodeURIComponent(id)}`, token);
}

export function createWorkspaceFromScan(token: string, scanId: string, name?: string) {
  return api<Workspace>("/workspaces", token, {
    method: "POST",
    body: JSON.stringify({ scan_id: scanId, name: name ?? null }),
  });
}

export function saveWorkspace(
  token: string,
  id: string,
  payload: {
    expected_version: number;
    title?: string | null;
    boards: Board[];
    removed: RemovedItem[];
  }
) {
  return api<Workspace>(`/workspaces/${encodeURIComponent(id)}`, token, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteWorkspace(token: string, id: string) {
  return api<{ deleted: boolean }>(`/workspaces/${encodeURIComponent(id)}`, token, {
    method: "DELETE",
  });
}

export function rescanWorkspace(token: string, id: string) {
  return api<RescanResult>(`/workspaces/${encodeURIComponent(id)}/rescan`, token, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function createProposal(
  token: string,
  id: string,
  payload: {
    title?: string;
    intent: "auto" | "documentation" | "architecture" | "implementation";
    description: string;
    card_ids: string[];
  }
) {
  return api<{ proposal: Proposal; workspace: Workspace }>(
    `/workspaces/${encodeURIComponent(id)}/proposals`,
    token,
    { method: "POST", body: JSON.stringify(payload) }
  );
}

export function getProposals(token: string, id: string) {
  return api<{ proposals: Proposal[] }>(`/workspaces/${encodeURIComponent(id)}/proposals`, token);
}

export function applyProposal(token: string, id: string, proposalId: string, confirm: boolean) {
  return api<ApplyResult>(
    `/workspaces/${encodeURIComponent(id)}/proposals/${encodeURIComponent(proposalId)}/apply`,
    token,
    { method: "POST", body: JSON.stringify({ confirm }) }
  );
}

export function getSource(token: string, id: string, path: string, line?: number) {
  const params = new URLSearchParams({ path });
  if (line) params.set("line", String(Math.max(1, Math.floor(line))));
  return api<SourceFile>(
    `/workspaces/${encodeURIComponent(id)}/source?${params.toString()}`,
    token
  );
}

/** Download a proposal patch with the session header, then save it as a file. */
export async function downloadProposalPatch(
  token: string,
  id: string,
  proposalId: string
): Promise<void> {
  const response = await fetch(
    `${API_URL}/workspaces/${encodeURIComponent(id)}/proposals/${encodeURIComponent(proposalId)}/patch`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!response.ok) {
    let message = `Patch download failed (${response.status}).`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) message = body.detail;
    } catch {
      // Keep the status message.
    }
    throw new Error(message);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `codle-${proposalId.slice(0, 8)}.patch`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** A file path for a card, when it points at real source. */
export function cardFilePath(card: Card): string | null {
  const meta = card.meta ?? {};
  if (typeof meta.file_path === "string" && meta.file_path) return meta.file_path;
  if (typeof meta.path === "string" && meta.path) return meta.path;
  if (typeof card.source_key === "string") {
    if (card.source_key.startsWith("file:")) return card.source_key.slice(5);
    if (card.source_key.startsWith("finding:")) {
      const parts = card.source_key.split(":");
      if (parts.length >= 4) return parts.slice(2, -1).join(":");
    }
  }
  return null;
}

export function cardLine(card: Card): number | undefined {
  const value = card.meta?.line;
  return typeof value === "number" && value > 0 ? value : undefined;
}

export function syncStateLabel(state?: string): string {
  return SYNC_STATE_LABELS[state ?? ""] ?? "In sync";
}
