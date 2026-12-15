import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  ExternalLink,
  FileCode2,
  GitBranch,
  HeartPulse,
  Layers,
  ScanLine,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Wand2,
} from "lucide-react";

import type { AppPage, Bootstrap, Diagnostic } from "../../shared/types";
import {
  healthLabel,
  healthScore,
  providerLabel,
  relativeTime,
  severityCounts,
  sourceLabel,
} from "../format";
import { Button, Card, EmptyState, SeverityBadge } from "../ui";
import { PageHead } from "./Shell";

function HealthRing({ score }: { score: number }) {
  const circumference = 2 * Math.PI * 46;
  const filled = (score / 100) * circumference;
  const tone = score >= 90 ? "ok" : score >= 70 ? "warn" : "bad";
  return (
    <div className={`health-ring health-ring--${tone}`}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="46" className="ring-track" />
        <circle
          cx="60"
          cy="60"
          r="46"
          className="ring-value"
          strokeDasharray={`${filled} ${circumference - filled}`}
        />
      </svg>
      <div className="ring-label">
        <strong>{score}</strong>
        <span>/ 100</span>
      </div>
    </div>
  );
}

function DiagnosticRow({
  diagnostic,
  onOpen,
  onPrepare,
}: {
  diagnostic: Diagnostic;
  onOpen: () => void;
  onPrepare: () => void;
}) {
  return (
    <div className="overview-finding">
      <SeverityBadge severity={diagnostic.severity} />
      <div className="overview-finding-main">
        <strong>{diagnostic.title}</strong>
        <span>
          {diagnostic.file}:{diagnostic.line} · {sourceLabel(diagnostic.source)}
        </span>
      </div>
      <div className="overview-finding-actions">
        {diagnostic.fixAvailable && (
          <Button size="sm" variant="ghost" icon={<Wand2 size={13} />} onClick={onPrepare}>
            Fix
          </Button>
        )}
        <Button size="sm" variant="ghost" icon={<ExternalLink size={13} />} onClick={onOpen}>
          Open
        </Button>
      </div>
    </div>
  );
}

export function Overview({
  bootstrap,
  busy,
  onNavigate,
  onScan,
  onOpenDiagnostic,
  onPrepareFix,
}: {
  bootstrap: Bootstrap;
  busy: string | null;
  onNavigate: (page: AppPage) => void;
  onScan: () => void;
  onOpenDiagnostic: (diagnostic: Diagnostic) => void;
  onPrepareFix: (diagnostic: Diagnostic) => void;
}) {
  const project = bootstrap.projects.find((item) => item.id === bootstrap.activeProjectId);
  const intelligence = bootstrap.intelligence;
  if (!project) {
    return (
      <div className="page">
        <PageHead
          eyebrow="Workspace"
          title="No project connected"
          detail="Add an authorized project folder. Codle reads only what you connect."
        />
        <EmptyState
          icon={<FileCode2 size={24} />}
          title="Connect your first project"
          detail="Codle scans the folder you choose, detects the stack, and runs real compiler and rule checks."
          action={
            <Button variant="primary" onClick={() => onNavigate("projects")}>
              Choose a project
            </Button>
          }
        />
      </div>
    );
  }

  const counts = severityCounts(bootstrap.diagnostics);
  const score = healthScore(bootstrap.diagnostics);
  const attention = [...bootstrap.diagnostics]
    .filter((item) => item.severity === "critical" || item.severity === "warning")
    .slice(0, 5);
  const recentChanges = bootstrap.changes.slice(0, 4);
  const frameworks = intelligence?.frameworks ?? [];

  return (
    <div className="page">
      <PageHead
        eyebrow="Project overview"
        title={project.name}
        detail={`${project.root} · Last scan ${relativeTime(project.lastScanAt)}`}
      />

      <div className="overview-grid">
        <Card className="health-card">
          <div className="health-head">
            <div>
              <p className="eyebrow">Project health</p>
              <h2>{healthLabel(score)}</h2>
              <p className="muted">
                Based on {bootstrap.diagnostics.length} current diagnostic
                {bootstrap.diagnostics.length === 1 ? "" : "s"}.
              </p>
            </div>
            <HealthRing score={score} />
          </div>
          <div className="health-counts">
            <button onClick={() => onNavigate("diagnostics")}>
              <CircleAlert size={15} />
              <strong>{counts.critical}</strong>
              <span>Errors</span>
            </button>
            <button onClick={() => onNavigate("diagnostics")}>
              <TriangleAlert size={15} />
              <strong>{counts.warning}</strong>
              <span>Warnings</span>
            </button>
            <button onClick={() => onNavigate("diagnostics")}>
              <Sparkles size={15} />
              <strong>{counts.suggestion}</strong>
              <span>Suggestions</span>
            </button>
          </div>
        </Card>

        <Card className="status-card">
          <div className="status-card-head">
            <span className={`status-orb ${bootstrap.vscode.found ? "is-ok" : "is-warn"}`}>
              <HeartPulse size={18} />
            </span>
            <div>
              <p className="eyebrow">Editor bridge</p>
              <h2>{bootstrap.vscode.found ? "VS Code detected" : "VS Code not found"}</h2>
            </div>
          </div>
          <p className="muted">
            {bootstrap.vscode.found
              ? `${bootstrap.vscode.label} ${bootstrap.vscode.version ?? ""}`
              : "Codle can still scan projects. Install VS Code to open files at a line."}
          </p>
          {bootstrap.vscodeStatus.workspaces.length > 0 && (
            <div className="workspace-mini">
              <GitBranch size={13} />
              <span>
                {bootstrap.vscodeStatus.workspaces.length} open workspace
                {bootstrap.vscodeStatus.workspaces.length === 1 ? "" : "s"}
              </span>
            </div>
          )}
          <Button size="sm" variant="ghost" onClick={() => onNavigate("settings")}>
            Integration settings <ArrowRight size={13} />
          </Button>
        </Card>

        <Card className="metric-card">
          <div className="metric-icon">
            <Layers size={18} />
          </div>
          <p className="eyebrow">Codebase</p>
          <strong className="metric-value">{intelligence?.sourceFileCount ?? 0}</strong>
          <p className="muted">
            source files · {intelligence?.fileCount ?? 0} total files
          </p>
          <div className="chip-row">
            {frameworks.slice(0, 3).map((framework) => (
              <span key={framework} className="chip">
                {framework}
              </span>
            ))}
          </div>
        </Card>

        <Card className="metric-card">
          <div className="metric-icon metric-icon--violet">
            <ShieldCheck size={18} />
          </div>
          <p className="eyebrow">AI assistant</p>
          <strong className="metric-value metric-value--text">
            {providerLabel(bootstrap.ai.provider)}
          </strong>
          <p className="muted">
            {bootstrap.ai.configured
              ? `${bootstrap.ai.model || "Default model"} · ready for explanations and changes.`
              : bootstrap.ai.error || "Add a provider in Settings."}
          </p>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onNavigate(bootstrap.ai.configured ? "assistant" : "settings")}
          >
            {bootstrap.ai.configured ? "Ask about this project" : "Set up AI"}{" "}
            <ArrowRight size={13} />
          </Button>
        </Card>
      </div>

      <div className="overview-columns">
        <Card
          title="Needs attention"
          eyebrow="Diagnostics"
          action={
            <Button size="sm" variant="ghost" onClick={() => onNavigate("diagnostics")}>
              View all <ArrowRight size={13} />
            </Button>
          }
        >
          {attention.length === 0 ? (
            <EmptyState
              icon={bootstrap.diagnostics.length === 0 ? <CheckCircle2 size={22} /> : <ScanLine size={22} />}
              title={bootstrap.diagnostics.length === 0 ? "No problems in this scan" : "Nothing urgent"}
              detail={
                bootstrap.diagnostics.length === 0
                  ? "Codle checks TypeScript, JavaScript, Python, HTML, CSS and JSON in the connected folder."
                  : "Only suggestions and informational findings remain."
              }
              action={
                bootstrap.diagnostics.length === 0 ? (
                  <Button size="sm" onClick={onScan} loading={busy === "scan"}>
                    Run a scan
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overview-findings">
              {attention.map((diagnostic) => (
                <DiagnosticRow
                  key={diagnostic.id}
                  diagnostic={diagnostic}
                  onOpen={() => onOpenDiagnostic(diagnostic)}
                  onPrepare={() => onPrepareFix(diagnostic)}
                />
              ))}
            </div>
          )}
        </Card>

        <Card
          title="Recent changes"
          eyebrow="Change engine"
          action={
            <Button size="sm" variant="ghost" onClick={() => onNavigate("changes")}>
              History <ArrowRight size={13} />
            </Button>
          }
        >
          {recentChanges.length === 0 ? (
            <EmptyState
              icon={<GitBranch size={22} />}
              title="No changes yet"
              detail="Prepare a fix from Diagnostics or ask the assistant. Every change shows a diff and needs approval."
            />
          ) : (
            <div className="change-mini-list">
              {recentChanges.map((change) => (
                <button
                  key={change.id}
                  className="change-mini"
                  onClick={() => onNavigate("changes")}
                >
                  <span className={`change-dot change-dot--${change.status}`} />
                  <span className="change-mini-main">
                    <strong>{change.title}</strong>
                    <small>
                      {change.files.length} file{change.files.length === 1 ? "" : "s"} ·{" "}
                      {relativeTime(change.createdAt)}
                    </small>
                  </span>
                  <span className={`status status--${change.status}`}>
                    {change.status === "rolled-back" ? "Rolled back" : change.status}
                  </span>
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
