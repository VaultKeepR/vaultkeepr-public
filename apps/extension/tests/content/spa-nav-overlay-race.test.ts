import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupDOM } from "../helpers/dom-mock";

/**
 * Regression: a page-world SPA navigation (e.g. window.fixtureNavigate) bypasses the
 * content script's own history wrappers, so URL changes are only seen by the 250 ms
 * poll in navigation-events. When that poll tick lands in the 30 ms debounce window
 * between a click on the *new* page's field and the scheduled overlay open, onSpaNav
 * used to cancel the pending open unconditionally — killing a legitimate picker that
 * belongs to the page it has just navigated to. Symptom: intermittent "picker never
 * appears" after a same-tick pushState + focus.
 */
let overlayManager: typeof import("../../content-src/overlays-v2/core/OverlayManager").overlayManager;

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  setupDOM(
    '<body><form id="site"><input id="user" name="username" autocomplete="username"><input id="password" name="password" type="password" autocomplete="current-password"></form></body>',
    "https://example.com/login"
  );
  for (const el of document.querySelectorAll<HTMLInputElement>("input")) {
    Object.defineProperty(el, "offsetWidth", { value: 200, configurable: true });
    Object.defineProperty(el, "offsetHeight", { value: 30, configurable: true });
    el.getBoundingClientRect = () => ({ width: 200, height: 30, top: 50, bottom: 80, left: 20, right: 220, x: 20, y: 50, toJSON() {} });
  }
  const get = vi.fn((_keys, cb) => { cb?.({}); return Promise.resolve({}); });
  vi.stubGlobal("chrome", {
    runtime: { id: "synthetic-spa-race", lastError: null, sendMessage: vi.fn((_m, cb) => cb?.({ entries: [], locked: false })) },
    storage: { local: { get, set: vi.fn(async () => {}) }, session: { get, set: vi.fn(async () => {}) }, onChanged: { addListener: vi.fn(), removeListener: vi.fn() } },
  });
  overlayManager = (await import("../../content-src/overlays-v2/core/OverlayManager")).overlayManager;
});

afterEach(() => { overlayManager.closeAll(); vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("page-world SPA navigation does not cancel a picker scheduled after it", () => {
  it("keeps a pending overlay open whose field belongs to the just-navigated URL", async () => {
    const { initializeContentScript } = await import("../../content-src/autosave-observer");
    const shim = await import("../../content-src/overlays-v2/shims/legacy");
    const open = vi.spyOn(shim, "onLoginFieldInteraction").mockReturnValue("open");
    const nativePush = window.history.pushState; // captured BEFORE init wraps it
    Object.defineProperty(document, "readyState", { configurable: true, value: "complete" });
    initializeContentScript();

    // Align so the next navigation poll tick is imminent (interval is 250 ms).
    await vi.advanceTimersByTimeAsync(240);

    // Page-world navigation: bypasses the wrapped history, URL changes without onSpaNav yet.
    nativePush.call(window.history, {}, "", "/spa/login-b");

    // The user clicks the new page's field: schedules the overlay open (30 ms debounce).
    const user = document.getElementById("user")!;
    user.dispatchEvent(new window.FocusEvent("focusin", { bubbles: true, composed: true }));

    // Cross the poll tick (t=250 ms) — onSpaNav fires — before the 30 ms debounce elapses.
    await vi.advanceTimersByTimeAsync(20);
    await vi.advanceTimersByTimeAsync(40);

    expect(open).toHaveBeenCalledOnce();
  }, 20_000); // module transform for autosave-observer can exceed the 5 s default
});
