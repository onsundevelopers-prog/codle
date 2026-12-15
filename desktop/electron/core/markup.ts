import fs from "node:fs";
import path from "node:path";

import type { Diagnostic } from "../../shared/types";

const VOID = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

interface TagIssue {
  line: number;
  column: number;
  message: string;
  title: string;
}

function lineAt(content: string, index: number): number {
  return content.slice(0, index).split("\n").length;
}

function columnAt(content: string, index: number): number {
  const last = content.lastIndexOf("\n", index - 1);
  return index - last;
}

function htmlIssues(content: string): TagIssue[] {
  const issues: TagIssue[] = [];
  const stack: Array<{ name: string; index: number }> = [];
  let cursor = 0;

  while (cursor < content.length) {
    const open = content.indexOf("<", cursor);
    if (open === -1) break;
    if (content.startsWith("<!--", open)) {
      const end = content.indexOf("-->", open + 4);
      cursor = end === -1 ? content.length : end + 3;
      continue;
    }
    if (content.startsWith("<!", open) || content.startsWith("<?", open)) {
      const end = content.indexOf(">", open);
      cursor = end === -1 ? content.length : end + 1;
      continue;
    }
    const closing = content[open + 1] === "/";
    const nameStart = open + (closing ? 2 : 1);
    if (!/[A-Za-z]/.test(content[nameStart] ?? "")) {
      cursor = open + 1;
      continue;
    }
    let nameEnd = nameStart;
    while (nameEnd < content.length && /[A-Za-z0-9:-]/.test(content[nameEnd])) nameEnd += 1;
    const name = content.slice(nameStart, nameEnd).toLowerCase();
    let end = nameEnd;
    let quote: string | null = null;
    while (end < content.length) {
      const char = content[end];
      if (quote) {
        if (char === quote) quote = null;
      } else if (char === "'" || char === '"') {
        quote = char;
      } else if (char === ">") {
        break;
      }
      end += 1;
    }
    if (end >= content.length) {
      issues.push({
        line: lineAt(content, open),
        column: columnAt(content, open),
        title: "HTML tag is not closed",
        message: `The <${name}> tag has no closing >.`,
      });
      break;
    }
    const selfClosing = content[end - 1] === "/";
    if (closing) {
      const top = stack.pop();
      if (!top || top.name !== name) {
        issues.push({
          line: lineAt(content, open),
          column: columnAt(content, open),
          title: "HTML closing tag does not match",
          message: top
            ? `Found </${name}> but the open tag is <${top.name}>.`
            : `Found </${name}> without an opening tag.`,
        });
        if (top) stack.push(top);
      }
      cursor = end + 1;
      continue;
    }

    if (!selfClosing && !VOID.has(name)) {
      stack.push({ name, index: open });
      if (name === "script" || name === "style") {
        const close = content.toLowerCase().indexOf(`</${name}`, end + 1);
        if (close !== -1) {
          cursor = close;
          continue;
        }
      }
    }
    cursor = end + 1;
  }

  for (const tag of stack.reverse().slice(0, 10)) {
    issues.push({
      line: lineAt(content, tag.index),
      column: columnAt(content, tag.index),
      title: "HTML element has no closing tag",
      message: `The <${tag.name}> element is still open at the end of the file.`,
    });
  }
  return issues;
}

function duplicateIds(content: string): TagIssue[] {
  const seen = new Map<string, number>();
  const issues: TagIssue[] = [];
  for (const match of content.matchAll(/\bid\s*=\s*(?:"([^"]+)"|'([^']+)')/g)) {
    const id = match[1] ?? match[2];
    if (!id) continue;
    const index = match.index ?? 0;
    if (seen.has(id)) {
      issues.push({
        line: lineAt(content, index),
        column: columnAt(content, index),
        title: "Duplicate HTML id",
        message: `The id "${id}" is used more than once; getElementById returns only the first.`,
      });
    } else {
      seen.set(id, index);
    }
  }
  return issues;
}

function cssIssues(content: string): TagIssue[] {
  const issues: TagIssue[] = [];
  const stack: number[] = [];
  let cursor = 0;
  while (cursor < content.length) {
    if (content.startsWith("/*", cursor)) {
      const end = content.indexOf("*/", cursor + 2);
      cursor = end === -1 ? content.length : end + 2;
      continue;
    }
    const char = content[cursor];
    if (char === "'" || char === '"') {
      const quote = char;
      cursor += 1;
      while (cursor < content.length) {
        if (content[cursor] === "\\") cursor += 2;
        else if (content[cursor] === quote) {
          cursor += 1;
          break;
        } else cursor += 1;
      }
      continue;
    }
    if (char === "{") stack.push(cursor);
    else if (char === "}") {
      if (stack.length === 0) {
        issues.push({
          line: lineAt(content, cursor),
          column: columnAt(content, cursor),
          title: "Unexpected CSS closing brace",
          message: "There is a } with no matching {.",
        });
      } else {
        stack.pop();
      }
    }
    cursor += 1;
  }
  for (const position of stack.reverse().slice(0, 10)) {
    issues.push({
      line: lineAt(content, position),
      column: columnAt(content, position),
      title: "CSS block is not closed",
      message: "A { has no matching }.",
    });
  }
  return issues;
}

function jsonIssues(content: string): TagIssue[] {
  try {
    JSON.parse(content);
    return [];
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid JSON";
    const match = message.match(/position\s+(\d+)/i);
    const index = match ? Math.min(Number(match[1]), content.length) : 0;
    return [
      {
        line: lineAt(content, index),
        column: columnAt(content, index),
        title: "Invalid JSON",
        message,
      },
    ];
  }
}

export function analyzeMarkupFiles(
  projectId: string,
  root: string,
  relativeFiles: string[],
): { diagnostics: Diagnostic[]; note: string | null } {
  const diagnostics: Diagnostic[] = [];
  const files = relativeFiles
    .filter((file) => /\.(html?|css|scss|less|json)$/i.test(file))
    .filter((file) => !file.endsWith("package-lock.json"))
    .slice(0, 80);

  for (const file of files) {
    const absolute = path.join(root, file);
    let content = "";
    try {
      content = fs.readFileSync(absolute, "utf8");
    } catch {
      continue;
    }
    const ext = path.extname(file).toLowerCase();
    let issues: TagIssue[] = [];
    let source: Diagnostic["source"] = "markup";
    if (ext === ".html" || ext === ".htm") {
      issues = [...htmlIssues(content), ...duplicateIds(content)];
    } else if (ext === ".css" || ext === ".scss" || ext === ".less") {
      issues = cssIssues(content);
    } else if (ext === ".json") {
      issues = jsonIssues(content);
      source = "json";
    }
    for (const issue of issues.slice(0, 20)) {
      diagnostics.push({
        id: `markup:${file}:${issue.line}:${issue.column}:${issue.title}`,
        projectId,
        file,
        line: issue.line,
        column: issue.column,
        severity: "warning",
        title: issue.title,
        message: issue.message,
        why: issue.message,
        recommendation:
          source === "json"
            ? "Correct the JSON syntax. A trailing comma or a missing quote is the usual cause."
            : "Balance the opening and closing tokens, then save the file.",
        confidence: "high",
        source,
        code: ext.replace(".", "").toUpperCase(),
        fixAvailable: false,
      });
    }
  }
  return { diagnostics, note: null };
}
