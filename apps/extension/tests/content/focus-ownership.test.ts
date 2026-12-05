import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupDOM } from "../helpers/dom-mock";
let getActiveLoginAnchor: typeof import("../../content-src/utils").getActiveLoginAnchor;
let setActiveLoginAnchor: typeof import("../../content-src/utils").setActiveLoginAnchor;
let setJustFilledFromOverlay: typeof import("../../content-src/utils").setJustFilledFromOverlay;
let overlayManager: typeof import("../../content-src/overlays-v2/core/OverlayManager").overlayManager;

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  setupDOM('<body><form id="site"><input id="user" name="username" autocomplete="username"><input id="password" name="password" type="password" autocomplete="current-password"></form></body>', "https://example.com/login");
  for (const el of document.querySelectorAll<HTMLInputElement>("input")) {
    Object.defineProperty(el, "offsetWidth", { value: 200, configurable: true });
    Object.defineProperty(el, "offsetHeight", { value: 30, configurable: true });
    el.getBoundingClientRect = () => ({ width: 200, height: 30, top: 50, bottom: 80, left: 20, right: 220, x: 20, y: 50, toJSON() {} });
  }
  const get = vi.fn((_keys, cb) => { cb?.({}); return Promise.resolve({}); });
  vi.stubGlobal("chrome", { runtime: { id: "synthetic-focus", lastError: null, sendMessage: vi.fn((_m, cb) => cb?.({ entries: [], locked: false })) }, storage: { local: { get, set: vi.fn(async () => {}) }, session: { get, set: vi.fn(async () => {}) }, onChanged: { addListener: vi.fn(), removeListener: vi.fn() } } });
  ({ getActiveLoginAnchor, setActiveLoginAnchor, setJustFilledFromOverlay } = await import("../../content-src/utils"));
  overlayManager = (await import("../../content-src/overlays-v2/core/OverlayManager")).overlayManager;
  setActiveLoginAnchor(null); setJustFilledFromOverlay(false);
});
afterEach(() => { overlayManager.closeAll(); vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("site versus extension focus ownership", () => {
  it("does not lose the site anchor when focusing the picker's own search", async () => {
    const { setupOverlayTriggers } = await import("../../content-src/autosave-observer");
    setupOverlayTriggers();
    const anchor = document.getElementById("password")!;
    setActiveLoginAnchor(anchor);
    const host = document.createElement("div"); host.setAttribute("data-vk-isolated-host", "1"); document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: "open" });
    const search = document.createElement("input"); search.type = "text"; search.placeholder = "Search…"; shadow.appendChild(search);
    search.focus();
    expect(getActiveLoginAnchor()).toBe(anchor);
  });

  it("keeps the first-focus event marker local instead of dropping the next field", async () => {
    const { setupOverlayTriggers } = await import("../../content-src/autosave-observer");
    setupOverlayTriggers();
    (window as any).__vkFirstFocusHandled = true;
    const first = new window.FocusEvent("focusin", { bubbles: true, composed: true });
    (first as any).__vkFirstFocusHandled = true;
    document.getElementById("user")!.dispatchEvent(first);
    document.getElementById("password")!.dispatchEvent(new window.FocusEvent("focusin", { bubbles: true, composed: true }));
    expect(getActiveLoginAnchor()).toBe(document.getElementById("password"));
  });

  it("passes the captured field and measured confidence through the delayed open", async () => {
    const mod = await import("../../content-src/autosave-observer");
    const shim = await import("../../content-src/overlays-v2/shims/legacy");
    const open = vi.spyOn(shim, "onLoginFieldInteraction").mockReturnValue("open");
    const anchor = document.getElementById("password") as HTMLInputElement;
    mod.scheduleOverlayOnLoginField(anchor);
    await vi.advanceTimersByTimeAsync(40);
    expect(open).toHaveBeenCalledOnce();
    expect(open.mock.calls[0][3]).toBe(anchor);
    expect(open.mock.calls[0][6]).toBeGreaterThanOrEqual(60);
  });

  it("schedules the delayed open for a paired username focus, not only for passwords", async () => {
    const mod = await import("../../content-src/autosave-observer");
    const shim = await import("../../content-src/overlays-v2/shims/legacy");
    const open = vi.spyOn(shim, "onLoginFieldInteraction").mockReturnValue("open");
    mod.setupOverlayTriggers();
    const user = document.getElementById("user")!;
    user.dispatchEvent(new window.FocusEvent("focusin", { bubbles: true, composed: true }));
    await vi.advanceTimersByTimeAsync(40);
    expect(open).toHaveBeenCalledOnce();
    expect(open.mock.calls[0][3]).toBe(user);
  });

  it.each(["autosave-first", "manager-first"])("invalidates the real cache on page-world navigation in %s order", async order => {
    const { initializeContentScript } = await import("../../content-src/autosave-observer");
    const { prewarmEntriesCache, getCachedEntriesSync } = await import("../../content-src/entries-cache");
    Object.defineProperty(document, "readyState", { configurable: true, value: "complete" });
    const nativePush = window.history.pushState;
    if (order === "manager-first") overlayManager.open("login", {});
    initializeContentScript();
    if (order === "autosave-first") overlayManager.open("login", {});
    prewarmEntriesCache([{ id: "synthetic-navigation" }], false);
    expect(getCachedEntriesSync()).not.toBeNull();
    nativePush.call(window.history, {}, "", "/next-step");
    await vi.advanceTimersByTimeAsync(300);
    expect(overlayManager.isOpen("login")).toBe(false);
    expect(getCachedEntriesSync()).toBeNull();
    expect((window.history as any).__vkPatched).toBeUndefined();
  });

  it("does not wrap or restyle site inputs for a legacy trigger that is invisible", async () => {
    const { setupOverlayTriggers } = await import("../../content-src/autosave-observer");
    const input = document.getElementById("password")!;
    const parent = input.parentElement;
    const style = input.getAttribute("style");
    setupOverlayTriggers();
    expect(input.parentElement).toBe(parent);
    expect(input.getAttribute("style")).toBe(style);
    expect(document.querySelector(".vk-field-wrapper")).toBeNull();
  });
});
