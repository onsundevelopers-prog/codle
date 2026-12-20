import type { ReactNode } from "react";
import type { ScanResult, Severity } from "@codle/core";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function messageOf(error: unknown): string {
  let message = error instanceof Error ? error.message : String(error);
  message = message
    .replace(/^Error invoking remote method '[^']+':\s*/i, "")
    .replace(/^Error:\s*/i, "")
    .trim();
  return message || "Something went wrong.";
}

export function basenameOf(value: string): string {
  const clean = value.replace(/[\\/]+$/, "");
  const parts = clean.split(/[\\/]/);
  return parts[parts.length - 1] || clean;
}

export function dirOf(value: string): string {
  const clean = value.replace(/[\\/]+$/, "");
  const index = Math.max(clean.lastIndexOf("/"), clean.lastIndexOf("\\"));
  return index > 0 ? clean.slice(0, index) : "";
}

export function joinPath(root: string, relative: string): string {
  const base = root.replace(/[\\/]+$/, "");
  const rel = relative.replace(/^[\\/]+/, "");
  const sep = base.includes("\\") ? "\\" : "/";
  return `${base}${sep}${rel.split(/[\\/]/).join(sep)}`;
}

export function durationLabel(startedAt: string, finishedAt: string): string {
  const ms = new Date(finishedAt).getTime() - new Date(startedAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) {
    return "";
  }
  if (ms < 1000) {
    return `${Math.max(1, Math.round(ms))} ms`;
  }
  return `${(ms / 1000).toFixed(1)} s`;
}

const LANGUAGE_LABELS: Record<string, string> = {
  python: "Python",
  javascript: "JavaScript",
  javascriptreact: "JSX",
  typescript: "TypeScript",
  typescriptreact: "TSX",
  css: "CSS",
  scss: "SCSS",
  less: "LESS",
  html: "HTML",
  json: "JSON",
};

export function languageLabel(language: string): string {
  return LANGUAGE_LABELS[language] || language.toUpperCase();
}

const FILE_BADGES: Record<string, string> = {
  python: "PY",
  javascript: "JS",
  javascriptreact: "JSX",
  typescript: "TS",
  typescriptreact: "TSX",
  css: "CSS",
  scss: "SCSS",
  less: "LESS",
  html: "HTML",
  json: "JSON",
};

export function fileBadge(language: string): string {
  return FILE_BADGES[language] || "FILE";
}

const SEVERITY_ORDER: Severity[] = ["critical", "warning", "suggestion", "opportunity", "vibe"];

export function countBySeverity(findings: Array<{ severity: Severity }>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const finding of findings) {
    counts[finding.severity] = (counts[finding.severity] || 0) + 1;
  }
  return counts;
}

export function severitySummary(counts: Record<string, number>): string {
  const parts: string[] = [];
  for (const key of SEVERITY_ORDER) {
    const count = counts[key];
    if (count) {
      parts.push(`${count} ${key}`);
    }
  }
  return parts.join(" · ");
}

export interface ProjectSummary {
  root: string;
  files: number;
  skipped: number;
  findings: ScanResult["findings"];
  errors: ScanResult["errors"];
  startedAt: string;
  finishedAt: string;
}

export function summarizeProject(result: ScanResult): ProjectSummary {
  return {
    root: result.root,
    files: result.files,
    skipped: result.skipped,
    findings: result.findings,
    errors: result.errors,
    startedAt: result.startedAt,
    finishedAt: result.finishedAt,
  };
}

export function filesWithFindings(findings: ScanResult["findings"]): Array<{ file: string; findings: ScanResult["findings"] }> {
  const grouped = new Map<string, ScanResult["findings"]>();
  for (const finding of findings) {
    const list = grouped.get(finding.file) || [];
    list.push(finding);
    grouped.set(finding.file, list);
  }
  return [...grouped.entries()]
    .map(([file, list]) => ({ file, findings: list }))
    .sort((a, b) => b.findings.length - a.findings.length || a.file.localeCompare(b.file));
}

/** Codle's mark: a white tile with the four-blade emblem from the landing page. */
export function CodleMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" fill="none" aria-hidden="true">
      <rect width="512" height="512" rx="112" fill="#F2F2F3" />
      <path
        fill="#111111"
        fillRule="evenodd"
        d="M256 56a200 200 0 1 0 0 400 200 200 0 1 0 0-400Z M256 48q0 208 208 208-208 0-208 208 0-208-208-208 208 0 208-208Z"
      />
    </svg>
  );
}

type IconProps = {
  size?: number;
  className?: string;
};

function Stroke({ size = 16, className, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

export const IconFile = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
    <path d="M14 3v5h5" />
  </Stroke>
);

export const IconFolder = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
  </Stroke>
);

export const IconBlocks = (p: IconProps) => (
  <Stroke {...p}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
    <path d="M17 13.5v7M13.5 17h7" />
  </Stroke>
);

export const IconMap = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" />
    <path d="M9 4v14M15 6v14" />
  </Stroke>
);

export function IconGithub({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 2.9-.39c.98 0 1.97.13 2.9.39 2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.69 5.41-5.25 5.69.41.35.78 1.05.78 2.12 0 1.53-.01 2.76-.01 3.14 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

export const IconGear = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="12" cy="12" r="3.1" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.65 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.08a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.08a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09A1.7 1.7 0 0 0 19.4 15Z" />
  </Stroke>
);

export const IconChevronDown = (p: IconProps) => (
  <Stroke {...p}>
    <path d="m6 9 6 6 6-6" />
  </Stroke>
);

export const IconChevronLeft = (p: IconProps) => (
  <Stroke {...p}>
    <path d="m15 18-6-6 6-6" />
  </Stroke>
);

export const IconChevronRight = (p: IconProps) => (
  <Stroke {...p}>
    <path d="m9 18 6-6-6-6" />
  </Stroke>
);

export const IconClose = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Stroke>
);

export const IconMinus = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M5 12h14" />
  </Stroke>
);

export const IconPlus = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 5v14M5 12h14" />
  </Stroke>
);

export const IconCheck = (p: IconProps) => (
  <Stroke {...p}>
    <path d="m4.5 12.5 5 5 10-11" />
  </Stroke>
);

export const IconAlert = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 4 2.8 19.5h18.4L12 4Z" />
    <path d="M12 10v4.2M12 17.2h.01" />
  </Stroke>
);

export const IconExternal = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M14 4h6v6M20 4l-9 9" />
    <path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
  </Stroke>
);

export const IconWrench = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L4 16.7V20h3.3l5.3-5.3a4 4 0 0 0 5.1-5.4l-2.5 2.5-2.3-.4-.4-2.3 2.2-2.8Z" />
  </Stroke>
);

export const IconSparkle = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 3.5c.7 4.2 2.3 5.8 6.5 6.5-4.2.7-5.8 2.3-6.5 6.5-.7-4.2-2.3-5.8-6.5-6.5 4.2-.7 5.8-2.3 6.5-6.5Z" />
    <path d="M18.5 15.5c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5Z" />
  </Stroke>
);

export const IconShield = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 3 4.5 6v5.5c0 4.6 3.1 7.8 7.5 9.5 4.4-1.7 7.5-4.9 7.5-9.5V6L12 3Z" />
    <path d="m9 12 2.2 2.2L15.2 10" />
  </Stroke>
);

export const IconArrowUpRight = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M7 17 17 7M8 7h9v9" />
  </Stroke>
);
