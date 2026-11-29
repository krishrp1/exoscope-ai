"use client";

// Developer View entry point: keyboard shortcut, ?dev=true, the lazy panel, and
// a floating toggle for pages whose header has no Developer View button.
// The panel and the architecture data are loaded with import() on first open
// and are left out of production builds entirely.
import { useEffect, useState, useSyncExternalStore, type ComponentType, type CSSProperties } from "react";
import { Code } from "lucide-react";
import config from "./config.json";
import { DEV_VIEW_SHORTCUT_LABEL, shouldHandleDevViewShortcut } from "./shortcut";
import { takeDevParam } from "./open-state";
import { closeDevView, headerButtonStore, openDevView, openState, toggleDevView } from "./store";
import styles from "./toggle-styles";

export type DevViewPanelProps = { onClose: () => void };

function loadPanel(): Promise<ComponentType<DevViewPanelProps>> {
  // The condition is written out here (not via ENABLED below) so the bundler
  // sees a constant and drops this import, and with it the data, from production.
  if (
    process.env.NEXT_PUBLIC_DEV_VIEW === "true" ||
    process.env.NEXT_PUBLIC_DEV_VIEW === "public" ||
    (process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_DEV_VIEW !== "false")
  ) {
    return import("./panel").then((m) => m.DevViewPanel);
  }
  return Promise.reject(new Error("The Developer View is not included in this build."));
}

// Build-time switch, written out in this file (not imported) so the bundler can
// evaluate it as a constant and drop this component from production builds.
const ENABLED =
  process.env.NEXT_PUBLIC_DEV_VIEW === "true" ||
  process.env.NEXT_PUBLIC_DEV_VIEW === "public" ||
  (process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_DEV_VIEW !== "false");

const closedOnServer = () => false;

export function DevViewMount() {
  if (!ENABLED) return null;
  return <DevViewController />;
}

function DevViewController() {
  const open = useSyncExternalStore(openState.subscribe, openState.read, closedOnServer);
  const headerButtons = useSyncExternalStore(headerButtonStore.subscribe, headerButtonStore.count, headerButtonStore.serverCount);
  const [Panel, setPanel] = useState<ComponentType<DevViewPanelProps> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // ?dev=true opens the view once; the parameter is removed without adding a history entry.
  useEffect(() => {
    const { requested, cleanUrl } = takeDevParam(window.location.href);
    if (!requested) return;
    window.history.replaceState(window.history.state, "", cleanUrl);
    openDevView(null);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!shouldHandleDevViewShortcut(event)) return;
      event.preventDefault();
      toggleDevView(document.activeElement);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open || Panel) return;
    let cancelled = false;
    loadPanel().then(
      (component) => !cancelled && setPanel(() => component),
      (error: Error) => !cancelled && setLoadError(error.message),
    );
    return () => {
      cancelled = true;
    };
  }, [open, Panel]);

  const position = {
    "--dv-toggle-side": `${config.toggle.offset}px`,
    "--dv-toggle-bottom": `${config.toggle.bottom}px`,
    "--dv-toggle-bottom-mobile": `${config.toggle.mobileBottom}px`,
  } as CSSProperties;

  return (
    <>
      {headerButtons === 0 ? (
        <button
          type="button"
          className={`${styles.toggle} ${config.toggle.side === "right" ? styles.toggleRight : styles.toggleLeft}`}
          style={position}
          aria-haspopup="dialog"
          aria-expanded={open}
          title={`Developer View (${DEV_VIEW_SHORTCUT_LABEL})`}
          data-dev-view-trigger=""
          onClick={(event) => toggleDevView(event.currentTarget)}
        >
          <Code aria-hidden="true" className={styles.toggleIcon} />
          <span>{open ? (Panel ? "Exit Dev View" : loadError ? "Dev View failed" : "Opening…") : "Developer View"}</span>
        </button>
      ) : null}
      {open && Panel ? <Panel onClose={closeDevView} /> : null}
    </>
  );
}
