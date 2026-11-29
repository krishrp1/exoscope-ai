"use client";

// The Developer View tabs. Every fact shown here comes from architecture.json
// (hand-written, checked) or generated.json (generated from the code).
import { useMemo, useState } from "react";
import type { Api, Architecture, Control, Evidence, Generated, Status } from "./types";
import { HldDiagram, DiagramLegend } from "./diagram";
import { ErDiagram, relationsOf } from "./er-diagram";
import {
  CodeBlock,
  CopyButton,
  Empty,
  EvidenceBadge,
  EVIDENCE_LABEL,
  Filter,
  Section,
  SourceRefs,
  StatusBadge,
  STATUS_LABEL,
  useMediaQuery,
} from "./ui";
import styles from "./panel-styles";

const EVIDENCE: Evidence[] = ["verified", "inferred", "not_found", "not_applicable"];
const STATUSES: Status[] = ["implemented", "partially_implemented", "not_implemented", "not_applicable"];

function countEvidence(value: unknown, counts: Record<Evidence, number>) {
  if (Array.isArray(value)) value.forEach((v) => countEvidence(v, counts));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (k === "evidence" && typeof v === "string" && v in counts) counts[v as Evidence]++;
      else countEvidence(v, counts);
    }
  }
  return counts;
}

// ---------------------------------------------------------------- Overview

export function OverviewTab({ data, generated }: { data: Architecture; generated: Generated }) {
  const counts = useMemo(() => countEvidence(data, { verified: 0, inferred: 0, not_found: 0, not_applicable: 0 }), [data]);
  const versions = useMemo(
    () => new Map([...generated.dependencies, ...generated.pythonDependencies].map((d) => [d.name, "version" in d ? d.version ?? d.declared : d.declared])),
    [generated],
  );
  return (
    <div className={styles.stack}>
      <p className={styles.lead}>{data.project.summary}</p>
      <dl className={styles.stats}>
        <div>
          <dt>Generated from</dt>
          <dd>
            <code>{generated.commit}</code> · {generated.generatedAt}
          </dd>
        </div>
        {EVIDENCE.map((e) => (
          <div key={e}>
            <dt>{EVIDENCE_LABEL[e]}</dt>
            <dd>{counts[e]}</dd>
          </div>
        ))}
      </dl>
      <div className={styles.grid2}>
        <Section title="Architectural pattern">
          <p>{data.project.pattern.text}</p>
          <EvidenceBadge value={data.project.pattern.evidence} />
          <SourceRefs refs={data.project.pattern.sourceRefs} />
        </Section>
        <Section title="Deployment">
          <p>{data.project.deploy.text}</p>
          <EvidenceBadge value={data.project.deploy.evidence} />
          <SourceRefs refs={data.project.deploy.sourceRefs} />
        </Section>
      </div>
      <Section title="Stack">
        <div className={styles.grid2}>
          {data.stack.map((layer) => (
            <div key={layer.layer} className={styles.card}>
              <h4 className={styles.cardTitle}>{layer.layer}</h4>
              <ul className={styles.plainList}>
                {layer.items.map((item) => (
                  <li key={item.name} className={styles.stackItem}>
                    <div className={styles.rowBetween}>
                      <strong>{item.name}</strong>
                      <span className={styles.rowGap}>
                        {item.package && versions.get(item.package) ? <code className={styles.version}>{versions.get(item.package)}</code> : null}
                        <EvidenceBadge value={item.evidence} />
                      </span>
                    </div>
                    <p className={styles.muted}>{item.role}</p>
                    <SourceRefs refs={item.sourceRefs} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>
      <Section title="Entry points">
        <ul className={styles.cardList}>
          {data.entryPoints.map((e) => (
            <li key={e.name} className={styles.card}>
              <div className={styles.rowBetween}>
                <h4 className={styles.cardTitle}>{e.name}</h4>
                <EvidenceBadge value={e.evidence} />
              </div>
              <p>{e.detail}</p>
              <SourceRefs refs={e.sourceRefs} />
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Folder map">
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Folder</th>
              <th scope="col">Responsibility</th>
            </tr>
          </thead>
          <tbody>
            {data.folders.map((f) => (
              <tr key={f.path}>
                <td>
                  <code>{f.path}</code>
                </td>
                <td>{f.responsibility}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title="Decisions and trade-offs">
        <ul className={styles.cardList}>
          {data.decisions.map((d) => (
            <li key={d.title} className={styles.card}>
              <div className={styles.rowBetween}>
                <h4 className={styles.cardTitle}>{d.title}</h4>
                <EvidenceBadge value={d.evidence} />
              </div>
              <p>{d.detail}</p>
              <p className={styles.muted}>
                <strong>Trade-off:</strong> {d.tradeoff}
              </p>
              <SourceRefs refs={d.sourceRefs} />
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Audit coverage">
        <div className={styles.grid2}>
          <div className={styles.card}>
            <h4 className={styles.cardTitle}>Inspected</h4>
            <ul className={styles.bullets}>
              {data.coverage.inspected.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
          <div className={styles.card}>
            <h4 className={styles.cardTitle}>Not inspected</h4>
            <ul className={styles.bullets}>
              {data.coverage.notInspected.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        </div>
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- Architecture

export function ArchitectureTab({ data, onOpenFlow }: { data: Architecture; onOpenFlow: (id: string) => void }) {
  const small = useMediaQuery("(max-width: 760px)");
  const [mode, setMode] = useState<"auto" | "diagram" | "list">("auto");
  const [selected, setSelected] = useState<string | null>(null);
  const view = mode === "auto" ? (small ? "list" : "diagram") : mode;
  const { nodes, edges, boundaries } = data.hld;
  const node = nodes.find((n) => n.id === selected) ?? null;
  const labelOf = (id: string) => nodes.find((n) => n.id === id)?.label ?? id;
  const relatedFlows = node ? data.flows.filter((f) => f.steps.some((s) => s.node === node.id)) : [];
  const nodePaths = new Set(node?.sourceRefs?.map((r) => r.path) ?? []);
  const relatedApis = node ? data.apis.filter((a) => a.sourceRefs?.some((r) => nodePaths.has(r.path))) : [];

  return (
    <div className={styles.stack}>
      <Section
        title="System context (HLD)"
        actions={
          <Filter
            label="Show as"
            value={view}
            onChange={(v) => setMode(v)}
            options={[
              { value: "diagram", label: "Diagram" },
              { value: "list", label: "List" },
            ]}
          />
        }
      >
        {view === "diagram" ? (
          <>
            <HldDiagram
              nodes={nodes}
              edges={edges}
              boundaries={boundaries}
              selectedId={selected}
              onSelect={(id) => setSelected((cur) => (cur === id ? null : id))}
              title="System context diagram. Select a component for details."
            />
            <DiagramLegend />
          </>
        ) : (
          <ul className={styles.cardList}>
            {nodes.map((n) => (
              <li key={n.id} className={styles.card}>
                <div>
                  <button type="button" className={styles.linkButton} aria-pressed={selected === n.id} onClick={() => setSelected(n.id)}>
                    {n.label}
                  </button>
                  <span className={styles.muted}> · {n.kind}</span>
                </div>
                <p>{n.responsibility}</p>
                <ul className={styles.bullets}>
                  {edges
                    .filter((e) => e.from === n.id)
                    .map((e) => (
                      <li key={`${e.to}-${e.label}`}>
                        → {labelOf(e.to)}: {e.label} {e.relation === "inferred" ? "(inferred)" : ""}
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
        {node ? (
          <div className={styles.details} aria-live="polite">
            <div className={styles.rowBetween}>
              <h4 className={styles.cardTitle}>
                {node.label} <span className={styles.muted}>({node.kind})</span>
              </h4>
              <EvidenceBadge value={node.evidence} />
            </div>
            <p>{node.responsibility}</p>
            {node.boundary ? <p className={styles.muted}>Boundary: {boundaries.find((b) => b.id === node.boundary)?.label}</p> : null}
            <div className={styles.grid2}>
              <div>
                <h5 className={styles.subTitle}>Incoming</h5>
                <ul className={styles.bullets}>
                  {edges.filter((e) => e.to === node.id).map((e) => (
                    <li key={`${e.from}-${e.label}`}>
                      {labelOf(e.from)} → {e.label}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h5 className={styles.subTitle}>Outgoing</h5>
                <ul className={styles.bullets}>
                  {edges.filter((e) => e.from === node.id).map((e) => (
                    <li key={`${e.to}-${e.label}`}>
                      → {labelOf(e.to)}: {e.label}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            {relatedFlows.length > 0 ? (
              <>
                <h5 className={styles.subTitle}>Flows through this component</h5>
                <div className={styles.rowWrap}>
                  {relatedFlows.map((f) => (
                    <button key={f.id} type="button" className={styles.chipButton} onClick={() => onOpenFlow(f.id)}>
                      {f.title}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
            {relatedApis.length > 0 ? (
              <>
                <h5 className={styles.subTitle}>APIs implemented here</h5>
                <p className={styles.muted}>{relatedApis.map((a) => a.name).join(", ")}</p>
              </>
            ) : null}
            <SourceRefs refs={node.sourceRefs} />
          </div>
        ) : (
          <p className={styles.muted}>Select a component to see its responsibility, connections, flows and source files.</p>
        )}
      </Section>
      <Section title="Trust boundaries">
        <ul className={styles.cardList}>
          {boundaries.map((b) => (
            <li key={b.id} className={styles.card}>
              <div className={styles.rowBetween}>
                <h4 className={styles.cardTitle}>{b.label}</h4>
                <EvidenceBadge value={b.evidence} />
              </div>
              <p>{b.description}</p>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Modules (LLD)">
        <ul className={styles.cardList}>
          {data.modules.map((m) => (
            <li key={m.name} className={styles.card}>
              <div className={styles.rowBetween}>
                <h4 className={styles.cardTitle}>
                  {m.name} <span className={styles.muted}>· {m.kind}</span>
                </h4>
                <EvidenceBadge value={m.evidence} />
              </div>
              <p>{m.responsibility}</p>
              {m.dependsOn?.length ? <p className={styles.muted}>Depends on: {m.dependsOn.join(", ")}</p> : null}
              <SourceRefs refs={m.sourceRefs} />
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- Flows

export function FlowsTab({ data, flowId, onFlowChange }: { data: Architecture; flowId: string | null; onFlowChange: (id: string) => void }) {
  const flow = data.flows.find((f) => f.id === flowId) ?? data.flows[0];
  const [stepByFlow, setStepByFlow] = useState<Record<string, number>>({});
  if (!flow) return <Empty kind="not_found">No user journeys are documented for this project.</Empty>;
  const stepIndex = Math.min(stepByFlow[flow.id] ?? 0, flow.steps.length - 1);
  const step = flow.steps[stepIndex];
  const go = (i: number) => setStepByFlow((cur) => ({ ...cur, [flow.id]: i }));
  const fields: [string, string | undefined][] = [
    ["Validation", step.validation],
    ["Auth check", step.auth],
    ["State change", step.state],
    ["Failure path", step.failure],
  ];

  return (
    <div className={styles.stack}>
      <p className={styles.notice}>Documentation of the implemented journeys, step by step. Not a live trace: no requests are sent.</p>
      <div className={styles.rowWrap} role="group" aria-label="Journeys">
        {data.flows.map((f) => (
          <button key={f.id} type="button" className={styles.filterButton} aria-pressed={f.id === flow.id} onClick={() => onFlowChange(f.id)}>
            {f.title}
          </button>
        ))}
      </div>
      <div className={styles.flowLayout}>
        <div>
          <h3 className={styles.sectionTitle}>{flow.title}</h3>
          <p className={styles.muted}>{flow.summary}</p>
          <ol className={styles.steps}>
            {flow.steps.map((s, i) => (
              <li key={s.title}>
                <button type="button" className={styles.stepButton} aria-current={i === stepIndex ? "step" : undefined} onClick={() => go(i)}>
                  <span className={styles.stepNumber}>{i + 1}</span>
                  <span>{s.title}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className={styles.rowGap}>
            <button type="button" className={styles.button} onClick={() => go(stepIndex - 1)} disabled={stepIndex === 0}>
              Previous step
            </button>
            <button type="button" className={styles.button} onClick={() => go(stepIndex + 1)} disabled={stepIndex === flow.steps.length - 1}>
              Next step
            </button>
            <span className={styles.muted} aria-live="polite">
              Step {stepIndex + 1} of {flow.steps.length}
            </span>
          </div>
        </div>
        <div className={styles.details}>
          <div className={styles.rowBetween}>
            <h4 className={styles.cardTitle}>
              {stepIndex + 1}. {step.title}
            </h4>
            <EvidenceBadge value={step.evidence} />
          </div>
          {step.node ? <p className={styles.muted}>Component: {data.hld.nodes.find((n) => n.id === step.node)?.label}</p> : null}
          <p>{step.detail}</p>
          {step.request ? <CodeBlock label="Request (sanitized shape)" text={step.request} /> : null}
          {step.response ? <CodeBlock label="Response (sanitized shape)" text={step.response} /> : null}
          <dl className={styles.defs}>
            {fields
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
          </dl>
          <SourceRefs refs={step.sourceRefs} />
        </div>
      </div>
      <Section title="Where this step happens">
        <HldDiagram
          nodes={data.hld.nodes}
          edges={data.hld.edges}
          boundaries={data.hld.boundaries}
          highlightId={step.node ?? null}
          title={`System diagram with the current step's component highlighted: ${data.hld.nodes.find((n) => n.id === step.node)?.label ?? "none"}`}
          compact
        />
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- Security

export function SecurityTab({ data }: { data: Architecture }) {
  const [status, setStatus] = useState<Status | "all">("all");
  const [evidence, setEvidence] = useState<Evidence | "all">("all");
  const rows = data.controls.filter((c: Control) => (status === "all" || c.status === status) && (evidence === "all" || c.evidence === evidence));
  const groups: [keyof Architecture["findings"], string][] = [
    ["existing", "Existing behaviour"],
    ["limitations", "Verified limitations"],
    ["risks", "Potential risks"],
    ["improvements", "Recommended improvements"],
  ];
  return (
    <div className={styles.stack}>
      <p className={styles.notice}>
        A missing best practice is not a confirmed vulnerability. Items marked “Finding — needs review” are suspected issues the code does not prove.
      </p>
      <div className={styles.rowWrap}>
        <Filter
          label="Status"
          value={status}
          onChange={setStatus}
          options={[{ value: "all" as const, label: "All" }, ...STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))]}
        />
        <Filter
          label="Evidence"
          value={evidence}
          onChange={setEvidence}
          options={[{ value: "all" as const, label: "All" }, ...EVIDENCE.map((e) => ({ value: e, label: EVIDENCE_LABEL[e] }))]}
        />
      </div>
      <p className={styles.muted} aria-live="polite">
        {rows.length} of {data.controls.length} controls
      </p>
      <table className={`${styles.table} ${styles.responsiveTable}`}>
        <thead>
          <tr>
            <th scope="col">Control</th>
            <th scope="col">Status</th>
            <th scope="col">Evidence</th>
            <th scope="col">Detail and sources</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id}>
              <td data-label="Control">
                <strong>{c.title}</strong>
                <div className={styles.muted}>{c.category}</div>
              </td>
              <td data-label="Status">
                <StatusBadge value={c.status} />
              </td>
              <td data-label="Evidence">
                <EvidenceBadge value={c.evidence} />
              </td>
              <td data-label="Detail">
                {c.detail}
                <SourceRefs refs={c.sourceRefs} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.grid2}>
        {groups.map(([key, title]) => (
          <Section key={key} title={title}>
            {data.findings[key].length === 0 ? (
              <p className={styles.muted}>None recorded.</p>
            ) : (
              <ul className={styles.cardList}>
                {data.findings[key].map((f) => (
                  <li key={f.title} className={styles.card}>
                    <div className={styles.rowBetween}>
                      <h4 className={styles.cardTitle}>{f.title}</h4>
                      <EvidenceBadge value={f.evidence} />
                    </div>
                    <p>{f.detail}</p>
                    <SourceRefs refs={f.sourceRefs} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Data & APIs

const API_KIND_LABEL: Record<Api["kind"], string> = {
  "server-action": "Server Action",
  "route-handler": "Route Handler",
  http: "HTTP",
  websocket: "WebSocket",
  "client-service": "Client service",
};

export function DataTab({ data, generated, onOpenFlow }: { data: Architecture; generated: Generated; onOpenFlow: (id: string) => void }) {
  const db = generated.database;
  const [model, setModel] = useState<string | null>(db?.models[0]?.name ?? null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Api["kind"] | "all">("all");
  const [apiId, setApiId] = useState<string | null>(data.apis[0]?.id ?? null);
  const kinds = [...new Set(data.apis.map((a) => a.kind))];
  const q = query.trim().toLowerCase();
  const apis = data.apis.filter(
    (a) => (kind === "all" || a.kind === kind) && (!q || [a.name, a.path, a.method].some((v) => v?.toLowerCase().includes(q))),
  );
  const api = data.apis.find((a) => a.id === apiId) ?? null;
  const selectedModel = db?.models.find((m) => m.name === model) ?? null;
  const relations = db ? relationsOf(db.models) : [];

  return (
    <div className={styles.stack}>
      <Section title="Storage">
        <ul className={styles.cardList}>
          {data.storage.map((s) => (
            <li key={s.name} className={styles.card}>
              <div className={styles.rowBetween}>
                <h4 className={styles.cardTitle}>
                  {s.name} <span className={styles.muted}>· {s.kind}</span>
                </h4>
                <EvidenceBadge value={s.evidence} />
              </div>
              <p>{s.summary}</p>
              {s.details?.length ? (
                <dl className={styles.defs}>
                  {s.details.map((d) => (
                    <div key={d.label}>
                      <dt>{d.label}</dt>
                      <dd>{d.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              <SourceRefs refs={s.sourceRefs} />
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Database schema (generated)">
        {!db ? (
          <Empty kind="not_applicable">This project has no database schema.</Empty>
        ) : (
          <>
            <p className={styles.muted}>
              From <code>{db.source}</code>: {db.models.length} models, {db.enums.length} enums, {relations.length} relations, {db.migrations.length} migrations. Select an entity.
            </p>
            {relations.length > 0 ? <ErDiagram models={db.models} selected={model} onSelect={setModel} /> : null}
            {selectedModel ? (
              <div className={styles.details}>
                <h4 className={styles.cardTitle}>
                  {selectedModel.name} <span className={styles.muted}>· table {selectedModel.table}</span>
                </h4>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Field</th>
                      <th scope="col">Type</th>
                      <th scope="col">Attributes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedModel.fields.map((f) => (
                      <tr key={f.name}>
                        <td>
                          <code>{f.name}</code>
                        </td>
                        <td>
                          <code>{f.type}</code>
                        </td>
                        <td className={styles.muted}>{f.attributes || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {selectedModel.indexes.length ? <CodeBlock label="Indexes" text={selectedModel.indexes.join("\n")} /> : null}
              </div>
            ) : null}
            <div className={styles.grid2}>
              <div className={styles.card}>
                <h4 className={styles.cardTitle}>Enums</h4>
                <ul className={styles.bullets}>
                  {db.enums.map((e) => (
                    <li key={e.name}>
                      <code>{e.name}</code>: {e.values.join(", ")}
                    </li>
                  ))}
                </ul>
              </div>
              <div className={styles.card}>
                <h4 className={styles.cardTitle}>Migrations</h4>
                <ol className={styles.bullets}>
                  {db.migrations.map((m) => (
                    <li key={m}>
                      <code>{m}</code>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </>
        )}
      </Section>
      <Section title="APIs and services">
        <div className={styles.rowWrap}>
          <label className={styles.searchLabel}>
            <span>Search</span>
            <input type="search" className={styles.input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="name, path or method" />
          </label>
          <Filter
            label="Kind"
            value={kind}
            onChange={setKind}
            options={[{ value: "all" as const, label: "All" }, ...kinds.map((k) => ({ value: k, label: API_KIND_LABEL[k] }))]}
          />
        </div>
        <div className={styles.flowLayout}>
          <ul className={styles.apiList} aria-label="APIs">
            {apis.map((a) => (
              <li key={a.id}>
                <button type="button" className={styles.apiButton} aria-pressed={a.id === apiId} onClick={() => setApiId(a.id)}>
                  <span className={styles.apiKind}>{a.method ?? API_KIND_LABEL[a.kind]}</span>
                  <span className={styles.apiName}>{a.path ?? a.name}</span>
                </button>
              </li>
            ))}
            {apis.length === 0 ? <li className={styles.muted}>No APIs match.</li> : null}
          </ul>
          {api ? (
            <div className={styles.details}>
              <div className={styles.rowBetween}>
                <h4 className={styles.cardTitle}>
                  {api.method ? `${api.method} ` : ""}
                  {api.path ?? api.name}
                </h4>
                <EvidenceBadge value={api.evidence} />
              </div>
              <p className={styles.muted}>
                {API_KIND_LABEL[api.kind]} · {api.name}
              </p>
              <dl className={styles.defs}>
                <div>
                  <dt>Auth</dt>
                  <dd>{api.auth}</dd>
                </div>
                {api.validation ? (
                  <div>
                    <dt>Validation</dt>
                    <dd>{api.validation}</dd>
                  </div>
                ) : null}
                {api.sideEffects ? (
                  <div>
                    <dt>Side effects</dt>
                    <dd>{api.sideEffects}</dd>
                  </div>
                ) : null}
                {api.errors ? (
                  <div>
                    <dt>Errors</dt>
                    <dd>{api.errors}</dd>
                  </div>
                ) : null}
              </dl>
              <CodeBlock label="Request (sanitized shape)" text={api.request} />
              <CodeBlock label="Response (sanitized shape)" text={api.response} />
              {api.statusCodes?.length ? (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Status</th>
                      <th scope="col">Meaning (as defined in code)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {api.statusCodes.map((s) => (
                      <tr key={s.code}>
                        <td>
                          <code>{s.code}</code>
                        </td>
                        <td>{s.meaning}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
              {api.flows?.length ? (
                <div className={styles.rowWrap}>
                  {api.flows.map((fid) => (
                    <button key={fid} type="button" className={styles.chipButton} onClick={() => onOpenFlow(fid)}>
                      Flow: {data.flows.find((f) => f.id === fid)?.title}
                    </button>
                  ))}
                </div>
              ) : null}
              <SourceRefs refs={api.sourceRefs} />
            </div>
          ) : null}
        </div>
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- Dependencies

export function DepsTab({ generated }: { generated: Generated }) {
  const [query, setQuery] = useState("");
  const [moduleId, setModuleId] = useState<string | null>(null);
  const { nodes, edges } = generated.importGraph;
  const q = query.trim().toLowerCase();
  const matches = nodes.filter((n) => !q || n.toLowerCase().includes(q));
  const imports = moduleId ? edges.filter(([from]) => from === moduleId).map(([, to]) => to) : [];
  const importedBy = moduleId ? edges.filter(([, to]) => to === moduleId).map(([from]) => from) : [];

  return (
    <div className={styles.stack}>
      <Section title={`Packages (${generated.dependencies.length + generated.pythonDependencies.length})`}>
        <p className={styles.muted}>
          Versions come from the lockfile. “Not imported directly” means no source file imports it: it is used by tooling, types, generated code or the
          framework, or not at all.
        </p>
        <table className={`${styles.table} ${styles.responsiveTable}`}>
          <thead>
            <tr>
              <th scope="col">Package</th>
              <th scope="col">Version</th>
              <th scope="col">Type</th>
              <th scope="col">Imported</th>
            </tr>
          </thead>
          <tbody>
            {generated.dependencies.map((d) => (
              <tr key={d.name}>
                <td data-label="Package">
                  <code>{d.name}</code>
                </td>
                <td data-label="Version">{d.version ?? d.declared}</td>
                <td data-label="Type">{d.dev ? "dev" : "runtime"}</td>
                <td data-label="Imported">{d.imported ? "Yes" : "Not imported directly"}</td>
              </tr>
            ))}
            {generated.pythonDependencies.map((d) => (
              <tr key={`py-${d.name}`}>
                <td data-label="Package">
                  <code>{d.name}</code> <span className={styles.muted}>(Python)</span>
                </td>
                <td data-label="Version">{d.declared ?? "any"}</td>
                <td data-label="Type">backend</td>
                <td data-label="Imported">{d.imported ? "Yes" : "Not imported directly"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title={`Routes (${generated.routes.length} route files)`}>
        <table className={`${styles.table} ${styles.responsiveTable}`}>
          <thead>
            <tr>
              <th scope="col">Path</th>
              <th scope="col">Kind</th>
              <th scope="col">File</th>
            </tr>
          </thead>
          <tbody>
            {generated.routes.map((r) => (
              <tr key={r.file}>
                <td data-label="Path">
                  <code>{r.path}</code>
                  {r.methods?.length ? <span className={styles.muted}> {r.methods.join(", ")}</span> : null}
                </td>
                <td data-label="Kind">{r.kind}</td>
                <td data-label="File">
                  <code className={styles.refText}>{r.file}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      {generated.serverActions.length > 0 ? (
        <Section title={`Server Actions (${generated.serverActions.length})`}>
          <ul className={styles.refs}>
            {generated.serverActions.map((a) => (
              <li key={`${a.file}-${a.name}`} className={styles.ref}>
                <code className={styles.refText}>
                  {a.file} · {a.name}
                </code>
                <CopyButton text={a.file} label="Copy path" />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {generated.httpRoutes.length > 0 ? (
        <Section title={`Backend routes (${generated.httpRoutes.length})`}>
          <table className={`${styles.table} ${styles.responsiveTable}`}>
            <thead>
              <tr>
                <th scope="col">Method</th>
                <th scope="col">Path</th>
                <th scope="col">Handler</th>
              </tr>
            </thead>
            <tbody>
              {generated.httpRoutes.map((r) => (
                <tr key={`${r.method}-${r.path}`}>
                  <td data-label="Method">{r.method}</td>
                  <td data-label="Path">
                    <code>{r.path}</code>
                  </td>
                  <td data-label="Handler">
                    <code className={styles.refText}>
                      {r.file} · {r.handler}
                    </code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      ) : null}
      <Section title={`Module import graph (${nodes.length} modules, ${edges.length} imports)`}>
        <p className={styles.muted}>Generated from import statements. Pick a module to see what it imports and what imports it.</p>
        <label className={styles.searchLabel}>
          <span>Filter modules</span>
          <input type="search" className={styles.input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. lib/auth" />
        </label>
        <div className={styles.flowLayout}>
          <ul className={styles.apiList} aria-label="Modules">
            {matches.map((n) => (
              <li key={n}>
                <button type="button" className={styles.apiButton} aria-pressed={n === moduleId} onClick={() => setModuleId(n)}>
                  <span className={styles.apiName}>{n}</span>
                </button>
              </li>
            ))}
          </ul>
          {moduleId ? (
            <div className={styles.details}>
              <h4 className={styles.cardTitle}>
                <code>{moduleId}</code>
              </h4>
              <CopyButton text={moduleId} label="Copy path" />
              <div className={styles.grid2}>
                <div>
                  <h5 className={styles.subTitle}>Imports ({imports.length})</h5>
                  <ul className={styles.bullets}>
                    {imports.map((m) => (
                      <li key={m}>
                        <button type="button" className={styles.linkButton} onClick={() => setModuleId(m)}>
                          {m}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h5 className={styles.subTitle}>Imported by ({importedBy.length})</h5>
                  <ul className={styles.bullets}>
                    {importedBy.map((m) => (
                      <li key={m}>
                        <button type="button" className={styles.linkButton} onClick={() => setModuleId(m)}>
                          {m}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ) : (
            <p className={styles.muted}>No module selected.</p>
          )}
        </div>
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- State

export function StateTab({ data }: { data: Architecture }) {
  if (data.state.length === 0) return <Empty kind="not_found">No application state is documented.</Empty>;
  return (
    <div className={styles.stack}>
      <table className={`${styles.table} ${styles.responsiveTable}`}>
        <thead>
          <tr>
            <th scope="col">State</th>
            <th scope="col">Kind</th>
            <th scope="col">Scope</th>
            <th scope="col">Persistence</th>
            <th scope="col">Evidence and sources</th>
          </tr>
        </thead>
        <tbody>
          {data.state.map((s) => (
            <tr key={s.name}>
              <td data-label="State">
                <strong>{s.name}</strong>
                {s.keys?.length ? (
                  <div>
                    {s.keys.map((k) => (
                      <code key={k} className={styles.keyChip}>
                        {k}
                      </code>
                    ))}
                  </div>
                ) : null}
              </td>
              <td data-label="Kind">{s.kind}</td>
              <td data-label="Scope">{s.scope}</td>
              <td data-label="Persistence">{s.persistence}</td>
              <td data-label="Evidence">
                <EvidenceBadge value={s.evidence} />
                <SourceRefs refs={s.sourceRefs} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
