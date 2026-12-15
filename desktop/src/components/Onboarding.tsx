import {
  ArrowRight,
  Check,
  Code2,
  ExternalLink,
  FolderGit2,
  FolderOpen,
  Laptop,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import type { Bootstrap } from "../../shared/types";
import { shorten, unconnectedWorkspaces } from "../format";
import { BrandMark } from "./Shell";

export function Onboarding({
  bootstrap,
  busy,
  onChoose,
  onAddWorkspace,
  onDetect,
  onLocate,
  onOpenExternal,
}: {
  bootstrap: Bootstrap;
  busy: string | null;
  onChoose: () => void;
  onAddWorkspace: (folder: string) => void;
  onDetect: () => void;
  onLocate: () => void;
  onOpenExternal: (url: string) => void;
}) {
  const workspaces = unconnectedWorkspaces(
    bootstrap.projects,
    bootstrap.vscodeStatus.workspaces,
  );

  return (
    <div className="onboarding">
      <div className="onboarding-top">
        <div className="brand">
          <BrandMark />
          <span className="brand-name">Codle</span>
          <span className="brand-pill">desktop</span>
        </div>
        <span className="onboarding-build">First run</span>
      </div>

      <div className="onboarding-hero">
        <p className="eyebrow">Local coding intelligence</p>
        <h1>
          Your project, <em>understood.</em>
        </h1>
        <p className="onboarding-lede">
          Codle runs on this computer, connects to the folders you choose, and works
          alongside VS Code. No extension is required, and no project is uploaded.
        </p>
      </div>

      <div className="onboarding-steps">
        <section className={`onboard-step ${bootstrap.vscode.found ? "is-done" : ""}`}>
          <span className="step-number">{bootstrap.vscode.found ? <Check size={15} /> : "1"}</span>
          <div className="step-body">
            <div className="step-head">
              <div>
                <p className="eyebrow">Editor</p>
                <h2>Find VS Code</h2>
              </div>
              <Laptop size={18} />
            </div>
            <p>
              {bootstrap.vscode.found
                ? `${bootstrap.vscode.label} ${bootstrap.vscode.version ?? ""} at ${shorten(bootstrap.vscode.path ?? "", 50)}`
                : "Codle checks PATH and the standard install folders. You can also locate the executable yourself."}
            </p>
            <div className="step-actions">
              {!bootstrap.vscode.found ? (
                <>
                  <button className="text-link" onClick={onDetect}>
                    Detect again
                  </button>
                  <button className="text-link" onClick={onLocate}>
                    Locate executable
                  </button>
                  <button
                    className="text-link"
                    onClick={() => onOpenExternal("https://code.visualstudio.com/download")}
                  >
                    Install VS Code <ExternalLink size={12} />
                  </button>
                </>
              ) : (
                <span className="step-ok">
                  <Check size={13} /> Ready to open files at a line
                </span>
              )}
            </div>
          </div>
        </section>

        <section className="onboard-step">
          <span className="step-number">2</span>
          <div className="step-body">
            <div className="step-head">
              <div>
                <p className="eyebrow">Permission</p>
                <h2>Choose a project folder</h2>
              </div>
              <FolderGit2 size={18} />
            </div>
            <p>
              Codle scans only the folder you add. It can read project files and prepare
              changes, but it never writes without a diff and your approval.
            </p>
            <div className="step-actions">
              <button className="onboard-button" onClick={onChoose} disabled={busy !== null}>
                <FolderOpen size={15} />
                Choose folder
                <ArrowRight size={14} />
              </button>
            </div>
            {workspaces.length > 0 && (
              <div className="onboard-workspaces">
                <p className="eyebrow">Open in VS Code</p>
                {workspaces.slice(0, 3).map((workspace) => (
                  <div key={workspace.folder} className="onboard-workspace">
                    <div>
                      <strong>{workspace.title || workspace.folder.split(/[\\/]/).pop()}</strong>
                      <span>{shorten(workspace.folder, 56)}</span>
                    </div>
                    <button onClick={() => onAddWorkspace(workspace.folder)}>Connect</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="onboard-step">
          <span className="step-number">3</span>
          <div className="step-body">
            <div className="step-head">
              <div>
                <p className="eyebrow">Intelligence</p>
                <h2>See the real state of the code</h2>
              </div>
              <Sparkles size={18} />
            </div>
            <p>
              Codle builds a project index, runs compiler and rule checks, and shows each
              problem with its file, line, explanation, confidence and a safe next step.
            </p>
            <div className="onboard-features">
              <span>
                <Code2 size={13} /> TypeScript, JavaScript, Python, HTML, CSS
              </span>
              <span>
                <ShieldCheck size={13} /> Backups, diffs and rollback
              </span>
            </div>
          </div>
        </section>
      </div>

      <div className="onboarding-foot">
        <span>
          <ShieldCheck size={13} /> Files stay local unless you send a specific file to a
          cloud AI provider.
        </span>
        <span className="onboarding-core">
          Core: {bootstrap.core.state}
          {bootstrap.core.error ? ` — ${bootstrap.core.error}` : ""}
        </span>
      </div>
    </div>
  );
}
