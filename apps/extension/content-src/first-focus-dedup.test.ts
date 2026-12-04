






















import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { setupDOM, makeInput } from "../tests/helpers/dom-mock";

type ModuleShape = typeof import("./autosave-observer");

describe("focus dedup — 1st focus path (v1.7.1)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    vi.resetModules();
  });

  afterEach(() => {
    try {
      delete (window as unknown as {__vkFirstFocusHandled?: boolean;}).
      __vkFirstFocusHandled;
    } catch {

    }
    vi.restoreAllMocks();
  });

  it("per-field focus listener bails when __vkFirstFocusHandled is set", async () => {

    (window as unknown as {__vkFirstFocusHandled?: boolean;}).__vkFirstFocusHandled =
    true;
    const mod = (await import("./autosave-observer")) as ModuleShape;
    mod.setupOverlayTriggers();
    const pw = makeInput({ type: "password", name: "pw" });

    const { overlayManager } = await import("./overlays-v2/core/OverlayManager");
    const openSpy = vi.spyOn(overlayManager, "open");
    pw.dispatchEvent(new Event("focus", { bubbles: false }));

    expect(openSpy).toHaveBeenCalledTimes(0);
  });

  it("per-field focus listener proceeds when the flag is cleared", async () => {

    const mod = (await import("./autosave-observer")) as ModuleShape;
    mod.setupOverlayTriggers();
    const pw = makeInput({ type: "password", name: "pw" });
    const { overlayManager } = await import("./overlays-v2/core/OverlayManager");
    const openSpy = vi.spyOn(overlayManager, "open");


    pw.dispatchEvent(new Event("focus", { bubbles: false }));





    expect(
      (window as unknown as {__vkFirstFocusHandled?: boolean;}).
      __vkFirstFocusHandled
    ).toBeFalsy();
    expect(openSpy).toHaveBeenCalledTimes(0);
  });

  it("document-level focusin handler bails when the flag is set", async () => {
    (window as unknown as {__vkFirstFocusHandled?: boolean;}).__vkFirstFocusHandled =
    true;
    const mod = (await import("./autosave-observer")) as ModuleShape;
    mod.setupOverlayTriggers();
    const pw = makeInput({ type: "password", name: "pw" });
    const { overlayManager } = await import("./overlays-v2/core/OverlayManager");
    const openSpy = vi.spyOn(overlayManager, "open");



    pw.dispatchEvent(new Event("focusin", { bubbles: true }));
    expect(openSpy).toHaveBeenCalledTimes(0);

    await Promise.resolve();
    expect(
      (window as unknown as {__vkFirstFocusHandled?: boolean;}).
      __vkFirstFocusHandled
    ).toBeFalsy();
  });
});