import { build } from "esbuild";

await build({
  entryPoints: ["electron/main.cjs"],
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  outfile: "electron/main.bundle.cjs",
  external: ["electron"],
  sourcemap: false,
  logLevel: "info",
});
