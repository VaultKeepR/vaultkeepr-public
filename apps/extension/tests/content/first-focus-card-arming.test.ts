import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act } from "react";
import { setupDOM } from "../helpers/dom-mock";

/**
 * Fix: a card field must NOT disarm the one-shot login-focus listener.
 * On a checkout + signup page, focusing the card number field used to
 * remove the document focusin listener, killing the login/signup detection
 * for the rest of the page lifetime.
 */
function prime(el: HTMLElement) {
  Object.defineProperty(el, "offsetWidth", { configurable: true, value: 200 });
  Object.defineProperty(el, "offsetHeight", { configurable: true, value: 30 });
  el.getBoundingClientRect = () => ({
    width: 200,
    height: 30,
    top: 50,
    bottom: 80,
    left: 20,
    right: 220,
    x: 20,
    y: 50,
    toJSON() {}
  }) as DOMRect;
}

describe("first focus listener — card field does not disarm login detection", () => {
  beforeEach(() => {
    vi.resetModules();
    setupDOM("<body></body>", "https://example.com/checkout");
    vi.stubGlobal("chrome", {
      runtime: {
        id: "probe",
        lastError: null,
        getURL: (s: string) => `chrome-extension://probe/${s}`,
        sendMessage: vi.fn((_m: unknown, cb?: (v: unknown) => void) => {
          cb?.({ entries: [], locked: false });
        }),
        onMessage: { addListener: vi.fn(), removeListener: vi.fn() }
      },
      storage: {
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) }
      },
      webNavigation: { getFrame: vi.fn(async () => ({ url: "https://example.com" })) },
      tabs: { sendMessage: vi.fn(async () => ({})) }
    });
  });

  afterEach(async () => {
    const { overlayManager } = await import("../../content-src/overlays-v2/core/OverlayManager");
    overlayManager.closeAll();
    // Tear the React root down while jsdom still exists, then let React drain
    // the passive effects it queued: the scheduler callback reads
    // `window.event`, which is gone once the test environment is torn down.
    const { unmountOverlays } = await import("../../content-src/overlays-v2/core/mount");
    unmountOverlays();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    vi.restoreAllMocks();
    // The chrome stub stays in place: content-script timers scheduled by the
    // module still fire after the test and must not hit an undefined global.
  });

  it("keeps the login detection armed after a card field focus", async () => {
    const removeSpy = vi.spyOn(document, "removeEventListener");

    const shim = await import("../../content-src/overlays-v2/shims/legacy");
    const open = vi.spyOn(shim, "onLoginFieldInteraction");

    const card = document.createElement("input");
    card.type = "text";
    card.setAttribute("autocomplete", "cc-number");
    card.setAttribute("name", "cardnumber");
    document.body.appendChild(card);
    prime(card);

    const user = document.createElement("input");
    user.type = "text";
    user.setAttribute("autocomplete", "username");
    user.setAttribute("name", "email");
    document.body.appendChild(user);
    prime(user);

    await import("../../content-src/main");

    card.dispatchEvent(new window.FocusEvent("focusin", { bubbles: true, composed: true }));

    // The one-shot focus listener is still attached after the card focus.
    const focusinRemovals = removeSpy.mock.calls.filter((c) => c[0] === "focusin");
    expect(focusinRemovals).toHaveLength(0);
    expect(open).not.toHaveBeenCalled();

    // ... so a login field focused afterwards is still detected.
    user.dispatchEvent(new window.FocusEvent("focusin", { bubbles: true, composed: true }));
    expect(open).toHaveBeenCalled();
  });
});
