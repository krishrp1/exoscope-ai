"use client";

// Small building blocks shared by every Developer View tab. All repository
// text is rendered as plain JSX text; nothing here injects HTML.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Evidence, SourceRef, Status } from "./types";
import styles from "./panel-styles";

export const EVIDENCE_LABEL: Record<Evidence, string> = {
  verified: "Verified",
  inferred: "Inferred",
  not_found: "Not found",
  not_applicable: "N/A",
};
export const STATUS_LABEL: Record<Status, string> = {
  implemented: "Implemented",
  partially_implemented: "Partial",
  not_implemented: "Not implemented",
  not_applicable: "N/A",
};

export function EvidenceBadge({ value }: { value: Evidence }) {
  return (
    <span className={`${styles.badge} ${styles[`ev_${value}`]}`} title={`Evidence: ${EVIDENCE_LABEL[value]}`}>
      {EVIDENCE_LABEL[value]}
    </span>
  );
}

export function StatusBadge({ value }: { value: Status }) {
  return (
    <span className={`${styles.badge} ${styles[`st_${value}`]}`} title={`Status: ${STATUS_LABEL[value]}`}>
      {STATUS_LABEL[value]}
    </span>
  );
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers or contexts without the async Clipboard API.
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onClick = useCallback(async () => {
    const ok = await copyText(text);
    setState(ok ? "copied" : "failed");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 1600);
  }, [text]);
  return (
    <button type="button" className={styles.copyButton} onClick={onClick} aria-label={`${label}: ${text}`}>
      <span aria-live="polite">{state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label}</span>
    </button>
  );
}

export function CodeBlock({ text, label }: { text: string; label?: string }) {
  return (
    <div className={styles.codeBlock}>
      {label ? <div className={styles.codeLabel}>{label}</div> : null}
      <pre className={styles.code}>
        <code>{text}</code>
      </pre>
      <CopyButton text={text} />
    </div>
  );
}

export function SourceRefs({ refs }: { refs?: SourceRef[] }) {
  if (!refs || refs.length === 0) return null;
  return (
    <ul className={styles.refs} aria-label="Source references">
      {refs.map((ref) => {
        const text = ref.symbol ? `${ref.path} · ${ref.symbol}` : ref.path;
        return (
          <li key={text} className={styles.ref}>
            <code className={styles.refText}>{text}</code>
            <CopyButton text={ref.path} label="Copy path" />
          </li>
        );
      })}
    </ul>
  );
}

export function Section({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className={styles.section}>
      <div className={styles.sectionHead}>
        <h3 className={styles.sectionTitle}>{title}</h3>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Empty({ kind, children }: { kind: "not_applicable" | "not_found"; children: ReactNode }) {
  return (
    <div className={styles.empty}>
      <EvidenceBadge value={kind} />
      <p>{children}</p>
    </div>
  );
}

/** A segmented filter: one button per option, aria-pressed marks the active one. */
export function Filter<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className={styles.filter} role="group" aria-label={label}>
      <span className={styles.filterLabel}>{label}</span>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={styles.filterButton}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
