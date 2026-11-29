// Keyboard shortcut for the Developer View: Alt + Shift + D (Option + Shift + D on macOS).
// Ctrl/Cmd + Shift + D is avoided because browsers use it to bookmark all tabs.
export const DEV_VIEW_SHORTCUT = { code: "KeyD", altKey: true, shiftKey: true } as const;
export const DEV_VIEW_SHORTCUT_LABEL = "Alt + Shift + D";

type ShortcutTarget = {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
} | null;

export type ShortcutEvent = {
  code: string;
  altKey: boolean;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  isComposing?: boolean;
  keyCode?: number;
  target: ShortcutTarget | EventTarget | null;
};

const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);
const EDITABLE_ROLES = new Set(["textbox", "combobox", "searchbox"]);

/**
 * True when a keydown should toggle the Developer View. Matches on event.code
 * because Option changes the produced character on macOS, and never fires while
 * the user is typing or composing text (IME).
 */
export function shouldHandleDevViewShortcut(event: ShortcutEvent): boolean {
  if (event.isComposing || event.keyCode === 229) return false;
  if (event.code !== DEV_VIEW_SHORTCUT.code) return false;
  if (event.altKey !== DEV_VIEW_SHORTCUT.altKey || event.shiftKey !== DEV_VIEW_SHORTCUT.shiftKey) return false;
  if (event.ctrlKey || event.metaKey) return false;
  const target = event.target as ShortcutTarget;
  if (target) {
    if (target.tagName && EDITABLE_TAGS.has(target.tagName.toUpperCase())) return false;
    if (target.isContentEditable) return false;
    const role = target.getAttribute?.("role");
    if (role && EDITABLE_ROLES.has(role)) return false;
  }
  return true;
}
