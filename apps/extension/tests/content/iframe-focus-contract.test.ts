import { beforeEach, describe, expect, it } from "vitest";
import { setupDOM } from "../helpers/dom-mock";
import { isIframeLoginField, notifyIframeFieldFocused } from "../../content-src/iframe-detector";
import { getActiveLoginAnchor, setActiveLoginAnchor } from "../../content-src/utils";

beforeEach(() => setupDOM('<body></body>', "https://example.com/login"));
function field(attributes: Record<string, string>) {
  const el = document.createElement("input");
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  document.body.appendChild(el);
  Object.defineProperty(el, "offsetWidth", { value: 200 });
  Object.defineProperty(el, "offsetHeight", { value: 30 });
  el.getBoundingClientRect = () => ({ width: 200, height: 30, top: 30, bottom: 60, left: 20, right: 220, x: 20, y: 30, toJSON() {} });
  return el;
}

describe("iframe field qualification uses the canonical credential contract", () => {
  it("recognizes sectioned username/webauthn tokens even when native autocomplete is empty", () => {
    const el = field({ autocomplete: "section-login username webauthn" });
    Object.defineProperty(el, "autocomplete", { get: () => "" });
    expect(isIframeLoginField(el)).toBe(true);
  });

  it("retains the captured iframe target after the top-frame picker takes focus", () => {
    setActiveLoginAnchor(null);
    const el = field({ autocomplete: "username", id: "captured-iframe-user" });
    el.focus();
    notifyIframeFieldFocused(el, "login");
    el.blur();
    expect(document.activeElement).toBe(document.body);
    expect(getActiveLoginAnchor()).toBe(el);
  });

  it("reopens the picker when the user clicks the field again right after a fill", async () => {
    const { setupOverlayTriggers, scheduleOverlayOnLoginField, noteUserFieldPointerDown } = await import("../../content-src/autosave-observer");
    const shim = await import("../../content-src/overlays-v2/shims/legacy");
    const utils = await import("../../content-src/utils");
    const open = vi.spyOn(shim, "onLoginFieldInteraction").mockReturnValue("open");
    vi.useFakeTimers();
    setupOverlayTriggers();
    const anchor = field({ type: "password", name: "password", id: "relatch-anchor" });
    anchor.getBoundingClientRect = () => ({ width: 200, height: 30, top: 40, bottom: 70, left: 20, right: 220, x: 20, y: 40, toJSON() {} } as DOMRect);
    utils.setJustFilledFromOverlay(true);

    // Without a user pointerdown the post-fill latch still suppresses.
    scheduleOverlayOnLoginField(anchor);
    await vi.advanceTimersByTimeAsync(40);
    expect(open).not.toHaveBeenCalled();

    // A trusted pointerdown on the field itself is explicit user intent.
    noteUserFieldPointerDown({ isTrusted: true, target: anchor });
    scheduleOverlayOnLoginField(anchor);
    await vi.advanceTimersByTimeAsync(40);
    expect(open).toHaveBeenCalledOnce();
    expect(open.mock.calls[0][3]).toBe(anchor);
    vi.useRealTimers();
  });

  it("does not restore login eligibility to an opted-out password", () => {
    const el = field({ type: "password", name: "password", "data-vaultkeepr-ignore": "true" });
    expect(isIframeLoginField(el)).toBe(false);
  });
});
