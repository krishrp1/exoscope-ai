"use client";

// Entity-relationship sketch generated from the Prisma schema: one box per
// model, one line per relation field. Layout is a simple grid.
import { useMemo, type KeyboardEvent } from "react";
import type { Generated } from "./types";
import styles from "./panel-styles";

type Model = NonNullable<Generated["database"]>["models"][number];

const W = 170;
const H = 50;
const GAP_X = 70;
const GAP_Y = 60;

export function relationsOf(models: Model[]) {
  const names = new Set(models.map((m) => m.name));
  const seen = new Set<string>();
  const out: { from: string; to: string; field: string; many: boolean }[] = [];
  for (const m of models) {
    for (const f of m.fields) {
      const base = f.type.replace(/[?[\]]/g, "");
      if (!names.has(base) || base === m.name) continue;
      const key = [m.name, base].sort().join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ from: m.name, to: base, field: f.name, many: f.type.endsWith("[]") });
    }
  }
  return out;
}

export function ErDiagram({ models, selected, onSelect }: { models: Model[]; selected: string | null; onSelect: (name: string) => void }) {
  const cols = Math.max(2, Math.ceil(Math.sqrt(models.length)));
  const pos = useMemo(
    () =>
      new Map(
        models.map((m, i) => [m.name, { x: (i % cols) * (W + GAP_X), y: Math.floor(i / cols) * (H + GAP_Y) }]),
      ),
    [models, cols],
  );
  const relations = useMemo(() => relationsOf(models), [models]);
  const rows = Math.ceil(models.length / cols);
  const width = cols * (W + GAP_X) - GAP_X;
  const height = rows * (H + GAP_Y) - GAP_Y;
  const onKey = (event: KeyboardEvent, name: string) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(name);
    }
  };
  return (
    <svg className={styles.diagram} viewBox={`-20 -20 ${width + 40} ${height + 40}`} role="group" aria-label="Database entities and relations">
      {relations.map((r) => {
        const a = pos.get(r.from)!;
        const b = pos.get(r.to)!;
        const active = selected === r.from || selected === r.to;
        return (
          <line
            key={`${r.from}-${r.to}`}
            x1={a.x + W / 2}
            y1={a.y + H / 2}
            x2={b.x + W / 2}
            y2={b.y + H / 2}
            className={`${styles.edge} ${active ? styles.edgeActive : ""} ${selected && !active ? styles.dim : ""}`}
            aria-hidden="true"
          />
        );
      })}
      {models.map((m) => {
        const p = pos.get(m.name)!;
        const isSel = selected === m.name;
        return (
          <g
            key={m.name}
            transform={`translate(${p.x} ${p.y})`}
            className={`${styles.node} ${styles.nodeInteractive} ${isSel ? styles.nodeFocus : ""}`}
            role="button"
            tabIndex={0}
            aria-pressed={isSel}
            aria-label={`${m.name} (table ${m.table}), ${m.fields.length} fields`}
            onClick={() => onSelect(m.name)}
            onKeyDown={(event) => onKey(event, m.name)}
          >
            <rect width={W} height={H} rx={8} className={`${styles.nodeBox} ${styles.kind_store}`} />
            <text x={12} y={21} className={styles.nodeLabel}>
              {m.name}
            </text>
            <text x={12} y={38} className={styles.nodeKind}>
              {m.table} · {m.fields.length} fields
            </text>
          </g>
        );
      })}
    </svg>
  );
}
