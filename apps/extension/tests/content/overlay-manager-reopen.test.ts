import { describe, expect, it, vi, beforeEach } from "vitest";
import { setupDOM } from "../helpers/dom-mock";

describe("picker reopen after a fill closed it", () => {
  beforeEach(() => {
    setupDOM('<body><form id="a"><input id="a-user" autocomplete="username"><input id="a-password" type="password" name="password"></form></body>', "https://example.com/login");
    const get = vi.fn((_keys, cb) => { cb?.({}); return Promise.resolve({}); });
    vi.stubGlobal("chrome", { runtime: { id: "probe", lastError: null, sendMessage: vi.fn((_m, cb) => cb?.({ entries: [], locked: false })) }, storage: { local: { get, set: vi.fn(async () => {}) }, session: { get, set: vi.fn(async () => {}) } } });
  });

  it("a trusted user pointerdown on the field lifts the fill latch and re-opens the picker", async () => {
    const { overlayManager } = await import("../../content-src/overlays-v2/core/OverlayManager");
    const { noteUserFieldPointerDown } = await import("../../content-src/autosave-observer");
    const anchor = document.getElementById("a-user") as HTMLElement;

    overlayManager.open("login", { props: { anchor } });
    expect(overlayManager.getState().active.has("login")).toBe(true);

    // The fill flow closes the picker: this marks the anchor as dismissed for
    // 30 s and stamps justClosed — that is the SPA reopen blocker.
    overlayManager.close("login");

    // Without explicit user intent the latch holds.
    overlayManager.open("login", { props: { anchor } });
    expect(overlayManager.getState().active.has("login")).toBe(false);

    // A trusted pointerdown on the site field is explicit user intent
    // (e.g. switching accounts right after a fill or after an SPA navigation).
    noteUserFieldPointerDown({ isTrusted: true, target: anchor });
    overlayManager.open("login", { props: { anchor } });
    expect(overlayManager.getState().active.has("login")).toBe(true);
  });

  it("synthetic (untrusted) pointer events never lift the latch", async () => {
    const { overlayManager } = await import("../../content-src/overlays-v2/core/OverlayManager");
    const { noteUserFieldPointerDown } = await import("../../content-src/autosave-observer");
    const anchor = document.getElementById("a-password") as HTMLElement;

    overlayManager.open("login", { props: { anchor } });
    overlayManager.close("login");

    noteUserFieldPointerDown({ isTrusted: false, target: anchor });
    overlayManager.open("login", { props: { anchor } });
    expect(overlayManager.getState().active.has("login")).toBe(false);
  });
});
