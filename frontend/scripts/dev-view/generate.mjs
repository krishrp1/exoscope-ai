// Generates dev-view/generated.json from the code itself: dependencies, routes,
// server actions, the module import graph and the database schema.
// Hand-written narrative lives in dev-view/architecture.json.
// Usage: node scripts/dev-view/generate.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const config = JSON.parse(readFileSync(join(appRoot, "dev-view/config.json"), "utf8"));
const repoRoot = resolve(appRoot, config.repoRoot ?? ".");
const toRepo = (abs) => relative(repoRoot, abs).split(sep).join("/");
const read = (abs) => readFileSync(abs, "utf8");
const CODE_EXT = [".ts", ".tsx", ".mts", ".js", ".jsx", ".mjs"];
const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "generated", "dev-view", "out", "coverage", "__pycache__", ".venv"]);

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, out);
    else out.push(abs);
  }
  return out;
}

const git = (...args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();

// ---- dependencies: declared in package.json, versions from the lockfile, "used" = imported somewhere
const pkg = JSON.parse(read(join(appRoot, "package.json")));
const lock = JSON.parse(read(join(appRoot, "package-lock.json")));
const sourceFiles = config.srcDirs.flatMap((d) => walk(join(appRoot, d))).filter((f) => CODE_EXT.some((e) => f.endsWith(e)));
const rootFiles = readdirSync(appRoot).filter((f) => CODE_EXT.some((e) => f.endsWith(e))).map((f) => join(appRoot, f));
const allCode = [...new Set([...sourceFiles, ...rootFiles])].sort();
const IMPORT_RE = /(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\sfrom\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;
const specifiersByFile = new Map(allCode.map((f) => [f, [...read(f).matchAll(IMPORT_RE)].map((m) => m[1] ?? m[2])]));
const bareImports = new Set([...specifiersByFile.values()].flat().filter((s) => !s.startsWith(".") && !s.startsWith("@/")));
const configText = ["postcss.config.mjs", "eslint.config.mjs", "next.config.ts", "vitest.config.ts", "app/globals.css"]
  .filter((f) => existsSync(join(appRoot, f))).map((f) => read(join(appRoot, f))).join("\n");
const isUsed = (name) => [...bareImports].some((s) => s === name || s.startsWith(`${name}/`)) || configText.includes(`"${name}`) || configText.includes(`'${name}`);
const dependencies = ["dependencies", "devDependencies"].flatMap((group) =>
  Object.keys(pkg[group] ?? {}).sort().map((name) => ({
    name,
    declared: pkg[group][name],
    version: lock.packages?.[`node_modules/${name}`]?.version ?? null,
    dev: group === "devDependencies",
    imported: isUsed(name),
  })),
);

// ---- Python dependencies (requirements.txt), "imported" = an import statement for its module
let pythonDependencies = [];
if (config.python) {
  const pyFiles = walk(join(repoRoot, config.python.srcDir)).filter((f) => f.endsWith(".py"));
  const pyText = pyFiles.map(read).join("\n");
  pythonDependencies = read(join(repoRoot, config.python.requirements)).split("\n")
    .map((l) => l.replace(/#.*/, "").trim()).filter((l) => l && !l.startsWith("-"))
    .map((line) => {
      const name = line.match(/^[A-Za-z0-9_.-]+/)[0];
      const moduleName = config.python.moduleNames?.[name] ?? name.replace(/-/g, "_").toLowerCase();
      return { name, declared: line.slice(name.length).replace(/\[.*?\]/, "").trim() || null, module: moduleName,
        imported: new RegExp(`^\\s*(?:import|from)\\s+${moduleName}\\b`, "m").test(pyText) };
    });
}

// ---- routes from the App Router file system
const ROUTE_FILES = { "page": "page", "layout": "layout", "route": "route", "loading": "loading", "error": "error",
  "not-found": "not-found", "template": "template", "global-error": "global-error" };
const appDir = join(appRoot, config.appDir ?? "app");
const routes = walk(appDir).flatMap((abs) => {
  const base = abs.slice(abs.lastIndexOf(sep) + 1).replace(/\.(tsx?|jsx?)$/, "");
  const kind = ROUTE_FILES[base];
  if (!kind || !CODE_EXT.some((e) => abs.endsWith(e))) return [];
  const segments = relative(appDir, dirname(abs)).split(sep).filter((s) => s && !/^\(.*\)$/.test(s));
  const entry = { path: "/" + segments.join("/"), kind, file: toRepo(abs) };
  if (kind === "route") entry.methods = [...read(abs).matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map((m) => m[1]);
  return [entry];
}).sort((a, b) => a.path.localeCompare(b.path) || a.kind.localeCompare(b.kind));

// ---- server actions: files starting with "use server", exported async functions
const serverActions = allCode.filter((f) => /^\s*["']use server["']/.test(read(f))).flatMap((f) =>
  [...read(f).matchAll(/export\s+async\s+function\s+(\w+)/g)].map((m) => ({ name: m[1], file: toRepo(f) })));

// ---- FastAPI routes from decorators
let httpRoutes = [];
if (config.python) {
  for (const abs of walk(join(repoRoot, config.python.srcDir)).filter((f) => f.endsWith(".py") && !f.includes(`${sep}tests${sep}`))) {
    const text = read(abs);
    const prefix = text.match(/APIRouter\(\s*prefix="([^"]*)"/)?.[1] ?? "";
    for (const m of text.matchAll(/@(?:router|app)\.(get|post|put|patch|delete|websocket)\(\s*"([^"]+)"[^)]*\)\s*\n(?:@[^\n]*\n)*\s*(?:async\s+)?def\s+(\w+)/g)) {
      httpRoutes.push({ method: m[1] === "websocket" ? "WS" : m[1].toUpperCase(), path: prefix + m[2], handler: m[3], file: toRepo(abs) });
    }
  }
  httpRoutes.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
}

// ---- module import graph (local modules only)
function resolveLocal(fromFile, spec) {
  let base;
  if (spec.startsWith("@/")) base = join(appRoot, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(fromFile), spec);
  else return null;
  const candidates = [base, ...CODE_EXT.map((e) => base + e), ...CODE_EXT.map((e) => join(base, "index" + e))];
  return candidates.find((c) => existsSync(c) && statSync(c).isFile()) ?? null;
}
const graphFiles = allCode.filter((f) => !/\.test\.tsx?$|\.config\.|vitest\.setup/.test(f) && !f.includes(`${sep}tests${sep}`) && !f.includes(`${sep}scripts${sep}`));
const edges = [];
for (const f of graphFiles) {
  for (const spec of specifiersByFile.get(f) ?? []) {
    const target = resolveLocal(f, spec);
    if (target && graphFiles.includes(target)) edges.push([toRepo(f), toRepo(target)]);
  }
}
const importGraph = { nodes: graphFiles.map(toRepo), edges: [...new Map(edges.map((e) => [e.join("→"), e])).values()] };

// ---- Prisma schema
let database = null;
if (config.prisma && existsSync(join(appRoot, config.prisma))) {
  const text = read(join(appRoot, config.prisma)).replace(/\/\/.*$/gm, "");
  const block = (kind) => [...text.matchAll(new RegExp(`${kind}\\s+(\\w+)\\s*\\{([^}]*)\\}`, "g"))];
  const models = block("model").map(([, name, body]) => {
    const lines = body.split("\n").map((l) => l.trim()).filter(Boolean);
    const fields = lines.filter((l) => !l.startsWith("@@")).map((l) => {
      const [fieldName, type, ...attrs] = l.split(/\s+/);
      return { name: fieldName, type, attributes: attrs.join(" ") };
    });
    return {
      name,
      table: body.match(/@@map\("([^"]+)"\)/)?.[1] ?? name,
      fields,
      indexes: lines.filter((l) => /^@@(index|unique)/.test(l)),
    };
  });
  const enums = block("enum").map(([, name, body]) => ({ name, values: body.split(/\s+/).filter(Boolean) }));
  const migrations = existsSync(join(appRoot, "prisma/migrations"))
    ? readdirSync(join(appRoot, "prisma/migrations")).filter((d) => /^\d{14}_/.test(d)).sort() : [];
  database = { source: toRepo(join(appRoot, config.prisma)), models, enums, migrations };
}

const generated = {
  sentinel: "__DEV_VIEW_DATA__",
  project: config.project,
  commit: git("rev-parse", "--short", "HEAD"),
  generatedAt: new Date().toISOString().slice(0, 10),
  dependencies,
  pythonDependencies,
  routes,
  serverActions,
  httpRoutes,
  importGraph,
  database,
};
writeFileSync(join(appRoot, "dev-view/generated.json"), JSON.stringify(generated, null, 1) + "\n");

// Public copy for live builds (NEXT_PUBLIC_DEV_VIEW=public): everything except the
// security controls and findings, so a public site never lists its own weak spots.
function publicCopy(narrative) {
  return { ...narrative, controls: [], findings: { existing: [], limitations: [], risks: [], improvements: [] } };
}
const narrative = JSON.parse(read(join(appRoot, "dev-view/architecture.json")));
writeFileSync(join(appRoot, "dev-view/architecture.public.json"), JSON.stringify(publicCopy(narrative), null, 1) + "\n");
console.log(`dev-view:generate  ${config.project} @ ${generated.commit}: ${dependencies.length} deps (${dependencies.filter((d) => !d.imported).length} not imported), ` +
  `${routes.length} route files, ${serverActions.length} server actions, ${httpRoutes.length} backend routes, ` +
  `${importGraph.nodes.length} modules / ${importGraph.edges.length} imports, ${database ? database.models.length + " models" : "no database"}`);
