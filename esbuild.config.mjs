import esbuild from "esbuild";
import { copyFile } from "node:fs/promises";

const production = process.argv[2] === "production";
const context = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron"],
  format: "cjs",
  target: "es2022",
  platform: "node",
  outfile: "main.js",
  sourcemap: production ? false : "inline",
  minify: production,
  logLevel: "info"
});

if (production) {
  await context.rebuild();
  await context.dispose();
  await copyFile("node_modules/sql.js/dist/sql-wasm.wasm", "sql-wasm.wasm");
  await copyFile("node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs", "pdf.worker.mjs");
} else {
  await context.watch();
}
