import type { ReactNode } from "react";
import {
  Code2,
  FolderGit2,
  GitPullRequestArrow,
  LayoutDashboard,
  Network,
  ScanLine,
  Settings,
  Sparkles,
  TriangleAlert,
  ExternalLink,
} from "lucide-react";

import type { AppPage, Bootstrap, ScanProgress } from "../../shared/types";
import { Button, Spinner } from "../ui";

const NAV: Array<{ id: AppPage; label: string; icon: ReactNode }> = [
  { id: "overview", label: "Overview", icon: <LayoutDashboard size={17} /> },
  { id: "projects", label: "Projects", icon: <FolderGit2 size={17} /> },
  { id: "intelligence", label: "Code Intelligence", icon: <Network size={17} /> },
  { id: "diagnostics", label: "Diagnostics", icon: <TriangleAlert size={17} /> },
  { id: "assistant", label: "AI Assistant", icon: <Sparkles size={17} /> },
  { id: "changes", label: "Changes", icon: <GitPullRequestArrow size={17} /> },
  { id: "settings", label: "Settings", icon: <Settings size={17} /> },
];

const PAGE_LABEL = Object.fromEntries(
  NAV.map((item) => [item.id, item.label]),
) as Record<AppPage, string>;

export function BrandMark({ small = false }: { small?: boolean }) {
  return (
    <span className={`brand-mark ${small ? "brand-mark--sm" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 512 512" fill="none">
        <rect width="512" height="512" rx="112" fill="#F2F2F2" />
        <path
          fill="#111111"
          fillRule="evenodd"
          d="M256 56a200 200 0 1 0 0 400 200 200 0 1 0 0-400Z M256 48q0 208 208 208-208 0-208 208 0-208-208-208 208 0 208-208Z"
        />
      </svg>
    </span>
  );
}

export function Sidebar({
  bootstrap,
  page,
  onNavigate,
}: {
  bootstrap: Bootstrap;
  page: AppPage;
  onNavigate: (page: AppPage) => void;
}) {
  const project = bootstrap.projects.find((item) => item.id === bootstrap.activeProjectId);
  const problems = bootstrap.diagnostics.filter((item) => item.severity === "critical").length;
  const pending = bootstrap.changes.filter((item) => item.status === "pending").length;
  const coreTone =
    bootstrap.core.state === "ready"
      ? "ok"
      : bootstrap.core.state === "failed"
        ? "bad"
        : "warn";
  const vscodeTone = bootstrap.vscode.found ? "ok" : "warn";

  return (
    <aside className="sidebar">
      <div className="brand">
        <BrandMark />
        <span className="brand-name">Codle</span>
        <span className="brand-pill">desktop</span>
      </div>

      <nav className="nav" aria-label="Main navigation">
        <p className="nav-label">Workspace</p>
        {NAV.slice(0, 6).map((item) => (
          <button
            key={item.id}
            className={`nav-item ${page === item.id ? "is-active" : ""}`}
            onClick={() => onNavigate(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.id === "diagnostics" && problems > 0 && (
              <span className="nav-count nav-count--bad">{problems}</span>
            )}
            {item.id === "changes" && pending > 0 && (
              <span className="nav-count">{pending}</span>
            )}
          </button>
        ))}
        <p className="nav-label nav-label--spaced">Application</p>
        {NAV.slice(6).map((item) => (
          <button
            key={item.id}
            className={`nav-item ${page === item.id ? "is-active" : ""}`}
            onClick={() => onNavigate(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <button className="sidebar-status" onClick={() => onNavigate("settings")}>
          <div className="status-line">
            <span className={`status-dot status-dot--${vscodeTone}`} />
            <span>VS Code</span>
            <span className="status-value">
              {bootstrap.vscode.found ? "Detected" : "Not found"}
            </span>
          </div>
          <div className="status-line">
            <span className={`status-dot status-dot--${coreTone}`} />
            <span>Local core</span>
            <span className="status-value">
              {bootstrap.core.state === "ready"
                ? "Ready"
                : bootstrap.core.state === "starting"
                  ? "Starting"
                  : bootstrap.core.state}
            </span>
          </div>
          {project && (
            <div className="sidebar-project" title={project.root}>
              <span>{project.name}</span>
              <small>{project.root}</small>
            </div>
          )}
        </button>
        <div className="sidebar-version">
          <Code2 size={12} />
          <span>Codle {bootstrap.appVersion}</span>
        </div>
      </div>
    </aside>
  );
}

export function Topbar({
  bootstrap,
  page,
  busy,
  progress,
  onScan,
  onOpenVSCode,
  onSelectProject,
  onOpenSettings,
}: {
  bootstrap: Bootstrap;
  page: AppPage;
  busy: string | null;
  progress: ScanProgress | null;
  onScan: () => void;
  onOpenVSCode: () => void;
  onSelectProject: (id: string) => void;
  onOpenSettings: () => void;
}) {
  const project = bootstrap.projects.find((item) => item.id === bootstrap.activeProjectId);
  const scanning = progress && (progress.phase === "scanning" || progress.phase === "analyzing");

  return (
    <header className="topbar">
      <div className="crumbs">
        <span>Codle</span>
        <span className="crumb-sep">/</span>
        <strong>{PAGE_LABEL[page]}</strong>
      </div>

      <div className="topbar-actions">
        {bootstrap.projects.length > 0 && (
          <select
            className="project-select"
            value={bootstrap.activeProjectId ?? ""}
            onChange={(event) => onSelectProject(event.target.value)}
            aria-label="Active project"
          >
            {bootstrap.projects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        )}
        {scanning ? (
          <Spinner label={progress?.message || "Scanning"} />
        ) : (
          <Button
            size="sm"
            icon={<ScanLine size={14} />}
            onClick={onScan}
            disabled={!project || busy !== null}
          >
            Scan
          </Button>
        )}
        <Button
          size="sm"
          variant="primary"
          icon={<ExternalLink size={14} />}
          onClick={onOpenVSCode}
          disabled={!project || !bootstrap.vscode.found || busy !== null}
          title={
            bootstrap.vscode.found
              ? "Open this project in VS Code"
              : "VS Code was not detected"
          }
        >
          Open in VS Code
        </Button>
        <button
          className="avatar-button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          title="Settings"
        >
          <Settings size={15} />
        </button>
      </div>
    </header>
  );
}

export function PageHead({
  eyebrow,
  title,
  detail,
  actions,
}: {
  eyebrow: string;
  title: string;
  detail?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {detail && <p className="page-detail">{detail}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}
