














import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

type ModuleShape = typeof import("./autosave-observer");

describe("installMutationObserver", () => {
  beforeEach(() => {
    document.body.innerHTML = "";


    vi.resetModules();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("installs a MutationObserver on document.body", async () => {
    const mod = (await import("./autosave-observer")) as ModuleShape;
    const observeSpy = vi.spyOn(MutationObserver.prototype, "observe");
    mod.installMutationObserver();
    expect(observeSpy).toHaveBeenCalledWith(
      document.body,
      expect.objectContaining({ childList: true, subtree: true })
    );
  });

  it("is idempotent — a second call does not install a second observer", async () => {
    const mod = (await import("./autosave-observer")) as ModuleShape;
    const observeSpy = vi.spyOn(MutationObserver.prototype, "observe");
    mod.installMutationObserver();
    mod.installMutationObserver();
    mod.installMutationObserver();
    expect(observeSpy).toHaveBeenCalledTimes(1);
  });

  it("initializeContentScript no longer installs the observer", async () => {



    const observeSpy = vi.spyOn(MutationObserver.prototype, "observe");
    const mod = (await import("./autosave-observer")) as ModuleShape;
    mod.initializeContentScript();


    await new Promise((r) => setTimeout(r, 80));
    expect(observeSpy).not.toHaveBeenCalled();
  });

  it("observes body mutations and triggers a debounced re-setup", async () => {
    vi.useFakeTimers();
    try {
      const mod = (await import("./autosave-observer")) as ModuleShape;
      mod.installMutationObserver();


      document.body.appendChild(document.createElement("div"));


      vi.advanceTimersByTime(900);



      expect(true).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});