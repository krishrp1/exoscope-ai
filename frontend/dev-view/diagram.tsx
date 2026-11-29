"use client";

// System-context diagram drawn as inline SVG from the spec's nodes and edges.
// Nodes are keyboard-focusable buttons; selecting one highlights its edges and
// neighbours. Direct (code-verified) links are solid, inferred links dashed.
import { useMemo, type KeyboardEvent } from "react";
import type { Boundary, HldEdge, HldNode, NodeKind } from "./types";
import styles from "./panel-styles";

const NODE_W = 168;
const NODE_H = 58;
const KIND_LABEL: Record<NodeKind, string> = {
  client: "client",
  server: "server",
  service: "service",
  store: "store",
  external: "external",
  job: "scheduled job",
};

type Props = {
  nodes: HldNode[];
  edges: HldEdge[];
  boundaries: Boundary[];
  selectedId?: string | null;
  highlightId?: string | null;
  onSelect?: (id: string) => void;
  title: string;
  compact?: boolean;
};

function clip(from: HldNode, to: HldNode) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const scale = Math.min(dx === 0 ? Infinity : (NODE_W / 2 + 4) / Math.abs(dx), dy === 0 ? Infinity : (NODE_H / 2 + 4) / Math.abs(dy));
  return { x: from.x + dx * scale, y: from.y + dy * scale };
}

export function HldDiagram({ nodes, edges, boundaries, selectedId, highlightId, onSelect, title, compact }: Props) {
  const focusId = selectedId ?? highlightId ?? null;
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const neighbours = useMemo(() => {
    if (!focusId) return null;
    const set = new Set([focusId]);
    for (const e of edges) {
      if (e.from === focusId) set.add(e.to);
      if (e.to === focusId) set.add(e.from);
    }
    return set;
  }, [edges, focusId]);

  const box = useMemo(() => {
    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const minX = Math.min(...xs) - NODE_W / 2 - 40;
    const minY = Math.min(...ys) - NODE_H / 2 - 52;
    const maxX = Math.max(...xs) + NODE_W / 2 + 40;
    const maxY = Math.max(...ys) + NODE_H / 2 + 30;
    return { minX, minY, width: maxX - minX, height: maxY - minY };
  }, [nodes]);

  const zones = useMemo(
    () =>
      boundaries
        .map((b) => {
          const members = nodes.filter((n) => n.boundary === b.id);
          if (members.length === 0) return null;
          const x1 = Math.min(...members.map((n) => n.x)) - NODE_W / 2 - 18;
          const y1 = Math.min(...members.map((n) => n.y)) - NODE_H / 2 - 32;
          const x2 = Math.max(...members.map((n) => n.x)) + NODE_W / 2 + 18;
          const y2 = Math.max(...members.map((n) => n.y)) + NODE_H / 2 + 16;
          return { ...b, x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
        })
        .filter((z): z is NonNullable<typeof z> => z !== null),
    [boundaries, nodes],
  );

  const onKey = (event: KeyboardEvent, id: string) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect?.(id);
    }
  };

  const markerId = compact ? "dv-arrow-compact" : "dv-arrow";
  return (
    <svg
      className={`${styles.diagram} ${compact ? styles.diagramCompact : ""}`}
      viewBox={`${box.minX} ${box.minY} ${box.width} ${box.height}`}
      role="group"
      aria-label={title}
    >
      <defs>
        <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className={styles.arrowHead} />
        </marker>
      </defs>
      {zones.map((z) => (
        <g key={z.id} aria-hidden="true">
          <rect x={z.x} y={z.y} width={z.w} height={z.h} rx={14} className={styles.zone} />
          <text x={z.x + 12} y={z.y + 18} className={styles.zoneLabel}>
            {z.label}
          </text>
        </g>
      ))}
      {edges.map((e) => {
        const a = byId.get(e.from);
        const b = byId.get(e.to);
        if (!a || !b) return null;
        const start = clip(a, b);
        const end = clip(b, a);
        const active = focusId !== null && (e.from === focusId || e.to === focusId);
        const dim = focusId !== null && !active;
        return (
          <g key={`${e.from}-${e.to}-${e.label}`} aria-hidden="true" className={dim ? styles.dim : undefined}>
            <line
              x1={start.x}
              y1={start.y}
              x2={end.x}
              y2={end.y}
              markerEnd={`url(#${markerId})`}
              className={`${styles.edge} ${e.relation === "inferred" ? styles.edgeInferred : ""} ${active ? styles.edgeActive : ""}`}
            />
          </g>
        );
      })}
      {nodes.map((n) => {
        const isFocus = n.id === focusId;
        const dim = neighbours !== null && !neighbours.has(n.id);
        const interactive = Boolean(onSelect);
        return (
          <g
            key={n.id}
            transform={`translate(${n.x - NODE_W / 2} ${n.y - NODE_H / 2})`}
            className={`${styles.node} ${isFocus ? styles.nodeFocus : ""} ${dim ? styles.dim : ""} ${interactive ? styles.nodeInteractive : ""}`}
            role={interactive ? "button" : "img"}
            tabIndex={interactive ? 0 : undefined}
            aria-pressed={interactive ? n.id === selectedId : undefined}
            aria-label={`${n.label}, ${KIND_LABEL[n.kind]}${n.id === highlightId ? ", current step" : ""}`}
            onClick={interactive ? () => onSelect?.(n.id) : undefined}
            onKeyDown={interactive ? (event) => onKey(event, n.id) : undefined}
          >
            <rect width={NODE_W} height={NODE_H} rx={10} className={`${styles.nodeBox} ${styles[`kind_${n.kind}`]}`} />
            <text x={12} y={21} className={styles.nodeKind}>
              {KIND_LABEL[n.kind]}
            </text>
            <text x={12} y={41} className={styles.nodeLabel}>
              {n.label.length > 22 ? `${n.label.slice(0, 21)}…` : n.label}
            </text>
          </g>
        );
      })}
      {/* Edge labels last, so they sit on top of node boxes and stay readable. */}
      {!compact && focusId
        ? edges
            .filter((e) => e.from === focusId || e.to === focusId)
            .map((e) => {
              const a = byId.get(e.from);
              const b = byId.get(e.to);
              if (!a || !b) return null;
              const start = clip(a, b);
              const end = clip(b, a);
              return (
                <text
                  key={`label-${e.from}-${e.to}-${e.label}`}
                  x={(start.x + end.x) / 2}
                  y={(start.y + end.y) / 2 - 6}
                  textAnchor="middle"
                  className={styles.edgeLabel}
                  aria-hidden="true"
                >
                  {e.label}
                </text>
              );
            })
        : null}
    </svg>
  );
}

export function DiagramLegend() {
  return (
    <div className={styles.legend} aria-label="Diagram legend">
      <span className={styles.legendItem}>
        <svg width="34" height="10" aria-hidden="true">
          <line x1="0" y1="5" x2="34" y2="5" className={styles.edge} />
        </svg>
        Direct (verified in code)
      </span>
      <span className={styles.legendItem}>
        <svg width="34" height="10" aria-hidden="true">
          <line x1="0" y1="5" x2="34" y2="5" className={`${styles.edge} ${styles.edgeInferred}`} />
        </svg>
        Inferred
      </span>
      <span className={styles.legendItem}>
        <span className={styles.legendZone} aria-hidden="true" />
        Trust boundary
      </span>
    </div>
  );
}
