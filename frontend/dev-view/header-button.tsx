"use client";

// The highlighted "Developer View" button placed in the app's own header.
// Renders nothing when the feature is off (production builds).
import { useEffect, useSyncExternalStore, type CSSProperties } from "react";
import { Code } from "lucide-react";
import config from "./config.json";
import { headerButtonStore, openState, toggleDevView } from "./store";
import { DEV_VIEW_SHORTCUT_LABEL } from "./shortcut";
import styles from "./toggle-styles";

// Build-time switch, written out in this file (not imported) so the bundler can
// evaluate it as a constant and drop this component from production builds.
const ENABLED =
  process.env.NEXT_PUBLIC_DEV_VIEW === "true" ||
  process.env.NEXT_PUBLIC_DEV_VIEW === "public" ||
  (process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_DEV_VIEW !== "false");

const closedOnServer = () => false;

export function DevViewButton() {
  if (!ENABLED) return null;
  return <HeaderButton />;
}

function HeaderButton() {
  const open = useSyncExternalStore(openState.subscribe, openState.read, closedOnServer);
  useEffect(() => headerButtonStore.register(), []);
  const colours = {
    "--dv-btn-bg": config.button.bg,
    "--dv-btn-fg": config.button.fg,
    "--dv-btn-bg-dark": config.button.darkBg,
    "--dv-btn-fg-dark": config.button.darkFg,
  } as CSSProperties;
  return (
    <button
      type="button"
      className={styles.headerButton}
      style={colours}
      aria-label="Developer View"
      aria-haspopup="dialog"
      aria-expanded={open}
      title={`Developer View (${DEV_VIEW_SHORTCUT_LABEL})`}
      data-dev-view-trigger=""
      onClick={(event) => toggleDevView(event.currentTarget)}
    >
      <Code aria-hidden="true" className={styles.headerIcon} />
      <span className={styles.labelLong}>Developer View</span>
      <kbd className={styles.kbd} aria-hidden="true">
        ⌥⇧D
      </kbd>
    </button>
  );
}
