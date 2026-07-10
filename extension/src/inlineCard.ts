import * as vscode from "vscode";
import { Severity, StoredIssue } from "./types";

// FontAwesome Free solid icons, inlined as SVG paths
const FA = {
  check:
    '<svg viewBox="0 0 448 512" width="12" height="12" fill="currentColor"><path d="M438.6 105.4c12.5 12.5 12.5 32.8 0 45.3l-256 256c-12.5 12.5-32.8 12.5-45.3 0l-128-128c-12.5-12.5-12.5-32.8 0-45.3s32.8-12.5 45.3 0L160 338.7 393.4 105.4c12.5-12.5 32.8-12.5 45.3 0z"/></svg>',
  xmark:
    '<svg viewBox="0 0 384 512" width="12" height="12" fill="currentColor"><path d="M342.6 150.6c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L192 210.7 86.6 105.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3L146.7 256 41.4 361.4c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L192 301.3 297.4 406.6c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3L237.3 256 342.6 150.6z"/></svg>',
  circleInfo:
    '<svg viewBox="0 0 512 512" width="12" height="12" fill="currentColor"><path d="M256 512A256 256 0 1 0 256 0a256 256 0 1 0 0 512zM216 336h24V272H216c-13.3 0-24-10.7-24-24s10.7-24 24-24h48c13.3 0 24 10.7 24 24v88h8c13.3 0 24 10.7 24 24s-10.7 24-24 24H216c-13.3 0-24-10.7-24-24s10.7-24 24-24zm40-208a32 32 0 1 1 0 64 32 32 0 1 1 0-64z"/></svg>',
  route:
    '<svg viewBox="0 0 512 512" width="11" height="11" fill="currentColor"><path d="M512 96c0 50.2-59.1 125.1-84.6 155c-3.8 4.4-9.4 6.1-14.5 5H320c-17.7 0-32 14.3-32 32s14.3 32 32 32h96c53 0 96 43 96 96s-43 96-96 96H139.6c8.7-9.9 19.3-22.6 30-36.8c6.3-8.4 12.8-17.6 19-27.2H416c17.7 0 32-14.3 32-32s-14.3-32-32-32H320c-53 0-96-43-96-96s43-96 96-96h39.8c-21-31.5-39.8-67.7-39.8-96c0-53 43-96 96-96s96 43 96 96zM117.1 489.1c-3.8 4.3-7.2 8.1-10.1 11.3l-1.8 2-.2-.2c-6 4.6-14.6 4-20-1.8C59.8 473 0 403.5 0 352c0-53 43-96 96-96s96 43 96 96c0 30-20.5 67.3-40.2 97.4c-10.8 16.5-22.5 31.9-32.7 44.8c-.7 .9-1.4 1.7-2 2.5v-7.6zM128 352a32 32 0 1 0 -64 0 32 32 0 1 0 64 0zm288-224a32 32 0 1 0 0-64 32 32 0 1 0 0 64z"/></svg>',
  angleUp:
    '<svg viewBox="0 0 448 512" width="11" height="11" fill="currentColor"><path d="M201.4 137.4c12.5-12.5 32.8-12.5 45.3 0l160 160c12.5 12.5 12.5 32.8 0 45.3s-32.8 12.5-45.3 0L224 205.3 86.6 342.6c-12.5 12.5-32.8 12.5-45.3 0s-12.5-32.8 0-45.3l160-160z"/></svg>',
};

const SEVERITY_ACCENT: Record<Severity, string> = {
  critical: "#ef4444",
  warning: "#f59e0b",
  suggestion: "#eab308",
  opportunity: "#10b981",
  vibe: "#8b5cf6",
};

const RAINBOW =
  "linear-gradient(180deg, #ef4444, #f59e0b, #eab308, #10b981, #3b82f6, #8b5cf6, #ef4444)";

const SEVERITY_LABEL: Record<Severity, string> = {
  critical: "Critical",
  warning: "Warning",
  suggestion: "Suggestion",
  opportunity: "Opportunity",
  vibe: "Vibe Coded",
};

interface EditorInset {
  webview: vscode.Webview;
  dispose(): void;
  onDidDispose(listener: () => void): vscode.Disposable;
}

export class InlineCard {
  private inset: EditorInset | undefined;

  static isSupported(): boolean {
    return typeof (vscode.window as never as Record<string, unknown>)[
      "createWebviewTextEditorInset"
    ] === "function";
  }

  /** Shows the card below the issue's line. Returns false if insets are unavailable. */
  show(
    editor: vscode.TextEditor,
    issue: StoredIssue,
    range: vscode.Range,
    expanded = false
  ): boolean {
    this.dispose();

    const create = (vscode.window as never as {
      createWebviewTextEditorInset?: (
        editor: vscode.TextEditor,
        line: number,
        height: number,
        options?: vscode.WebviewOptions
      ) => EditorInset;
    }).createWebviewTextEditorInset;

    if (!create) {
      return false;
    }

    const hasFix = issue.fix_code !== null && issue.fix_code !== undefined;
    const stepCount = issue.action_steps?.length ?? 0;
    const height = expanded ? Math.min(11 + stepCount * 2 + (hasFix ? 1 : 0), 22) : hasFix ? 9 : 8;

    this.inset = create.call(vscode.window, editor, range.end.line, height, {
      enableScripts: true,
    });

    this.inset.onDidDispose(() => {
      this.inset = undefined;
    });

    this.inset.webview.onDidReceiveMessage((msg: { type: string; id: string }) => {
      switch (msg.type) {
        case "accept":
          vscode.commands.executeCommand("codle.applyFix", msg.id);
          this.dispose();
          break;
        case "decline":
          vscode.commands.executeCommand("codle.dismiss", msg.id);
          this.dispose();
          break;
        case "explain":
          this.show(editor, issue, range, true);
          break;
        case "collapse":
          this.show(editor, issue, range, false);
          break;
        case "close":
          this.dispose();
          break;
      }
    });

    this.inset.webview.html = this.renderHtml(issue, expanded);
    return true;
  }

  dispose(): void {
    this.inset?.dispose();
    this.inset = undefined;
  }

  private renderHtml(issue: StoredIssue, expanded: boolean): string {
    const isVibe = issue.severity === "vibe";
    const accent = SEVERITY_ACCENT[issue.severity];
    const accentStrip = isVibe ? RAINBOW : accent;
    const hasFix = issue.fix_code !== null && issue.fix_code !== undefined;
    const newCode = (issue.fix_code ?? "").trim();

    const diff = hasFix
      ? `<div class="diff">
           <code class="old">${escapeHtml(issue.originalText.trim())}</code>
           <code class="new">${newCode ? escapeHtml(newCode) : "&mdash; remove"}</code>
         </div>`
      : "";

    // Typewriter target: collapsed shows the message; expanded shows the explanation
    const typedText = expanded ? issue.explanation : issue.message;

    const steps = (issue.action_steps ?? [])
      .map(
        (step, index) =>
          `<li style="animation-delay: ${600 + index * 350}ms"><span class="step-n">${index + 1}</span>${escapeHtml(step)}</li>`
      )
      .join("");

    const expandedSection = expanded
      ? `<div class="expand">
           ${
             issue.impact
               ? `<div class="label">Impact</div><p class="impact">${escapeHtml(issue.impact)}</p>`
               : ""
           }
           ${
             steps
               ? `<div class="label">${FA.route}<span>Best path &middot; A*</span></div>
                  <ol class="steps">${steps}</ol>`
               : ""
           }
         </div>`
      : "";

    const acceptBtn = hasFix
      ? `<button class="btn btn-primary" onclick="send('accept')">${FA.check}<span>Accept</span></button>`
      : "";

    const explainBtn = expanded
      ? `<button class="btn btn-outline" onclick="send('collapse')">${FA.angleUp}<span>Collapse</span></button>`
      : `<button class="btn btn-outline" onclick="send('explain')">${FA.circleInfo}<span>Explain</span></button>`;

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --card: #18181b;
    --border: #27272a;
    --foreground: #fafafa;
    --muted-foreground: #a1a1aa;
    --primary: #fafafa;
    --primary-foreground: #18181b;
    --radius: 6px;
    --accent: ${accent};
  }
  body {
    font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
    background: transparent;
    padding: 4px 0 4px 20px;
  }
  .card {
    position: relative;
    max-width: 520px;
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    overflow: hidden;
  }
  .accent-strip {
    position: absolute;
    left: 0; top: 0; bottom: 0;
    width: 2px;
    background: ${accentStrip};
    ${isVibe ? "background-size: 100% 600%; animation: rainbow-flow 3s linear infinite;" : ""}
  }
  @keyframes rainbow-flow {
    0% { background-position: 0 0%; }
    100% { background-position: 0 600%; }
  }
  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px 8px 14px;
  }
  .sev {
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--accent);
    white-space: nowrap;
  }
  .title {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--foreground);
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .icon-btn {
    background: transparent;
    border: none;
    color: var(--muted-foreground);
    cursor: pointer;
    padding: 2px;
    display: inline-flex;
  }
  .icon-btn:hover { color: var(--foreground); }
  .diff { padding: 0 12px 8px 14px; }
  .diff code {
    font-family: var(--vscode-editor-font-family, Consolas, monospace);
    font-size: 12px;
    line-height: 1.6;
    display: block;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .old { color: #f87171; text-decoration: line-through; text-decoration-thickness: 1.5px; }
  .new { color: #34d399; }
  .tw {
    font-size: 12px;
    line-height: 1.55;
    color: var(--muted-foreground);
    padding: 0 12px 10px 14px;
    min-height: 18px;
  }
  .tw .caret {
    display: inline-block;
    width: 6px;
    height: 12px;
    background: var(--muted-foreground);
    margin-left: 2px;
    animation: blink 0.8s step-start infinite;
    vertical-align: text-bottom;
  }
  @keyframes blink { 50% { opacity: 0; } }
  .expand { padding: 0 12px 8px 14px; }
  .label {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--muted-foreground);
    margin: 8px 0 5px;
  }
  .impact { font-size: 12px; line-height: 1.5; color: var(--foreground); }
  .steps { list-style: none; }
  .steps li {
    display: flex;
    align-items: baseline;
    gap: 8px;
    font-size: 12px;
    line-height: 1.7;
    color: var(--foreground);
    opacity: 0;
    animation: rise 0.3s ease forwards;
  }
  @keyframes rise { to { opacity: 1; } }
  .step-n {
    font-family: Consolas, monospace;
    font-size: 10.5px;
    color: var(--accent);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 0 5px;
    flex-shrink: 0;
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px 12px 14px;
    border-top: 1px solid var(--border);
  }
  .btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-family: inherit;
    font-size: 12px;
    font-weight: 500;
    border-radius: var(--radius);
    padding: 5px 12px;
    cursor: pointer;
    border: 1px solid transparent;
  }
  .btn-primary { background: var(--primary); color: var(--primary-foreground); }
  .btn-primary:hover { background: #e4e4e7; }
  .btn-outline { background: transparent; border-color: var(--border); color: var(--foreground); }
  .btn-outline:hover { background: #27272a; }
  .btn-ghost { background: transparent; color: var(--muted-foreground); }
  .btn-ghost:hover { color: var(--foreground); }
</style>
</head>
<body>
  <div class="card">
    <div class="accent-strip"></div>
    <div class="head">
      <span class="sev">${SEVERITY_LABEL[issue.severity]}</span>
      <span class="title">${escapeHtml(issue.title)}</span>
      <button class="icon-btn" onclick="send('close')" title="Close">${FA.xmark}</button>
    </div>
    ${diff}
    <div class="tw" id="tw"><span class="caret"></span></div>
    ${expandedSection}
    <div class="actions">
      ${acceptBtn}
      ${explainBtn}
      <button class="btn btn-ghost" onclick="send('decline')">${FA.xmark}<span>Decline</span></button>
    </div>
  </div>
  <script>
    const vscode = acquireVsCodeApi();
    function send(type) {
      vscode.postMessage({ type, id: ${JSON.stringify(issue.id)} });
    }

    // Typewriter effect
    const fullText = ${JSON.stringify(typedText)};
    const el = document.getElementById("tw");
    let i = 0;
    function type() {
      i++;
      el.innerHTML = escapeText(fullText.slice(0, i)) +
        (i < fullText.length ? '<span class="caret"></span>' : "");
      if (i < fullText.length) {
        setTimeout(type, 14);
      }
    }
    function escapeText(t) {
      return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
    setTimeout(type, 150);
  </script>
</body>
</html>`;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
