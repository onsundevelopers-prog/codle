/*
 * Runs the extension in a real VS Code extension host against the Codle
 * desktop engine.
 *
 * 1. Start the Codle desktop app (it writes desktop-engine.json).
 * 2. Run `npm run test:host`. CODLE_CONFIG_DIR and other environment
 *    variables pass through to the extension host.
 *
 * The test workspace is a temporary folder with copies of test fixtures.
 */
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { runTests } = require("@vscode/test-electron");

async function main() {
  const extensionDevelopmentPath = path.resolve(__dirname, "..");
  const extensionTestsPath = path.resolve(__dirname, "host", "index.js");
  const repoRoot = path.resolve(__dirname, "..", "..");
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "codle-host-"));

  try {
    fs.copyFileSync(
      path.join(repoRoot, "samples", "buggy_example.py"),
      path.join(workspace, "buggy_example.py")
    );
    fs.writeFileSync(
      path.join(workspace, "second_file.py"),
      'API_TOKEN = "sk-live-secondfile1234567890"\nprint("ready")\n',
      "utf8"
    );

    const launchArgs = [
      workspace,
      "--no-sandbox",
      "--disable-gpu",
      "--disable-updates",
      "--skip-welcome",
      "--skip-release-notes",
      "--disable-workspace-trust",
    ];
    if (process.env.CODLE_HOST_EXTRA_ARGS) {
      launchArgs.push(...process.env.CODLE_HOST_EXTRA_ARGS.split(" ").filter(Boolean));
    }

    const code = await runTests({
      version: process.env.VSCODE_TEST_VERSION || "stable",
      extensionDevelopmentPath,
      extensionTestsPath,
      launchArgs,
      extensionTestsEnv: {
        ...process.env,
        CODLE_TEST_WORKSPACE: workspace,
      },
    });
    assert.strictEqual(code, 0, `VS Code exited with code ${code}`);
    console.log("Host test run finished with exit code 0.");
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
