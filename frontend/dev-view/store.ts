// Shared client state for the Developer View: whether it is open, which header
// buttons are mounted (the floating toggle hides while one is on the page), and
// which element opened it (focus goes back there on close).
//
// Nothing runs when this module loads (every object is created on first use), so
// production builds, where nothing calls it, can drop the module entirely.
import { createOpenState } from "./open-state";

let state: ReturnType<typeof createOpenState> | undefined;
const getState = () => (state ??= createOpenState());

export const openState = {
  read: () => getState().read(),
  write: (open: boolean) => getState().write(open),
  subscribe: (listener: () => void) => getState().subscribe(listener),
};

let headerButtons = 0;
let headerListeners: Set<() => void> | undefined;
const listeners = () => (headerListeners ??= new Set());
export const headerButtonStore = {
  register(): () => void {
    headerButtons++;
    listeners().forEach((l) => l());
    return () => {
      headerButtons--;
      listeners().forEach((l) => l());
    };
  },
  count: () => headerButtons,
  serverCount: () => 0,
  subscribe(listener: () => void): () => void {
    listeners().add(listener);
    return () => listeners().delete(listener);
  },
};

let trigger: HTMLElement | null = null;
export function openDevView(from?: Element | null) {
  // The body (nothing focused) isn't a useful place to return to; fall back to the Dev View button.
  trigger = from instanceof HTMLElement && from !== document.body ? from : null;
  openState.write(true);
}
export function closeDevView() {
  openState.write(false);
  const target = trigger;
  trigger = null;
  // After the dialog is gone, return focus to whatever opened it.
  requestAnimationFrame(() => {
    const fallback = document.querySelector<HTMLElement>("[data-dev-view-trigger]");
    (target?.isConnected ? target : fallback)?.focus();
  });
}
export function toggleDevView(from?: Element | null) {
  if (openState.read()) closeDevView();
  else openDevView(from);
}
