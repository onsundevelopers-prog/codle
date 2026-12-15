import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { scanProject } from "../electron/core/scanner";

test("scans a React project and follows relative imports", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "codle-scan-"));
  try {
    fs.mkdirSync(path.join(root, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({
        name: "demo-app",
        scripts: { dev: "vite", build: "vite build", lint: "eslint ." },
        dependencies: { react: "^19.0.0", "react-dom": "^19.0.0" },
        devDependencies: { typescript: "^5.7.0", vite: "^6.0.0" },
        packageManager: "npm@10.0.0",
      }),
    );
    fs.writeFileSync(path.join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { jsx: "react-jsx" } }));
    fs.writeFileSync(
      path.join(root, "src", "App.tsx"),
      "import Button from './Button';\nexport default function App() { return <Button />; }\n",
    );
    fs.writeFileSync(
      path.join(root, "src", "Button.tsx"),
      "export default function Button() { return <button>Go</button>; }\n",
    );
    fs.writeFileSync(path.join(root, "README.md"), "# Demo\n\nA real React project.\n");
    fs.writeFileSync(path.join(root, "package-lock.json"), "{}");
    fs.mkdirSync(path.join(root, "node_modules", "react"), { recursive: true });
    fs.writeFileSync(path.join(root, "node_modules", "react", "index.js"), "module.exports = {};");

    const result = await scanProject("p1", root);
    assert.equal(result.name, "demo-app");
    assert.ok(result.frameworks.includes("React"));
    assert.ok(result.frameworks.includes("TypeScript"));
    assert.equal(result.packageManager, "npm");
    assert.equal(result.scripts.dev, "vite");
    assert.ok(result.sourceFiles.some((file) => file.path === "src/App.tsx"));
    assert.ok(
      result.imports.some(
        (edge) => edge.from === "src/App.tsx" && edge.to === "src/Button.tsx" && !edge.external,
      ),
    );
    assert.ok(!result.sourceFiles.some((file) => file.path.startsWith("node_modules/")));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
