import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Filter,
  RefreshCw,
  ScanLine,
  Search,
  TriangleAlert,
  Wand2,
} from "lucide-react";

import type { Bootstrap, Diagnostic, Severity } from "../../shared/types";
import {
  confidenceLabel,
  fileName,
  relativeTime,
  severityCounts,
  sourceLabel,
} from "../format";
import {
  Button,
  Card,
  ConfidenceBadge,
  EmptyState,
  SeverityBadge,
  SourceBadge,
} from "../ui";
import { PageHead } from "./Shell";

type FilterValue = "all" | Severity;

export function Diagnostics({
  bootstrap,
  busy,
  onRefresh,
  onOpen,
  onPrepare,
}: {
  bootstrap: Bootstrap;
  busy: string | null;
  onRefresh: () => void;
  onOpen: (diagnostic: Diagnostic) => void;
  onPrepare: (diagnostic: Diagnostic) => void;
}) {
  const [filter, setFilter] = useState<FilterValue>("all");
  const [source, setSource] = useState("all");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const project = bootstrap.projects.find((item) => item.id === bootstrap.activeProjectId);
  const counts = severityCounts(bootstrap.diagnostics);
  const sources = useMemo(
    () => [...new Set(bootstrap.diagnostics.map((item) => item.source))],
    [bootstrap.diagnostics],
  );
  const filtered = bootstrap.diagnostics.filter((item) => {
    if (filter !== "all" && item.severity !== filter) return false;
    if (source !== "all" && item.source !== source) return false;
    if (query.trim()) {
      const needle = query.toLowerCase();
      if (
        !item.title.toLowerCase().includes(needle) &&
        !item.message.toLowerCase().includes(needle) &&
        !item.file.toLowerCase().includes(needle)
      ) {
        return false;
      }
    }
    return true;
  });

  return (
    <div className="page">
      <PageHead
        eyebrow="Compiler, parser and rule checks"
        title="Diagnostics"
        detail={
          project
            ? `${bootstrap.diagnostics.length} current findings${bootstrap.lastAnalysisAt ? ` · checked ${relativeTime(bootstrap.lastAnalysisAt)}` : ""}`
            : "Connect a project to start checking code."
        }
        actions={
          <Button
            icon={<RefreshCw size={15} />}
            onClick={onRefresh}
            loading={busy === "scan"}
            disabled={!project}
          >
            Re-check
          </Button>
        }
      />

      {bootstrap.notes.length > 0 && (
        <div className="notes">
          {bootstrap.notes.map((note) => (
            <span key={note} className="note-chip">
              <TriangleAlert size={12} />
              {note}
            </span>
          ))}
        </div>
      )}

      <div className="diag-toolbar">
        <div className="segmented" role="tablist" aria-label="Severity filter">
          {(
            [
              ["all", "All", bootstrap.diagnostics.length],
              ["critical", "Errors", counts.critical],
              ["warning", "Warnings", counts.warning],
              ["suggestion", "Suggestions", counts.suggestion],
            ] as const
          ).map(([value, label, count]) => (
            <button
              key={value}
              className={filter === value ? "is-active" : ""}
              onClick={() => setFilter(value)}
            >
              {label}
              <span>{count}</span>
            </button>
          ))}
        </div>
        <div className="diag-filters">
          <label className="input-wrap">
            <Search size={14} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search file or message"
              aria-label="Search diagnostics"
            />
          </label>
          <label className="select-wrap">
            <Filter size={14} />
            <select value={source} onChange={(event) => setSource(event.target.value)}>
              <option value="all">All sources</option>
              {sources.map((item) => (
                <option key={item} value={item}>
                  {sourceLabel(item)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {bootstrap.diagnostics.length === 0 ? (
        <Card className="diagnostics-empty">
          <EmptyState
            icon={<ScanLine size={24} />}
            title={project ? "No problems in the current results" : "No project connected"}
            detail={
              project
                ? "Codle checked TypeScript, JavaScript, Python, HTML, CSS and JSON in this folder. Rescan after changing code."
                : "Choose a project folder first. Codle never scans folders you did not authorize."
            }
            action={
              project ? (
                <Button onClick={onRefresh} loading={busy === "scan"} icon={<RefreshCw size={14} />}>
                  Re-check project
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Filter size={22} />}
            title="No matches for this filter"
            detail="Clear the search or choose another severity or source."
            action={
              <Button
                onClick={() => {
                  setFilter("all");
                  setSource("all");
                  setQuery("");
                }}
              >
                Clear filters
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="diagnostic-list">
          {filtered.map((diagnostic) => {
            const isOpen = expanded === diagnostic.id;
            return (
              <div
                key={diagnostic.id}
                className={`diagnostic ${isOpen ? "is-open" : ""}`}
              >
                <button
                  className="diagnostic-summary"
                  onClick={() => setExpanded(isOpen ? null : diagnostic.id)}
                  aria-expanded={isOpen}
                >
                  <span className="diag-chevron">
                    {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  </span>
                  <SeverityBadge severity={diagnostic.severity} />
                  <span className="diag-main">
                    <strong>{diagnostic.title}</strong>
                    <span className="diag-message">{diagnostic.message}</span>
                    <span className="diag-path">
                      {diagnostic.file}:{diagnostic.line}:{diagnostic.column}
                    </span>
                  </span>
                  <span className="diag-tags">
                    <SourceBadge diagnostic={diagnostic} />
                    <ConfidenceBadge confidence={diagnostic.confidence} />
                  </span>
                </button>

                {isOpen && (
                  <div className="diagnostic-detail">
                    <div className="detail-section">
                      <p className="eyebrow">Why this happens</p>
                      <p>{diagnostic.why}</p>
                    </div>
                    <div className="detail-section">
                      <p className="eyebrow">Recommended solution</p>
                      <p>{diagnostic.recommendation}</p>
                    </div>
                    <div className="detail-meta">
                      <span>
                        Confidence: <b>{confidenceLabel(diagnostic.confidence)}</b>
                      </span>
                      <span>
                        Source: <b>{sourceLabel(diagnostic.source)}</b>
                      </span>
                      <span>
                        Location: <b>{fileName(diagnostic.file)}</b>
                      </span>
                    </div>
                    {diagnostic.fixDescription && (
                      <div className="fix-note">
                        <Wand2 size={14} />
                        <span>{diagnostic.fixDescription}</span>
                      </div>
                    )}
                    <div className="diagnostic-actions">
                      <Button
                        icon={<ExternalLink size={14} />}
                        onClick={() => onOpen(diagnostic)}
                        disabled={!bootstrap.vscode.found}
                        title={bootstrap.vscode.found ? "Open this line in VS Code" : "VS Code not found"}
                      >
                        Open at line in VS Code
                      </Button>
                      {diagnostic.fixAvailable ? (
                        <Button
                          variant="primary"
                          icon={<Wand2 size={14} />}
                          onClick={() => onPrepare(diagnostic)}
                          loading={busy === `fix:${diagnostic.id}`}
                        >
                          Prepare fix & diff
                        </Button>
                      ) : (
                        <span className="no-fix">
                          No automatic fix. Use the assistant for a guided change.
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
