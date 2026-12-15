export function DiffView({ diff }: { diff: string }) {
  const lines = diff.split("\n");
  const shown = lines.slice(0, 1800);
  return (
    <div className="diff">
      <pre>
        {shown.map((line, index) => {
          let kind = "context";
          if (line.startsWith("+++") || line.startsWith("---")) kind = "header";
          else if (line.startsWith("@@")) kind = "hunk";
          else if (line.startsWith("+")) kind = "add";
          else if (line.startsWith("-")) kind = "del";
          return (
            <div key={index} className={`diff-line diff-line--${kind}`}>
              <span className="diff-gutter">{index + 1}</span>
              <code>{line || " "}</code>
            </div>
          );
        })}
        {lines.length > shown.length && (
          <div className="diff-line diff-line--more">
            Diff truncated after {shown.length} lines. Apply or reject this change in the app.
          </div>
        )}
      </pre>
    </div>
  );
}
