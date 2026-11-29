// Shape of the Developer View data. architecture.json is hand-written narrative;
// generated.json comes from scripts/dev-view/generate.mjs. Both are validated at
// runtime by scripts/dev-view/check.mjs (JSON imports can't carry literal types).

export type Evidence = "verified" | "inferred" | "not_found" | "not_applicable";
export type Status = "implemented" | "partially_implemented" | "not_implemented" | "not_applicable";

/** A file path from the repository root plus an optional declared name. No line numbers. */
export type SourceRef = { path: string; symbol?: string };

type Sourced = { evidence: Evidence; sourceRefs?: SourceRef[] };

export type Claim = Sourced & { text: string };
export type EntryPoint = Sourced & { name: string; detail: string };
export type Folder = { path: string; responsibility: string; evidence: Evidence };
export type StackItem = Sourced & { name: string; role: string; package?: string };
export type StackLayer = { layer: string; items: StackItem[] };
export type Decision = Sourced & { title: string; detail: string; tradeoff: string };

export type NodeKind = "client" | "server" | "service" | "store" | "external" | "job";
export type HldNode = Sourced & {
  id: string;
  label: string;
  kind: NodeKind;
  responsibility: string;
  boundary?: string;
  x: number;
  y: number;
};
export type HldEdge = { from: string; to: string; label: string; relation: "direct" | "inferred"; evidence: Evidence };
export type Boundary = { id: string; label: string; description: string; evidence: Evidence };

export type FlowStep = Sourced & {
  title: string;
  node?: string;
  detail: string;
  request?: string;
  response?: string;
  state?: string;
  validation?: string;
  auth?: string;
  failure?: string;
};
export type Flow = { id: string; title: string; summary: string; steps: FlowStep[] };

export type ApiKind = "server-action" | "route-handler" | "http" | "websocket" | "client-service";
export type Api = Sourced & {
  id: string;
  kind: ApiKind;
  name: string;
  method?: string;
  path?: string;
  auth: string;
  request: string;
  validation?: string;
  response: string;
  statusCodes?: { code: string; meaning: string }[];
  sideEffects?: string;
  errors?: string;
  flows?: string[];
};

export type StorageMechanism = Sourced & { name: string; kind: string; summary: string; details?: { label: string; value: string }[] };
export type Module = Sourced & { name: string; kind: string; responsibility: string; dependsOn?: string[] };
export type StateItem = Sourced & { name: string; kind: string; scope: string; persistence: string; keys?: string[] };
export type Control = Sourced & { id: string; category: string; title: string; status: Status; detail: string };
export type Finding = Sourced & { title: string; detail: string };

export type Architecture = {
  sentinel: "__DEV_VIEW_DATA__";
  project: { name: string; summary: string; pattern: Claim; deploy: Claim };
  entryPoints: EntryPoint[];
  folders: Folder[];
  stack: StackLayer[];
  decisions: Decision[];
  hld: { nodes: HldNode[]; edges: HldEdge[]; boundaries: Boundary[] };
  flows: Flow[];
  apis: Api[];
  storage: StorageMechanism[];
  modules: Module[];
  state: StateItem[];
  controls: Control[];
  findings: { existing: Finding[]; limitations: Finding[]; risks: Finding[]; improvements: Finding[] };
  coverage: { inspected: string[]; notInspected: string[] };
};

export type Generated = {
  sentinel: "__DEV_VIEW_DATA__";
  project: string;
  commit: string;
  generatedAt: string;
  dependencies: { name: string; declared: string; version: string | null; dev: boolean; imported: boolean }[];
  pythonDependencies: { name: string; declared: string | null; module: string; imported: boolean }[];
  routes: { path: string; kind: string; file: string; methods?: string[] }[];
  serverActions: { name: string; file: string }[];
  httpRoutes: { method: string; path: string; handler: string; file: string }[];
  importGraph: { nodes: string[]; edges: [string, string][] };
  database: {
    source: string;
    models: { name: string; table: string; fields: { name: string; type: string; attributes: string }[]; indexes: string[] }[];
    enums: { name: string; values: string[] }[];
    migrations: string[];
  } | null;
};
