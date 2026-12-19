import { COLOR_SWATCHES } from "@/pages/workspace/helpers";

export function Swatches({
  value,
  onChange,
  label,
}: {
  value?: string | null;
  onChange: (color: string | null) => void;
  label: string;
}) {
  return (
    <div className="wpc-swatches" role="group" aria-label={label}>
      <button
        type="button"
        className={`wpc-swatch wpc-swatch--none${!value ? " is-active" : ""}`}
        onClick={() => onChange(null)}
        aria-label={`${label}: no color`}
        title="No color"
      />
      {COLOR_SWATCHES.map((color) => (
        <button
          key={color}
          type="button"
          className={`wpc-swatch${value === color ? " is-active" : ""}`}
          style={{ background: color }}
          onClick={() => onChange(color)}
          aria-label={`${label}: ${color}`}
          title={color}
        />
      ))}
    </div>
  );
}

export function SyncLegend() {
  const rows: { tone: string; label: string; text: string }[] = [
    { tone: "muted", label: "In sync", text: "Matches scanned code." },
    { tone: "accent", label: "Visual only", text: "Your map edits. No code change." },
    { tone: "info", label: "Proposal open / Diff ready", text: "A proposal or diff waits for review." },
    { tone: "ok", label: "Implemented", text: "Applied. Codle checked the written files." },
    { tone: "warn", label: "Out of sync", text: "Code changed or the file is missing." },
  ];
  return (
    <ul className="wpc-legend">
      {rows.map((row) => (
        <li key={row.label}>
          <span className={`wpc-dot wpc-dot--${row.tone}`} aria-hidden="true" />
          <span>
            <strong>{row.label}</strong> — {row.text}
          </span>
        </li>
      ))}
    </ul>
  );
}
