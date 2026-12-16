import type { ReactNode } from "react";
import {
  ArrowUpRight,
  CircleDot,
  Database,
  FileCode2,
  GitBranch,
  GitFork,
  Search,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { GlassCard } from "@/components/ui/glass";
import { ShinyButton } from "@/components/ui/shiny-button";

type FeaturedFinding = {
  title: string;
  severity: string;
  file_path: string;
  line: number;
};

type FeaturedScan = {
  owner: string;
  repo: string;
  status: string;
  file_count: number;
  finding_count: number;
  ref?: string | null;
  findings?: FeaturedFinding[];
};

type FeaturedSchemaScan = {
  table_count: number;
  relationship_count: number;
  source: string;
};

export type FeaturedCrmDemoSectionProps = {
  plan: string;
  githubConnected: boolean;
  githubLogin?: string | null;
  scansCount: number;
  latestScan?: FeaturedScan | null;
  selectedScan?: FeaturedScan | null;
  schemaScansCount: number;
  latestSchema?: FeaturedSchemaScan | null;
  onScanAnother?: () => void;
  className?: string;
};

function StatCard({
  icon,
  label,
  value,
  detail,
  tone = "neutral",
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
  detail: string;
  tone?: "neutral" | "good" | "warn" | "bad";
}) {
  const toneClass =
    tone === "good"
      ? "text-emerald-300"
      : tone === "warn"
        ? "text-amber-300"
        : tone === "bad"
          ? "text-red-300"
          : "text-white";

  return (
    <Card interactive className="flex min-h-[124px] flex-col justify-between p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-white/50">
          {label}
        </span>
        <span className="text-neutral-600">{icon}</span>
      </div>
      <div className="mt-5">
        <p className={cn("truncate text-xl font-medium tracking-tight", toneClass)}>{value}</p>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-neutral-500">{detail}</p>
      </div>
    </Card>
  );
}

export function FeaturedCrmDemoSection({
  plan,
  githubConnected,
  githubLogin,
  scansCount,
  latestScan,
  selectedScan,
  schemaScansCount,
  latestSchema,
  onScanAnother,
  className,
}: FeaturedCrmDemoSectionProps) {
  const focusScan = selectedScan ?? latestScan ?? null;
  const hasFindings = Array.isArray(focusScan?.findings);
  const findings = focusScan?.findings ?? [];
  const critical = findings.filter((finding) => finding.severity.toLowerCase() === "critical").length;
  const warning = findings.filter((finding) => finding.severity.toLowerCase() === "warning").length;
  const storedFindings = focusScan?.finding_count ?? 0;
  const recentFindings = findings.slice(0, 3);
  const focusLabel = selectedScan ? "Selected repository scan" : "Latest repository scan";

  const integrations = [
    {
      name: "GitHub",
      detail: githubConnected
        ? `Connected as ${githubLogin || "your account"}`
        : "Not connected. Authorize a repository below.",
      status: githubConnected ? "Connected" : "Needs setup",
      good: githubConnected,
      icon: <GitFork className="size-4" />,
    },
    {
      name: "Repository scanner",
      detail: latestScan
        ? `Latest: ${latestScan.owner}/${latestScan.repo}`
        : "No repository scan has run yet.",
      status: scansCount > 0 ? `${scansCount} stored` : "Idle",
      good: scansCount > 0,
      icon: <Search className="size-4" />,
    },
    {
      name: "Schema parser",
      detail: latestSchema
        ? `Latest: ${latestSchema.table_count} table${latestSchema.table_count === 1 ? "" : "s"} · ${latestSchema.relationship_count} relationship${latestSchema.relationship_count === 1 ? "" : "s"}`
        : "Paste PostgreSQL or Supabase DDL below.",
      status: schemaScansCount > 0 ? `${schemaScansCount} stored` : "Idle",
      good: schemaScansCount > 0,
      icon: <Database className="size-4" />,
    },
    {
      name: "Account",
      detail: `Signed in on the ${plan} plan.`,
      status: "Session verified",
      good: true,
      icon: <ShieldCheck className="size-4" />,
    },
  ];

  return (
    <section className={cn("mt-8 w-full text-white", className)} aria-label="Workspace overview">
      <header className="flex flex-col justify-between gap-5 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/50">
            Workspace overview
          </p>
          <h2 className="mt-2 max-w-2xl text-balance text-3xl font-medium tracking-tight sm:text-4xl">
            Every signal from your latest scans.
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-neutral-400">
            Repository findings, schema facts and account access in one place. Every
            number below comes from the API response for this account.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-9 items-center rounded-full border border-white/[0.12] bg-white/[0.03] px-3.5 text-xs text-neutral-300">
            Plan: {plan}
          </span>
          <ShinyButton size="sm" onClick={onScanAnother}>
            Go to repository scans
            <ArrowUpRight className="size-3.5" />
          </ShinyButton>
        </div>
      </header>

      <div className="mt-4 grid gap-2 xl:grid-cols-3">
        <Card className="flex min-h-[360px] flex-col overflow-hidden xl:col-span-2">
          <CardContent className="flex flex-1 flex-col p-0">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] p-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 flex-none place-items-center rounded-lg border border-white/[0.12] bg-white/[0.03] text-neutral-400">
                    <GitBranch className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
                      {focusLabel}
                    </p>
                    <h3 className="truncate text-lg font-medium text-white">
                      {focusScan ? `${focusScan.owner}/${focusScan.repo}` : "No scan selected"}
                    </h3>
                  </div>
                </div>
                <p className="mt-2 text-xs text-neutral-500">
                  {focusScan
                    ? `${focusScan.status} · ref ${focusScan.ref || "HEAD"} · ${focusScan.file_count} files read`
                    : "Run a repository scan to fill this card with real source evidence."}
                </p>
              </div>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-wider",
                  focusScan
                    ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                    : "border-amber-500/25 bg-amber-500/10 text-amber-300"
                )}
              >
                <span className="size-1.5 rounded-full bg-current" />
                {focusScan ? focusScan.status : "Awaiting scan"}
              </span>
            </div>

            <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-b border-white/[0.08]">
              <div className="p-4">
                <p className="text-[10px] uppercase tracking-wider text-neutral-500">Files</p>
                <p className="mt-2 text-2xl font-medium tracking-tight">
                  {focusScan?.file_count ?? 0}
                </p>
              </div>
              <div className="p-4">
                <p className="text-[10px] uppercase tracking-wider text-neutral-500">Findings</p>
                <p className="mt-2 text-2xl font-medium tracking-tight">{storedFindings}</p>
              </div>
              <div className="p-4">
                <p className="text-[10px] uppercase tracking-wider text-neutral-500">Critical</p>
                <p
                  className={cn(
                    "mt-2 text-2xl font-medium tracking-tight",
                    hasFindings && critical > 0 ? "text-red-300" : "text-white"
                  )}
                >
                  {hasFindings ? critical : "—"}
                </p>
              </div>
            </div>

            <div className="flex flex-1 flex-col justify-center p-5">
              {recentFindings.length > 0 ? (
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-neutral-500">
                    Evidence in this scan
                  </p>
                  <div className="mt-3 divide-y divide-white/[0.08] border-y border-white/[0.08]">
                    {recentFindings.map((finding, index) => (
                      <div
                        key={`${finding.file_path}-${finding.line}-${index}`}
                        className="flex items-start gap-3 py-3"
                      >
                        <span
                          className={cn(
                            "mt-0.5 grid size-6 flex-none place-items-center rounded border",
                            finding.severity.toLowerCase() === "critical"
                              ? "border-red-500/25 bg-red-500/10 text-red-300"
                              : "border-amber-500/25 bg-amber-500/10 text-amber-300"
                          )}
                        >
                          <TriangleAlert className="size-3" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm text-neutral-200">{finding.title}</p>
                          <code className="mt-0.5 block truncate text-[11px] text-neutral-500">
                            {finding.file_path}:{finding.line}
                          </code>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-start gap-2">
                  <span className="grid size-9 place-items-center rounded-lg border border-white/[0.12] bg-white/[0.03] text-neutral-500">
                    <FileCode2 className="size-4" />
                  </span>
                  <p className="text-sm font-medium text-neutral-200">
                    {focusScan ? "No finding evidence loaded" : "No repository scan yet"}
                  </p>
                  <p className="max-w-md text-xs leading-relaxed text-neutral-500">
                    {focusScan
                      ? "Open a recent scan below to load its findings and evidence."
                      : "Connect GitHub and run a scan. Empty stays empty until real source is read."}
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-2">
          <StatCard
            icon={<Search className="size-4" />}
            label="Repository scans"
            value={scansCount}
            detail={
              latestScan
                ? `Latest ${latestScan.owner}/${latestScan.repo}`
                : "No stored scan yet"
            }
            tone={scansCount > 0 ? "good" : "neutral"}
          />
          <StatCard
            icon={<TriangleAlert className="size-4" />}
            label="Open findings"
            value={hasFindings ? findings.length : "—"}
            detail={
              hasFindings
                ? `${critical} critical · ${warning} warning${warning === 1 ? "" : "s"}`
                : "Open a scan to inspect"
            }
            tone={critical > 0 ? "bad" : warning > 0 ? "warn" : "neutral"}
          />
          <StatCard
            icon={<Database className="size-4" />}
            label="Schema maps"
            value={schemaScansCount}
            detail={
              latestSchema
                ? `${latestSchema.table_count} tables · ${latestSchema.relationship_count} relations`
                : "No schema scan yet"
            }
            tone={schemaScansCount > 0 ? "good" : "neutral"}
          />
          <StatCard
            icon={<GitFork className="size-4" />}
            label="GitHub access"
            value={githubConnected ? "Connected" : "Not connected"}
            detail={
              githubConnected
                ? githubLogin
                  ? `Authorized as ${githubLogin}`
                  : "Authorized on the backend"
                : "Connect below to scan source"
            }
            tone={githubConnected ? "good" : "warn"}
          />
        </div>
      </div>

      <section
        className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
        aria-label="Workspace connections"
      >
        {integrations.map((integration) => (
          <GlassCard
            key={integration.name}
            variant="secondary"
            interactive
            className="flex items-start gap-3 p-3"
          >
            <span className="grid size-8 flex-none place-items-center rounded-lg border border-white/[0.12] bg-white/[0.03] text-neutral-400">
              {integration.icon}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-xs font-medium text-neutral-200">
                  {integration.name}
                </p>
                <CircleDot
                  className={cn(
                    "size-2.5 flex-none",
                    integration.good ? "text-emerald-400" : "text-amber-400"
                  )}
                />
              </div>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-neutral-500">
                {integration.detail}
              </p>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-neutral-600">
                {integration.status}
              </p>
            </div>
          </GlassCard>
        ))}
      </section>

      <footer className="mt-4 flex flex-col justify-between gap-3 border-t border-white/[0.08] pt-4 text-xs text-neutral-600 sm:flex-row sm:items-center">
        <p>
          This panel reads the same live API response as the sections below. It never
          fills gaps with sample data.
        </p>
        <button
          type="button"
          onClick={onScanAnother}
          className="inline-flex items-center gap-1.5 self-start text-neutral-400 transition-colors hover:text-white sm:self-auto"
        >
          Go to repository scans
          <ArrowUpRight className="size-3" />
        </button>
      </footer>
    </section>
  );
}

export default FeaturedCrmDemoSection;
