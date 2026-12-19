import type { Board, Card, RemovedItem } from "@/lib/workspaces";
import { syncStateLabel } from "@/lib/workspaces";

export type Selection = { kind: "card" | "column" | "connector"; id: string } | null;

export type Snapshot = { boards: Board[]; removed: RemovedItem[] };

export type Rect = { x: number; y: number; w: number; h: number };

export type Viewport = { x: number; y: number; zoom: number };

export type SaveState = "saved" | "dirty" | "saving" | "error";

export type ProposalIntent = "auto" | "documentation" | "architecture" | "implementation";

export type ProposalFormState = {
  intent: ProposalIntent;
  title: string;
  description: string;
  scope: "changes" | "selected";
};

export const COLOR_SWATCHES = [
  "#00C16A",
  "#5BE3B0",
  "#8BD3FF",
  "#F5C56B",
  "#FF6B6B",
  "#A78BFA",
  "#9AA8B6",
];

export const PENDING_CARD_STATES = new Set([
  "visual_only",
  "proposed",
  "ready_for_implementation",
  "out_of_sync",
]);

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function newId(prefix: string): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
      : Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  return `${prefix}_${random}`.slice(0, 60);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatWhen(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== "string") return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

export function syncTone(state?: string | null, missing?: boolean): string {
  if (missing) return "warn";
  switch (state) {
    case "out_of_sync":
      return "warn";
    case "implemented":
      return "ok";
    case "ready_for_implementation":
    case "proposed":
      return "info";
    case "verification_failed":
      return "bad";
    case "visual_only":
      return "accent";
    default:
      return "muted";
  }
}

export function stateHelp(card: Card): string {
  if (card.missing) {
    return "The last scan did not find this file. The card stays here until you remove it.";
  }
  switch (card.sync_state) {
    case "in_sync":
      return "Matches the scanned code.";
    case "visual_only":
      return "Only the map changed. Code is not changed.";
    case "proposed":
      return "A proposal is open. Review it before any code change.";
    case "ready_for_implementation":
      return "A file diff is ready. Apply it after review.";
    case "implemented":
      return "Applied from a proposal. Codle checked the written files.";
    case "out_of_sync":
      return "The code changed after you edited this card. Your text is kept.";
    case "verification_failed":
      return "The last apply failed verification. No file was kept changed.";
    default:
      return syncStateLabel(card.sync_state);
  }
}

export type UpstreamInfo = {
  title?: string;
  body?: string;
  meta?: Record<string, unknown>;
  type?: string;
  signature?: string;
};

export function cardUpstream(card: Card): UpstreamInfo | null {
  const meta = card.meta ?? {};
  if (!meta.source_changed) return null;
  const upstream = meta.upstream;
  return upstream && typeof upstream === "object" ? (upstream as UpstreamInfo) : null;
}

export function cardRoutes(card: Card): string {
  const value = card.meta?.routes;
  return typeof value === "string" ? value : "";
}

export function cardExports(card: Card): string[] {
  const value = card.meta?.exports;
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

export function proposalTone(status?: string): string {
  switch (status) {
    case "ready":
    case "applied":
      return "ok";
    case "needs_ai":
      return "warn";
    case "verification_failed":
      return "bad";
    default:
      return "muted";
  }
}

export function edgeGeometry(a: Rect, b: Rect): { d: string; lx: number; ly: number } {
  const sameColumn = Math.abs(a.x - b.x) < 4;
  if (sameColumn) {
    const sx = a.x + a.w;
    const sy = a.y + a.h / 2;
    const ex = b.x + b.w;
    const ey = b.y + b.h / 2;
    const bulge = 56 + Math.min(80, Math.abs(ey - sy) * 0.2);
    return {
      d: `M ${sx} ${sy} C ${sx + bulge} ${sy}, ${ex + bulge} ${ey}, ${ex} ${ey}`,
      lx: sx + bulge * 0.72,
      ly: (sy + ey) / 2,
    };
  }
  const forward = b.x >= a.x;
  const sx = forward ? a.x + a.w : a.x;
  const sy = a.y + a.h / 2;
  const ex = forward ? b.x : b.x + b.w;
  const ey = b.y + b.h / 2;
  const bend = Math.max(40, Math.abs(ex - sx) * 0.45);
  const c1 = forward ? sx + bend : sx - bend;
  const c2 = forward ? ex - bend : ex + bend;
  return {
    d: `M ${sx} ${sy} C ${c1} ${sy}, ${c2} ${ey}, ${ex} ${ey}`,
    lx: (sx + ex) / 2,
    ly: (sy + ey) / 2 - 8,
  };
}

export function firstBoardId(boards: Board[]): string {
  return [...boards].sort((a, b) => a.position - b.position)[0]?.id ?? "";
}
