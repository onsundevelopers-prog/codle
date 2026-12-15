import fs from "node:fs";
import path from "node:path";

const core = path.resolve("resources", "backend", "codle-core.exe");
if (!fs.existsSync(core)) {
  console.error(
    [
      "The packaged local core is missing.",
      `Expected: ${core}`,
      "Build it on Windows with:",
      "  cd backend && pyinstaller codle-core.spec",
      "  copy dist\\codle-core.exe ..\\desktop\\resources\\backend\\codle-core.exe",
    ].join("\n"),
  );
  process.exit(1);
}
console.log(`Local core found: ${core}`);
