// Builds the app for production and checks what the Developer View leaves in the output.
// Default: the view is off, so its data sentinel, panel code and buttons must be absent.
// --public: NEXT_PUBLIC_DEV_VIEW=public (the live site), so the view must be present but
// none of the security controls or findings may appear anywhere in the output.
// Usage: node scripts/dev-view/check-prod.mjs [--public] [--skip-build]
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = join(appRoot, ".next");
// Data sentinel, panel container, and the attribute on the toggle and header button.
const MARKERS = ["__DEV_VIEW_DATA__", "data-dev-view-root", "data-dev-view-trigger"];
const SKIP = new Set(["cache", "dev", "types", "diagnostics"]);
const PUBLIC = process.argv.includes("--public");
// Security text that must never reach a public build: every control's detail and every finding.
const spec = JSON.parse(readFileSync(join(appRoot, "dev-view/architecture.json"), "utf8"));
const SECURITY_TEXT = [
  ...spec.controls.map((c) => c.detail),
  ...Object.values(spec.findings).flat().flatMap((f) => [f.title, f.detail]),
]
  // The longest plain-ASCII stretch of each entry (bundlers may escape dashes and quotes).
  .map((t) => t.split(/[^\x20\x21\x23-\x5B\x5D-\x7E]/).sort((a, b) => b.length - a.length)[0].slice(0, 60))
  .filter((t) => t.length >= 20)
  // Ignore phrases the public data also contains (e.g. an entry point described the same way).
  .filter((t) => !readFileSync(join(appRoot, "dev-view/architecture.public.json"), "utf8").includes(t));

if (!process.argv.includes("--skip-build")) {
  const env = { ...process.env, NODE_ENV: "production" };
  delete env.NEXT_PUBLIC_DEV_VIEW;
  if (PUBLIC) env.NEXT_PUBLIC_DEV_VIEW = "public";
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
let present = false;
let staticBytes = 0;
for (const file of files) {
  const rel = relative(appRoot, file);
  if (rel.startsWith(".next/static/")) staticBytes += statSync(file).size;
  if (statSync(file).size > 20 * 1024 * 1024) continue;
  const text = readFileSync(file, "utf8");
  if (PUBLIC) {
    if (text.includes("__DEV_VIEW_DATA__") && rel.startsWith(".next/static/")) present = true;
    for (const t of SECURITY_TEXT) if (text.includes(t)) hits.push(`${rel} contains security text "${t.slice(0, 40)}…"`);
  } else {
    for (const marker of MARKERS) if (text.includes(marker)) hits.push(`${rel} contains "${marker}"`);
  }
}
if (PUBLIC && !present) hits.push("the Developer View is missing from the public build");
for (const hit of hits) console.error(`FAIL  ${hit}`);
const ok = PUBLIC ? "Developer View included, no security controls or findings in the public build" : "no Developer View code or data in the production build";
console.log(`dev-view:check-prod${PUBLIC ? " --public" : ""}  scanned ${files.length} output files (client assets ${(staticBytes / 1024).toFixed(0)} KB): ${hits.length ? `${hits.length} problem(s)` : ok}`);
process.exit(hits.length ? 1 : 0);
