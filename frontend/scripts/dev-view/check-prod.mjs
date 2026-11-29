// Builds the app for production with the Developer View off (the default) and
// fails if its data sentinel or its panel code appears in any build output.
// Usage: node scripts/dev-view/check-prod.mjs [--skip-build]
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = join(appRoot, ".next");
// Data sentinel, panel container, and the attribute on the toggle and header button.
const MARKERS = ["__DEV_VIEW_DATA__", "data-dev-view-root", "data-dev-view-trigger"];
const SKIP = new Set(["cache", "dev", "types", "diagnostics"]);

if (!process.argv.includes("--skip-build")) {
  const env = { ...process.env, NODE_ENV: "production" };
  delete env.NEXT_PUBLIC_DEV_VIEW;
  const result = spawnSync("npx", ["next", "build"], { cwd: appRoot, env, stdio: "inherit" });
  if (result.status !== 0) {
    console.error("dev-view:check-prod  production build failed — nothing was checked");
    process.exit(1);
  }
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (dir === outDir && SKIP.has(entry.name)) continue;
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, out);
    else if (entry.isFile()) out.push(abs); // symlinks in the output point back into it or at node_modules
  }
  return out;
}

if (!existsSync(outDir)) {
  console.error("dev-view:check-prod  no .next output found");
  process.exit(1);
}
const files = walk(outDir);
const hits = [];
let staticBytes = 0;
for (const file of files) {
  const rel = relative(appRoot, file);
  if (rel.startsWith(".next/static/")) staticBytes += statSync(file).size;
  if (statSync(file).size > 20 * 1024 * 1024) continue;
  const text = readFileSync(file, "latin1");
  for (const marker of MARKERS) if (text.includes(marker)) hits.push(`${rel} contains "${marker}"`);
}
for (const hit of hits) console.error(`FAIL  ${hit}`);
console.log(`dev-view:check-prod  scanned ${files.length} output files (client assets ${(staticBytes / 1024).toFixed(0)} KB): ${hits.length ? `${hits.length} leak(s)` : "no Developer View code or data in the production build"}`);
process.exit(hits.length ? 1 : 0);
