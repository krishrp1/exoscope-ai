// Validates the Developer View data and fails (exit 1) when it is wrong or stale:
// schema and enum values, every sourceRef path and symbol, references between
// sections, status/evidence consistency, and secret-like strings.
// Usage: node scripts/dev-view/check.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const config = JSON.parse(readFileSync(join(appRoot, "dev-view/config.json"), "utf8"));
const repoRoot = resolve(appRoot, config.repoRoot ?? ".");
const narrativeText = readFileSync(join(appRoot, "dev-view/architecture.json"), "utf8");
const generatedText = readFileSync(join(appRoot, "dev-view/generated.json"), "utf8");
const data = JSON.parse(narrativeText);
const generated = JSON.parse(generatedText);

const EVIDENCE = ["verified", "inferred", "not_found", "not_applicable"];
const STATUS = ["implemented", "partially_implemented", "not_implemented", "not_applicable"];
const NODE_KINDS = ["client", "server", "service", "store", "external", "job"];
const API_KINDS = ["server-action", "route-handler", "http", "websocket", "client-service"];
const errors = [];
const warnings = [];
const fail = (where, msg) => errors.push(`${where}: ${msg}`);

// ---- shape helpers
const isStr = (v) => typeof v === "string" && v.trim().length > 0;
function need(obj, where, keys) {
  for (const k of keys) if (!isStr(obj?.[k])) fail(where, `missing text field "${k}"`);
}
function evidence(obj, where) {
  if (!EVIDENCE.includes(obj?.evidence)) fail(where, `evidence must be one of ${EVIDENCE.join(", ")} (got ${JSON.stringify(obj?.evidence)})`);
}
function list(value, where) {
  if (!Array.isArray(value)) { fail(where, "must be an array"); return []; }
  return value;
}

// ---- sourceRefs: the file must exist and the symbol must be declared in it
const fileCache = new Map();
const symbolPatterns = (s) => [
  new RegExp(`\\bfunction\\s*\\*?\\s+${s}\\b`),
  new RegExp(`\\b(?:const|let|var|class|type|interface|enum)\\s+${s}\\b`),
  new RegExp(`^\\s*(?:async\\s+)?(?:def|class)\\s+${s}\\b`, "m"),
  new RegExp(`^\\s*(?:model|enum)\\s+${s}\\b`, "m"),
];
let refCount = 0;
function refs(value, where, { required = false } = {}) {
  if (value === undefined) { if (required) fail(where, "needs at least one sourceRef"); return; }
  for (const [i, ref] of list(value, `${where}.sourceRefs`).entries()) {
    refCount++;
    const at = `${where}.sourceRefs[${i}]`;
    if (!isStr(ref?.path)) { fail(at, "missing path"); continue; }
    const abs = join(repoRoot, ref.path);
    if (!abs.startsWith(repoRoot) || !existsSync(abs) || !statSync(abs).isFile()) { fail(at, `file not found: ${ref.path}`); continue; }
    if (ref.symbol !== undefined) {
      if (!/^[A-Za-z_$][\w$]*$/.test(ref.symbol)) { fail(at, `invalid symbol "${ref.symbol}"`); continue; }
      if (!fileCache.has(abs)) fileCache.set(abs, readFileSync(abs, "utf8"));
      if (!symbolPatterns(ref.symbol).some((re) => re.test(fileCache.get(abs)))) fail(at, `symbol "${ref.symbol}" not declared in ${ref.path}`);
    }
  }
  if (required && Array.isArray(value) && value.length === 0) fail(where, "needs at least one sourceRef");
}

// ---- sections
if (data.sentinel !== "__DEV_VIEW_DATA__" || generated.sentinel !== "__DEV_VIEW_DATA__") fail("sentinel", "both data files must carry the __DEV_VIEW_DATA__ sentinel");
need(data.project, "project", ["name", "summary"]);
for (const key of ["pattern", "deploy"]) { need(data.project?.[key], `project.${key}`, ["text"]); evidence(data.project?.[key], `project.${key}`); refs(data.project?.[key]?.sourceRefs, `project.${key}`); }

for (const [i, e] of list(data.entryPoints, "entryPoints").entries()) { need(e, `entryPoints[${i}]`, ["name", "detail"]); evidence(e, `entryPoints[${i}]`); refs(e.sourceRefs, `entryPoints[${i}]`, { required: true }); }
for (const [i, f] of list(data.folders, "folders").entries()) {
  need(f, `folders[${i}]`, ["path", "responsibility"]); evidence(f, `folders[${i}]`);
  if (isStr(f.path) && !existsSync(join(repoRoot, f.path))) fail(`folders[${i}]`, `folder not found: ${f.path}`);
}
for (const [i, layer] of list(data.stack, "stack").entries()) {
  need(layer, `stack[${i}]`, ["layer"]);
  for (const [j, item] of list(layer.items, `stack[${i}].items`).entries()) {
    const at = `stack[${i}].items[${j}]`;
    need(item, at, ["name", "role"]); evidence(item, at); refs(item.sourceRefs, at);
    if (item.package) {
      const known = [...generated.dependencies, ...(generated.pythonDependencies ?? [])].find((d) => d.name === item.package);
      if (!known) fail(at, `package "${item.package}" is not declared in the manifest`);
      else if (!known.imported && !known.dev && item.evidence === "verified" && !/not imported/i.test(item.role)) warnings.push(`${at}: "${item.package}" is declared but no import was found`);
    }
  }
}
for (const [i, d] of list(data.decisions, "decisions").entries()) { need(d, `decisions[${i}]`, ["title", "detail", "tradeoff"]); evidence(d, `decisions[${i}]`); refs(d.sourceRefs, `decisions[${i}]`, { required: true }); }

const nodeIds = new Set();
for (const [i, n] of list(data.hld?.nodes, "hld.nodes").entries()) {
  const at = `hld.nodes[${i}]`;
  need(n, at, ["id", "label", "responsibility"]); evidence(n, at); refs(n.sourceRefs, at);
  if (!NODE_KINDS.includes(n.kind)) fail(at, `kind must be one of ${NODE_KINDS.join(", ")}`);
  if (typeof n.x !== "number" || typeof n.y !== "number") fail(at, "needs numeric x and y for the diagram");
  if (nodeIds.has(n.id)) fail(at, `duplicate id ${n.id}`);
  nodeIds.add(n.id);
}
const boundaryIds = new Set(list(data.hld?.boundaries, "hld.boundaries").map((b, i) => { need(b, `hld.boundaries[${i}]`, ["id", "label", "description"]); evidence(b, `hld.boundaries[${i}]`); return b.id; }));
for (const [i, n] of (data.hld?.nodes ?? []).entries()) if (n.boundary && !boundaryIds.has(n.boundary)) fail(`hld.nodes[${i}]`, `unknown boundary ${n.boundary}`);
for (const [i, e] of list(data.hld?.edges, "hld.edges").entries()) {
  const at = `hld.edges[${i}]`;
  need(e, at, ["label"]); evidence(e, at);
  if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) fail(at, `edge ${e.from} → ${e.to} references an unknown node`);
  if (!["direct", "inferred"].includes(e.relation)) fail(at, `relation must be "direct" or "inferred"`);
  if (e.relation === "direct" && e.evidence !== "verified") fail(at, "a direct relation must be verified");
}

const flowIds = new Set();
for (const [i, f] of list(data.flows, "flows").entries()) {
  const at = `flows[${i}]`;
  need(f, at, ["id", "title", "summary"]);
  if (flowIds.has(f.id)) fail(at, `duplicate id ${f.id}`);
  flowIds.add(f.id);
  for (const [j, s] of list(f.steps, `${at}.steps`).entries()) {
    const sat = `${at}.steps[${j}]`;
    need(s, sat, ["title", "detail"]); evidence(s, sat); refs(s.sourceRefs, sat);
    if (s.node && !nodeIds.has(s.node)) fail(sat, `unknown HLD node ${s.node}`);
  }
}

const apiIds = new Set();
for (const [i, a] of list(data.apis, "apis").entries()) {
  const at = `apis[${i}]`;
  need(a, at, ["id", "name", "auth", "request", "response"]); evidence(a, at); refs(a.sourceRefs, at, { required: true });
  if (!API_KINDS.includes(a.kind)) fail(at, `kind must be one of ${API_KINDS.join(", ")}`);
  if (apiIds.has(a.id)) fail(at, `duplicate id ${a.id}`);
  apiIds.add(a.id);
  for (const fid of a.flows ?? []) if (!flowIds.has(fid)) fail(at, `unknown flow ${fid}`);
}
for (const [i, s] of list(data.storage, "storage").entries()) { need(s, `storage[${i}]`, ["name", "kind", "summary"]); evidence(s, `storage[${i}]`); refs(s.sourceRefs, `storage[${i}]`); }
for (const [i, m] of list(data.modules, "modules").entries()) { need(m, `modules[${i}]`, ["name", "kind", "responsibility"]); evidence(m, `modules[${i}]`); refs(m.sourceRefs, `modules[${i}]`, { required: true }); }
for (const [i, s] of list(data.state, "state").entries()) { need(s, `state[${i}]`, ["name", "kind", "scope", "persistence"]); evidence(s, `state[${i}]`); refs(s.sourceRefs, `state[${i}]`); }

const controlIds = new Set();
for (const [i, c] of list(data.controls, "controls").entries()) {
  const at = `controls[${i}] (${c?.id})`;
  need(c, at, ["id", "category", "title", "detail"]); evidence(c, at);
  if (controlIds.has(c.id)) fail(at, "duplicate id");
  controlIds.add(c.id);
  if (!STATUS.includes(c.status)) { fail(at, `status must be one of ${STATUS.join(", ")}`); continue; }
  // Nothing may be marked present without evidence and a source to point at.
  if (["implemented", "partially_implemented"].includes(c.status)) {
    if (!["verified", "inferred"].includes(c.evidence)) fail(at, `status ${c.status} needs verified or inferred evidence`);
    refs(c.sourceRefs, at, { required: true });
  } else refs(c.sourceRefs, at);
  if (c.evidence === "not_found" && c.status !== "not_implemented") fail(at, "evidence not_found must have status not_implemented");
  if ((c.status === "not_applicable") !== (c.evidence === "not_applicable")) fail(at, "not_applicable must be used for both status and evidence");
  if (c.status === "partially_implemented" && !/missing|not |no |only|but/i.test(c.detail)) fail(at, "partially_implemented must say what is missing");
}
for (const group of ["existing", "limitations", "risks", "improvements"]) {
  for (const [i, f] of list(data.findings?.[group], `findings.${group}`).entries()) {
    need(f, `findings.${group}[${i}]`, ["title", "detail"]); evidence(f, `findings.${group}[${i}]`); refs(f.sourceRefs, `findings.${group}[${i}]`);
  }
}
list(data.coverage?.inspected, "coverage.inspected");
list(data.coverage?.notInspected, "coverage.notInspected");

// ---- generated data must point at real files
for (const r of generated.routes ?? []) if (!existsSync(join(repoRoot, r.file))) fail("generated.routes", `missing ${r.file} — run dev-view:generate`);
for (const n of generated.importGraph?.nodes ?? []) if (!existsSync(join(repoRoot, n))) fail("generated.importGraph", `missing ${n} — run dev-view:generate`);

// ---- secret-like strings anywhere in the data
const SECRET_PATTERNS = [
  [/sb_(?:secret|publishable)_[A-Za-z0-9_-]{8,}/, "Supabase API key"],
  [/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, "JWT"],
  [/postgres(?:ql)?:\/\/[^\s"]*@/, "connection string with credentials"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key"],
  [/AKIA[0-9A-Z]{16}/, "AWS access key"],
  [/\b(?:prj|team)_[A-Za-z0-9]{12,}/, "Vercel project or team ID"],
  [/[a-z0-9]{20}\.supabase\.(?:co|com)/, "Supabase project host"],
  [/pooler\.supabase\.com/, "database host"],
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/, "email address"],
  [/(?:api[_-]?key|secret|token|password)["']?\s*[:=]\s*["'][^"'\s]{12,}["']/i, "credential assignment"],
  [/\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/, "private IP address"],
];
for (const [name, text] of [["architecture.json", narrativeText], ["generated.json", generatedText]]) {
  for (const [re, label] of SECRET_PATTERNS) {
    const m = text.match(re);
    if (m) fail(name, `looks like a ${label}: "${m[0].slice(0, 24)}…"`);
  }
}

// ---- the public copy (live builds) must match the spec minus security content
const publicPath = join(appRoot, "dev-view/architecture.public.json");
const expectedPublic = JSON.stringify({ ...data, controls: [], findings: { existing: [], limitations: [], risks: [], improvements: [] } }, null, 1) + "\n";
if (!existsSync(publicPath)) fail("architecture.public.json", "missing — run dev-view:generate");
else if (readFileSync(publicPath, "utf8") !== expectedPublic) fail("architecture.public.json", "out of date with architecture.json — run dev-view:generate");

// ---- freshness
try {
  const head = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();
  if (generated.commit !== head) warnings.push(`generated.json is from ${generated.commit}, HEAD is ${head} — run dev-view:generate`);
} catch { warnings.push("git unavailable, freshness not checked"); }

// ---- report
const counts = Object.fromEntries(EVIDENCE.map((e) => [e, (narrativeText.match(new RegExp(`"evidence":\\s*"${e}"`, "g")) ?? []).length]));
for (const w of warnings) console.warn(`warn  ${w}`);
for (const e of errors) console.error(`FAIL  ${e}`);
console.log(`dev-view:check  ${config.project}: ${refCount} sourceRefs, evidence ${JSON.stringify(counts)}, ${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
