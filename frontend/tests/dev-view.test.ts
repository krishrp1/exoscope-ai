import { describe, expect, it } from "vitest";
import { shouldHandleDevViewShortcut, type ShortcutEvent } from "../dev-view/shortcut";
import { createOpenState, takeDevParam } from "../dev-view/open-state";

const target = (tagName: string, extra: { isContentEditable?: boolean; role?: string } = {}) => ({
  tagName,
  isContentEditable: extra.isContentEditable ?? false,
  getAttribute: (name: string) => (name === "role" ? extra.role ?? null : null),
});
const press = (over: Partial<ShortcutEvent> = {}): ShortcutEvent => ({
  code: "KeyD",
  altKey: true,
  shiftKey: true,
  ctrlKey: false,
  metaKey: false,
  isComposing: false,
  keyCode: 68,
  target: target("BODY"),
  ...over,
});

describe("shouldHandleDevViewShortcut", () => {
  it("fires on Alt + Shift + D, matched by code (Option changes the key on macOS)", () => {
    expect(shouldHandleDevViewShortcut(press())).toBe(true);
    expect(shouldHandleDevViewShortcut(press({ target: null }))).toBe(true);
  });
  it("ignores other keys and modifier combinations", () => {
    expect(shouldHandleDevViewShortcut(press({ code: "KeyE" }))).toBe(false);
    expect(shouldHandleDevViewShortcut(press({ altKey: false }))).toBe(false);
    expect(shouldHandleDevViewShortcut(press({ shiftKey: false }))).toBe(false);
    expect(shouldHandleDevViewShortcut(press({ ctrlKey: true }))).toBe(false);
    expect(shouldHandleDevViewShortcut(press({ metaKey: true }))).toBe(false);
  });
  it("is ignored while typing in inputs, textareas, selects and contenteditable", () => {
    for (const tag of ["INPUT", "TEXTAREA", "SELECT", "input"]) {
      expect(shouldHandleDevViewShortcut(press({ target: target(tag) }))).toBe(false);
    }
    expect(shouldHandleDevViewShortcut(press({ target: target("DIV", { isContentEditable: true }) }))).toBe(false);
  });
  it("is ignored on editable ARIA roles", () => {
    for (const role of ["textbox", "combobox", "searchbox"]) {
      expect(shouldHandleDevViewShortcut(press({ target: target("DIV", { role }) }))).toBe(false);
    }
    expect(shouldHandleDevViewShortcut(press({ target: target("DIV", { role: "button" }) }))).toBe(true);
  });
  it("is ignored during IME composition", () => {
    expect(shouldHandleDevViewShortcut(press({ isComposing: true }))).toBe(false);
    expect(shouldHandleDevViewShortcut(press({ keyCode: 229 }))).toBe(false);
  });
});

describe("createOpenState", () => {
  it("persists to the given storage", () => {
    const map = new Map<string, string>();
    const state = createOpenState(() => ({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) }));
    expect(state.read()).toBe(false);
    state.write(true);
    expect(state.read()).toBe(true);
    expect(map.get("dev-view:open")).toBe("1");
  });
  it("falls back to memory when sessionStorage throws", () => {
    const state = createOpenState(() => {
      throw new Error("SecurityError: storage is disabled");
    });
    expect(state.read()).toBe(false);
    expect(() => state.write(true)).not.toThrow();
    expect(state.read()).toBe(true);
    state.write(false);
    expect(state.read()).toBe(false);
  });
  it("notifies subscribers on write", () => {
    const state = createOpenState(() => {
      throw new Error("blocked");
    });
    let calls = 0;
    const unsubscribe = state.subscribe(() => calls++);
    state.write(true);
    unsubscribe();
    state.write(false);
    expect(calls).toBe(1);
  });
});

describe("takeDevParam", () => {
  it("detects ?dev=true and removes only that parameter", () => {
    expect(takeDevParam("https://example.test/notes?tab=2&dev=true#top")).toEqual({ requested: true, cleanUrl: "/notes?tab=2#top" });
    expect(takeDevParam("https://example.test/notes?dev=false")).toEqual({ requested: false, cleanUrl: "/notes?dev=false" });
  });
});
