import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

import type { ExtensionInfo } from "./types";

interface EditorRoot {
  editor: string;
  root: string;
}

function editorRoots(): EditorRoot[] {
  const home = os.homedir();
  return [
    { editor: "VS Code", root: path.join(home, ".vscode", "extensions") },
    { editor: "VS Code Insiders", root: path.join(home, ".vscode-insiders", "extensions") },
    { editor: "VS Code Server", root: path.join(home, ".vscode-server", "extensions") },
    { editor: "Cursor", root: path.join(home, ".cursor", "extensions") },
    { editor: "Windsurf", root: path.join(home, ".windsurf", "extensions") },
    { editor: "VSCodium", root: path.join(home, ".vscode-oss", "extensions") },
  ];
}

function repositoryUrl(value: unknown): string | undefined {
  if (typeof value === "string" && /^https?:\/\//i.test(value)) {
    return value;
  }
  if (value && typeof value === "object" && "url" in value) {
    const url = (value as { url?: unknown }).url;
    if (typeof url === "string" && /^https?:\/\//i.test(url)) {
      return url;
    }
  }
  return undefined;
}

export async function discoverExtensions(): Promise<ExtensionInfo[]> {
  const found = new Map<string, ExtensionInfo>();
  for (const { editor, root } of editorRoots()) {
    let entries: string[];
    try {
      entries = await fs.readdir(root);
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.startsWith(".")) {
        continue;
      }
      const extensionDir = path.join(root, entry);
      try {
        const stat = await fs.stat(extensionDir);
        if (!stat.isDirectory()) {
          continue;
        }
        const manifest = JSON.parse(
          await fs.readFile(path.join(extensionDir, "package.json"), "utf8")
        ) as {
          name?: string;
          publisher?: string;
          version?: string;
          repository?: unknown;
          engines?: { vscode?: string };
        };
        if (!manifest.name || !manifest.publisher || !manifest.version) {
          continue;
        }
        const id = `${manifest.publisher}.${manifest.name}`;
        const key = `${editor}:${id}:${manifest.version}`;
        found.set(key, {
          editor,
          id,
          name: manifest.name,
          publisher: manifest.publisher,
          version: manifest.version,
          path: extensionDir,
          repository: repositoryUrl(manifest.repository),
          engines: manifest.engines?.vscode,
        });
      } catch {
        continue;
      }
    }
  }
  return [...found.values()].sort(
    (a, b) => a.editor.localeCompare(b.editor) || a.id.localeCompare(b.id)
  );
}

export function editorRootPaths(): string[] {
  return editorRoots().map((item) => item.root);
}
