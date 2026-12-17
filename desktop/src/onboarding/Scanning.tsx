import type { ScanProgress } from "@codle/core";
import { cx, fileBadge, IconFolder } from "../ui";

type Target = {
  target: "file" | "folder";
  name: string;
  detail: string;
  language?: string;
};

type Props = {
  target: Target;
  progress: ScanProgress;
  onCancel?: () => void;
};

export function Scanning({ target, progress, onCancel }: Props) {
  const isFolder = target.target === "folder";
  const percent = isFolder && progress.total > 0 ? Math.min(100, Math.round((progress.scanned / progress.total) * 100)) : 0;

  return (
    <section className="scanning" aria-live="polite" aria-busy="true">
      <div className="scanning-inner">
        <div className="scanning-file">
          {isFolder ? (
            <span className="file-tile file-tile-folder">
              <IconFolder size={20} />
            </span>
          ) : (
            <span className="file-tile">
              <b>{fileBadge(target.language || "")}</b>
            </span>
          )}
          <div className="scanning-file-text">
            <strong>{target.name}</strong>
            <span>{target.detail}</span>
          </div>
        </div>

        <div
          className={cx("scan-bar", isFolder ? "scan-bar-determinate" : "scan-bar-indeterminate")}
          role="progressbar"
          aria-label={isFolder ? "Folder scan progress" : "File check progress"}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={isFolder ? percent : undefined}
        >
          <span style={isFolder ? { width: `${percent}%` } : undefined} />
        </div>

        <div className="scanning-meta">
          <span>
            {isFolder
              ? progress.total > 0
                ? `Checking ${progress.scanned} of ${progress.total} files…`
                : "Reading the folder…"
              : "Running Codle's rules on this computer…"}
          </span>
          {isFolder && onCancel ? (
            <button type="button" className="link-btn" onClick={onCancel}>
              Cancel
            </button>
          ) : null}
        </div>

        <p className="scanning-hint">Your code stays on this computer.</p>
      </div>
    </section>
  );
}
