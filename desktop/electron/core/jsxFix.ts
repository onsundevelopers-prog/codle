import ts from "typescript";

/**
 * Close unclosed JSX tags at the end of the JSX expression.
 *
 * This is deliberately conservative. It only runs for parser error 17008
 * ("JSX element has no corresponding closing tag") and returns null for
 * mismatched tags, because guessing there can corrupt working code. The
 * caller verifies the result with the TypeScript parser before offering it.
 */

const VOID_TAGS = new Set([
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

interface OpenTag {
  name: string;
  start: number;
}

function skipString(content: string, index: number): number {
  const quote = content[index];
  let cursor = index + 1;
  while (cursor < content.length) {
    if (content[cursor] === "\\") {
      cursor += 2;
      continue;
    }
    if (content[cursor] === quote) return cursor + 1;
    cursor += 1;
  }
  return content.length;
}

function readTagName(content: string, index: number): { name: string; end: number } | null {
  let cursor = index;
  while (cursor < content.length && /[A-Za-z0-9_.:-]/.test(content[cursor])) cursor += 1;
  if (cursor === index) return null;
  return { name: content.slice(index, cursor), end: cursor };
}

function findTagEnd(content: string, index: number): number {
  let cursor = index;
  while (cursor < content.length) {
    const char = content[cursor];
    if (char === "'" || char === '"' || char === "`") {
      cursor = skipString(content, cursor);
      continue;
    }
    if (char === ">") return cursor;
    cursor += 1;
  }
  return -1;
}

function balanced(content: string): boolean {
  const source = ts.createSourceFile(
    "check.tsx",
    content,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const parsed = source as unknown as { parseDiagnostics?: ts.Diagnostic[] };
  return (parsed.parseDiagnostics ?? []).every(
    (diagnostic) => diagnostic.code !== 17008 && diagnostic.code !== 17002,
  );
}

export function closeUnclosedJsx(content: string): { content: string; inserted: string[] } | null {
  const stack: OpenTag[] = [];
  let cursor = 0;
  let lastTagEnd = -1;

  while (cursor < content.length) {
    const char = content[cursor];
    if (char === "'" || char === '"' || char === "`") {
      cursor = skipString(content, cursor);
      continue;
    }
    if (char === "/" && content[cursor + 1] === "/") {
      const newline = content.indexOf("\n", cursor);
      cursor = newline === -1 ? content.length : newline + 1;
      continue;
    }
    if (char === "/" && content[cursor + 1] === "*") {
      const end = content.indexOf("*/", cursor + 2);
      cursor = end === -1 ? content.length : end + 2;
      continue;
    }
    if (char !== "<") {
      cursor += 1;
      continue;
    }

    const next = content[cursor + 1];
    if (next === "/") {
      const closing = readTagName(content, cursor + 2);
      if (!closing) {
        cursor += 1;
        continue;
      }
      const end = findTagEnd(content, closing.end);
      if (end === -1) return null;
      const top = stack.pop();
      if (!top || top.name !== closing.name) return null;
      cursor = end + 1;
      lastTagEnd = end;
      continue;
    }

    if (next === ">") {
      const end = findTagEnd(content, cursor + 2);
      if (end === -1) return null;
      stack.push({ name: "Fragment", start: cursor });
      cursor = end + 1;
      lastTagEnd = end;
      continue;
    }

    if (!/[A-Za-z]/.test(next ?? "")) {
      cursor += 1;
      continue;
    }

    const opening = readTagName(content, cursor + 1);
    if (!opening) {
      cursor += 1;
      continue;
    }
    const end = findTagEnd(content, opening.end);
    if (end === -1) return null;
    const selfClosing = content[end - 1] === "/";
    if (!selfClosing && !VOID_TAGS.has(opening.name.toLowerCase())) {
      stack.push({ name: opening.name, start: cursor });
    }
    cursor = end + 1;
    lastTagEnd = end;
  }

  if (stack.length === 0 || lastTagEnd === -1) return null;
  const closers = stack
    .slice()
    .reverse()
    .map((tag) => (tag.name === "Fragment" ? "</>" : `</${tag.name}>`))
    .join("");

  // Put the closers before the first expression terminator after the last
  // JSX tag, so `return (<div>` becomes `return (<div></div>)` rather than
  // appending after the function's closing brace.
  let insertAt = content.length;
  let depth = 0;
  for (let index = lastTagEnd + 1; index < content.length; index += 1) {
    const char = content[index];
    if (char === "'" || char === '"' || char === "`") {
      index = skipString(content, index) - 1;
      continue;
    }
    if (char === "(" || char === "[" || char === "{") depth += 1;
    else if (char === ")" || char === "]" || char === "}") {
      if (depth === 0) {
        insertAt = index;
        break;
      }
      depth -= 1;
    } else if (char === ";" && depth === 0) {
      insertAt = index;
      break;
    }
  }

  // Keep line endings tidy: insert before the indentation of a closing line.
  let prefix = "";
  if (insertAt > 0 && content[insertAt - 1] === "\n") {
    // Insertion at line start; the closing tag belongs on the previous line.
    let back = insertAt - 2;
    while (back >= 0 && (content[back] === " " || content[back] === "\t")) back -= 1;
    if (back >= 0 && content[back] === "\n") {
      insertAt = back + 1;
      prefix = "";
    }
  }

  const patched = content.slice(0, insertAt) + prefix + closers + content.slice(insertAt);
  if (!balanced(patched)) return null;
  return { content: patched, inserted: stack.map((tag) => tag.name) };
}
