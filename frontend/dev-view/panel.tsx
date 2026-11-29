"use client";

// The Developer View dialog. Loaded only on first open (see mount.tsx).
// A native <dialog> opened with showModal() sits in the browser's top layer,
// above the app's own modals and sticky headers; everything else on the page
// is marked inert while it is open. The app stays mounted underneath, so
// route, scroll position and form values are untouched.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
// In public builds next.config.ts points this at architecture.public.json (no security data).
import architecture from "@/dev-view/architecture.json";
import generatedJson from "./generated.json";
import config from "./config.json";
import type { Architecture, Generated } from "./types";
import type { DevViewPanelProps } from "./mount";
import { DEV_VIEW_SHORTCUT_LABEL } from "./shortcut";
import { ArchitectureTab, DataTab, DepsTab, FlowsTab, OverviewTab, SecurityTab, StateTab } from "./views";
import styles from "./panel-styles";

// JSON imports widen string unions to string; the shape is enforced by `npm run dev-view:check`.
const data = architecture as unknown as Architecture;
const generated = generatedJson as unknown as Generated;

// Public builds (the live site) leave out security controls and findings entirely.
const PUBLIC_BUILD = process.env.NEXT_PUBLIC_DEV_VIEW === "public";

const ALL_TABS = [
  { id: "overview", label: "Overview & Stack" },
  { id: "architecture", label: "Architecture" },
  { id: "flows", label: "Flows" },
  { id: "security", label: "Edge cases & Security" },
  { id: "data", label: "Data & APIs" },
  { id: "deps", label: "Dependencies" },
  { id: "state", label: "State" },
] as const;
type TabId = (typeof ALL_TABS)[number]["id"];
const TABS = PUBLIC_BUILD ? ALL_TABS.filter((t) => t.id !== "security") : ALL_TABS;

export function DevViewPanel({ onClose }: DevViewPanelProps) {
  // A dedicated root-level container, so the app root can be made inert without
  // making the dialog inert too. The panel only ever renders in the browser.
  const [container] = useState(() => {
    const el = document.createElement("div");
    el.setAttribute("data-dev-view-root", "");
    return el;
  });
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [tab, setTab] = useState<TabId>("overview");
  const [flowId, setFlowId] = useState<string | null>(data.flows[0]?.id ?? null);

  useEffect(() => {
    document.body.appendChild(container);
    return () => container.remove();
  }, [container]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // The attribute (not the .inert property) so SVG elements at the body root are covered too.
    const siblings = Array.from(document.body.children).filter((el) => el !== container && !el.hasAttribute("inert"));
    siblings.forEach((el) => el.setAttribute("inert", ""));
    if (!dialog.open) dialog.showModal();
    headingRef.current?.focus();
    return () => {
      siblings.forEach((el) => el.removeAttribute("inert"));
      if (dialog.open) dialog.close();
    };
  }, [container]);

  const onCancel = useCallback(
    (event: Event) => {
      event.preventDefault(); // Escape: close through React so state and focus restore stay in sync
      onClose();
    },
    [onClose],
  );
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.addEventListener("cancel", onCancel);
    return () => dialog.removeEventListener("cancel", onCancel);
  }, [onCancel, container]);

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = TABS.length - 1;
    else return;
    event.preventDefault();
    setTab(TABS[next].id);
    tabRefs.current[TABS[next].id]?.focus();
  };

  const openFlow = useCallback((id: string) => {
    setFlowId(id);
    setTab("flows");
    requestAnimationFrame(() => tabRefs.current.flows?.focus());
  }, []);

  const accent = { "--dv-accent": config.accent } as CSSProperties;

  return createPortal(
    <dialog ref={dialogRef} className={styles.dialog} style={accent} aria-labelledby="dv-title">
      <div className={styles.shell}>
        <header className={styles.header}>
          <div className={styles.headerText}>
            <h2 id="dv-title" ref={headingRef} tabIndex={-1} className={styles.title}>
              Developer View <span className={styles.titleProject}>· {data.project.name}</span>
            </h2>
            <p className={styles.headerMeta}>
              Documentation generated from the code at commit <code>{generated.commit}</code> on {generated.generatedAt}. Not a live trace — nothing here runs requests.
              {PUBLIC_BUILD ? " Public build: security controls and findings are not included." : ""}
            </p>
          </div>
          <button type="button" className={styles.closeButton} onClick={onClose} title={`Exit Dev View (Esc or ${DEV_VIEW_SHORTCUT_LABEL})`}>
            <X aria-hidden="true" className={styles.closeIcon} />
            <span>Exit Dev View</span>
          </button>
        </header>
        <div className={styles.tabs} role="tablist" aria-label="Developer View sections">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              type="button"
              role="tab"
              id={`dv-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`dv-panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              className={styles.tab}
              onClick={() => setTab(t.id)}
              onKeyDown={(event) => onTabKey(event, i)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className={styles.body} role="tabpanel" id={`dv-panel-${tab}`} aria-labelledby={`dv-tab-${tab}`} tabIndex={0}>
          {tab === "overview" && <OverviewTab data={data} generated={generated} />}
          {tab === "architecture" && <ArchitectureTab data={data} onOpenFlow={openFlow} />}
          {tab === "flows" && <FlowsTab data={data} flowId={flowId} onFlowChange={setFlowId} />}
          {tab === "security" && !PUBLIC_BUILD && <SecurityTab data={data} />}
          {tab === "data" && <DataTab data={data} generated={generated} onOpenFlow={openFlow} />}
          {tab === "deps" && <DepsTab generated={generated} />}
          {tab === "state" && <StateTab data={data} />}
        </div>
      </div>
    </dialog>,
    container,
  );
}
