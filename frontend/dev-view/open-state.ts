// Remembers whether the Developer View is open for this tab (sessionStorage),
// falling back to memory when storage is unavailable (private mode, blocked
// storage, sandboxed iframes) so the feature never throws. Shaped as an
// external store for useSyncExternalStore: the server snapshot is always
// "closed", so the first client render matches the server HTML.
const KEY = "dev-view:open";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function createOpenState(getStorage: () => StorageLike = () => window.sessionStorage) {
  let memory = false;
  const listeners = new Set<() => void>();
  return {
    read(): boolean {
      try {
        return getStorage().getItem(KEY) === "1";
      } catch {
        return memory;
      }
    },
    write(open: boolean): void {
      memory = open;
      try {
        getStorage().setItem(KEY, open ? "1" : "0");
      } catch {
        // memory fallback already updated
      }
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Reads ?dev=true once and returns the URL without it, so the caller can replaceState. */
export function takeDevParam(href: string): { requested: boolean; cleanUrl: string } {
  const url = new URL(href);
  const requested = url.searchParams.get("dev") === "true";
  if (requested) url.searchParams.delete("dev");
  return { requested, cleanUrl: url.pathname + url.search + url.hash };
}
