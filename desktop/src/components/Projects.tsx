import {
  ExternalLink,
  FolderGit2,
  FolderOpen,
  Plus,
  RefreshCw,
  ScanLine,
  Trash2,
} from "lucide-react";

import type { Bootstrap, ProjectRecord } from "../../shared/types";
import { relativeTime, shorten, unconnectedWorkspaces } from "../format";
import { Button, Card, EmptyState, Toggle } from "../ui";
import { PageHead } from "./Shell";

export function Projects({
  bootstrap,
  busy,
  onChoose,
  onAddWorkspace,
  onSelect,
  onScan,
  onRemove,
  onSetMonitor,
  onOpenVSCode,
  onDetect,
}: {
  bootstrap: Bootstrap;
  busy: string | null;
  onChoose: () => void;
  onAddWorkspace: (folder: string) => void;
  onSelect: (id: string) => void;
  onScan: (project: ProjectRecord) => void;
  onRemove: (project: ProjectRecord) => void;
  onSetMonitor: (project: ProjectRecord, monitor: boolean) => void;
  onOpenVSCode: (project: ProjectRecord) => void;
  onDetect: () => void;
}) {
  const workspaces = unconnectedWorkspaces(
    bootstrap.projects,
    bootstrap.vscodeStatus.workspaces,
  );

  return (
    <div className="page">
      <PageHead
        eyebrow="Authorized folders"
        title="Projects"
        detail="Codle reads and writes only inside the folders you add here."
        actions={
          bootstrap.projects.length > 0 ? (
            <Button
              variant="primary"
              icon={<Plus size={15} />}
              onClick={onChoose}
              loading={busy === "add"}
            >
              Add project
            </Button>
          ) : undefined
        }
      />

      {bootstrap.projects.length === 0 ? (
        <EmptyState
          icon={<FolderGit2 size={24} />}
          title="No connected projects"
          detail="Choose a folder to scan. You can remove access at any time."
          action={
            <Button variant="primary" onClick={onChoose}>
              Choose a project folder
            </Button>
          }
        />
      ) : (
        <div className="project-grid">
          {bootstrap.projects.map((project) => {
            const active = project.id === bootstrap.activeProjectId;
            const intelligence =
              active ? bootstrap.intelligence : null;
            return (
              <Card key={project.id} className={`project-card ${active ? "is-active" : ""}`}>
                <div className="project-card-head">
                  <span className="project-icon">
                    <FolderOpen size={18} />
                  </span>
                  <div className="project-title">
                    <h2>{project.name}</h2>
                    <p title={project.root}>{shorten(project.root, 54)}</p>
                  </div>
                  {active && <span className="active-pill">Active</span>}
                </div>

                <div className="project-meta">
                  <span>Last scan {relativeTime(project.lastScanAt)}</span>
                  {intelligence && (
                    <span>
                      {intelligence.sourceFileCount} source files ·{" "}
                      {intelligence.frameworks.slice(0, 2).join(", ") || "Unknown stack"}
                    </span>
                  )}
                </div>

                <Toggle
                  checked={project.monitor}
                  onChange={(next) => onSetMonitor(project, next)}
                  label="Monitor this folder"
                  detail="Re-check changed code while Codle is running."
                />

                <div className="project-actions">
                  <Button
                    size="sm"
                    variant={active ? "ghost" : "secondary"}
                    onClick={() => onSelect(project.id)}
                    disabled={active}
                  >
                    {active ? "Current project" : "Make active"}
                  </Button>
                  <Button
                    size="sm"
                    icon={<ScanLine size={13} />}
                    onClick={() => onScan(project)}
                    loading={busy === `scan:${project.id}`}
                  >
                    Scan
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<ExternalLink size={13} />}
                    onClick={() => onOpenVSCode(project)}
                    disabled={!bootstrap.vscode.found}
                  >
                    VS Code
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    icon={<Trash2 size={13} />}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Remove ${project.name}? This revokes Codle's access to the folder. Files are not deleted.`,
                        )
                      ) {
                        onRemove(project);
                      }
                    }}
                  >
                    Remove
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <div className="split-grid">
        <Card
          title="VS Code integration"
          eyebrow="Extension-free"
          action={
            <Button size="sm" variant="ghost" icon={<RefreshCw size={13} />} onClick={onDetect}>
              Detect again
            </Button>
          }
        >
          <div className="integration-row">
            <span className={`status-orb ${bootstrap.vscode.found ? "is-ok" : "is-warn"}`}>
              <ExternalLink size={16} />
            </span>
            <div>
              <strong>
                {bootstrap.vscode.found
                  ? `${bootstrap.vscode.label} ${bootstrap.vscode.version ?? ""}`
                  : "Visual Studio Code not detected"}
              </strong>
              <p title={bootstrap.vscode.path ?? undefined}>
                {bootstrap.vscode.path || bootstrap.vscode.error}
              </p>
            </div>
          </div>
          <p className="fine">
            Codle opens files at a line with the supported <code>code --goto</code> command.
            VS Code does not expose its Problems panel, cursor or editor buffer to a
            separate app without an extension, so Codle shows diagnostics in this window
            instead.
          </p>
        </Card>

        <Card title="Open VS Code workspaces" eyebrow="Detected with code --status">
          {workspaces.length === 0 ? (
            <p className="muted">
              {bootstrap.vscode.found
                ? "No unconnected workspaces detected. Open a folder in VS Code, then refresh detection."
                : "Detect VS Code first to list open workspaces."}
            </p>
          ) : (
            <div className="workspace-list">
              {workspaces.map((workspace) => (
                <div key={workspace.folder} className="workspace-row">
                  <div>
                    <strong>{workspace.title || workspace.folder.split(/[\\/]/).pop()}</strong>
                    <p title={workspace.folder}>{shorten(workspace.folder, 62)}</p>
                  </div>
                  <Button size="sm" onClick={() => onAddWorkspace(workspace.folder)}>
                    Connect
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
