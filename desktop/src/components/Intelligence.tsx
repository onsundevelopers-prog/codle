import {
  Boxes,
  ExternalLink,
  FileCode2,
  GitBranch,
  Import,
  Layers,
  Network,
  ScanLine,
} from "lucide-react";

import type { Bootstrap } from "../../shared/types";
import { relativeTime } from "../format";
import { Button, Card, EmptyState } from "../ui";
import { PageHead } from "./Shell";

export function Intelligence({
  bootstrap,
  busy,
  onScan,
  onOpenVSCode,
}: {
  bootstrap: Bootstrap;
  busy: string | null;
  onScan: () => void;
  onOpenVSCode: () => void;
}) {
  const project = bootstrap.projects.find((item) => item.id === bootstrap.activeProjectId);
  const data = bootstrap.intelligence;
  if (!project) {
    return (
      <div className="page">
        <PageHead eyebrow="Project index" title="Code Intelligence" />
        <EmptyState
          icon={<Network size={24} />}
          title="Connect a project"
          detail="Codle needs an authorized folder before it can build a project index."
        />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="page">
        <PageHead eyebrow="Project index" title="Code Intelligence" detail={project.name} />
        <EmptyState
          icon={<ScanLine size={24} />}
          title="No index yet"
          detail="Run a scan to map languages, frameworks, dependencies and imports."
          action={
            <Button variant="primary" onClick={onScan} loading={busy === "scan"}>
              Scan project
            </Button>
          }
        />
      </div>
    );
  }

  const localImports = data.imports.filter((edge) => !edge.external).slice(0, 40);
  const external = [...new Set(data.imports.filter((edge) => edge.external).map((edge) => edge.to))];
  const topFiles = data.sourceFiles.slice(0, 18);

  return (
    <div className="page">
      <PageHead
        eyebrow="Project index"
        title="Code Intelligence"
        detail={`${data.name} · indexed ${relativeTime(data.scannedAt)}${data.truncated ? " · file limit reached" : ""}`}
        actions={
          <>
            <Button icon={<ScanLine size={15} />} onClick={onScan} loading={busy === "scan"}>
              Rescan
            </Button>
            <Button
              variant="primary"
              icon={<ExternalLink size={15} />}
              onClick={onOpenVSCode}
              disabled={!bootstrap.vscode.found}
            >
              Open project
            </Button>
          </>
        }
      />

      <div className="stat-grid">
        <Card className="stat-card">
          <FileCode2 size={17} />
          <strong>{data.sourceFileCount}</strong>
          <span>source files</span>
        </Card>
        <Card className="stat-card">
          <Layers size={17} />
          <strong>{data.fileCount}</strong>
          <span>total files</span>
        </Card>
        <Card className="stat-card">
          <Boxes size={17} />
          <strong>{data.dependencies.length + data.devDependencies.length}</strong>
          <span>dependencies</span>
        </Card>
        <Card className="stat-card">
          <GitBranch size={17} />
          <strong>{data.gitBranch || "No Git"}</strong>
          <span>{data.hasGit ? "current branch" : "repository not found"}</span>
        </Card>
      </div>

      <div className="split-grid">
        <Card title="Languages" eyebrow="Detected by extension">
          <div className="language-bars language-bars--large">
            {data.languages.map((language) => (
              <div key={language.name} className="language-row">
                <span>{language.name}</span>
                <div className="language-track">
                  <i style={{ width: `${Math.max(3, language.percent)}%` }} />
                </div>
                <small>{language.percent}%</small>
              </div>
            ))}
          </div>
          <div className="chip-row chip-row--top">
            {data.frameworks.length ? (
              data.frameworks.map((framework) => (
                <span key={framework} className="chip">
                  {framework}
                </span>
              ))
            ) : (
              <span className="muted">No framework signature found.</span>
            )}
          </div>
        </Card>

        <Card title="Entry points" eyebrow="Likely starting files">
          {data.entryPoints.length ? (
            <ul className="code-list">
              {data.entryPoints.map((entry) => (
                <li key={entry}>
                  <FileCode2 size={14} />
                  <code>{entry}</code>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No entry point detected from package.json or common layouts.</p>
          )}
          <div className="intelligence-meta">
            <span>Package manager</span>
            <strong>{data.packageManager}</strong>
          </div>
          {Object.keys(data.scripts).length > 0 && (
            <div className="script-list">
              {Object.entries(data.scripts).slice(0, 8).map(([name, command]) => (
                <div key={name}>
                  <code>{name}</code>
                  <span title={command}>{command}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="split-grid">
        <Card title="Dependency graph" eyebrow="Relative imports">
          {localImports.length === 0 ? (
            <p className="muted">No relative imports were found in the indexed files.</p>
          ) : (
            <div className="import-list">
              {localImports.map((edge, index) => (
                <div key={`${edge.from}-${edge.to}-${index}`} className="import-row">
                  <code>{edge.from}</code>
                  <Import size={12} />
                  <code>{edge.to}</code>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Packages" eyebrow="Imported and declared">
          <p className="meta-label">Imported external packages</p>
          <div className="chip-row">
            {external.slice(0, 24).map((name) => (
              <span key={name} className="chip chip--mono">
                {name}
              </span>
            ))}
            {external.length === 0 && <span className="muted">No external imports found.</span>}
          </div>

          <p className="meta-label">Declared dependencies</p>
          <div className="dependency-columns">
            <ul className="code-list code-list--compact">
              {data.dependencies.slice(0, 18).map((name) => (
                <li key={name}>
                  <code>{name}</code>
                </li>
              ))}
            </ul>
            <ul className="code-list code-list--compact">
              {data.devDependencies.slice(0, 18).map((name) => (
                <li key={name}>
                  <code>{name}</code>
                </li>
              ))}
            </ul>
          </div>

          {data.unusedDependencies.length > 0 && (
            <>
              <p className="meta-label meta-label--warn">Possibly unused</p>
              <p className="fine">
                Declared but not found in indexed source imports or text. This is a hint,
                not a confirmed error; a package may be used by a tool or config file.
              </p>
              <div className="chip-row">
                {data.unusedDependencies.slice(0, 16).map((name) => (
                  <span key={name} className="chip chip--warn">
                    {name}
                  </span>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>

      <div className="split-grid">
        <Card title="Indexed source files" eyebrow="First 18 files">
          <ul className="code-list code-list--compact">
            {topFiles.map((file) => (
              <li key={file.path}>
                <FileCode2 size={13} />
                <code>{file.path}</code>
                <span className="file-lang">{file.language}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="README" eyebrow="Project context">
          {data.readmeExcerpt ? (
            <pre className="readme-excerpt">{data.readmeExcerpt}</pre>
          ) : (
            <p className="muted">No README found at the project root.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
