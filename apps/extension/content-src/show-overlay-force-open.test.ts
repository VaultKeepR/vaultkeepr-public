


























import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { setupDOM } from "./test-helper";

import { overlayManager } from "./overlays-v2/core/OverlayManager";
import { invalidateEntriesCache } from "./entries-cache";

async function loadShim() {
  return import("./overlays-v2/shims/legacy");
}

describe("showOverlay — forceOpenIfEmpty (lettric signin regression)", () => {
  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();
    invalidateEntriesCache();



    (globalThis as unknown as {chrome: any;}).chrome = {
      runtime: {
        id: "test-extension-id",
        lastError: undefined,
        sendMessage: (_msg: unknown, cb: (res: unknown) => void) => {

          setTimeout(() => cb({ entries: [], locked: false }), 0);
          return true;
        },
        onMessage: { addListener: () => {}, removeListener: () => {} }
      },
      storage: { local: { get: () => {}, set: () => {} } }
    };
  });

  afterEach(() => {
    overlayManager.closeAll();
    invalidateEntriesCache();
  });

  it("opens the login overlay with no matching entries when forceOpenIfEmpty=true", async () => {
    const { showOverlay } = await loadShim();

    const result = showOverlay(
      [],
      "https://example.com",
      null,
      null,
      false,
      null,
      90,
      true
    );
    expect(result).toBe("open");




    await vi.waitFor(() => expect(overlayManager.isOpen("login")).toBe(true), {
      timeout: 2000
    });
  });

  it("still suppresses the empty overlay when forceOpenIfEmpty is false (false-positive guard)", async () => {
    const { showOverlay } = await loadShim();
    const result = showOverlay(
      [],
      "https://example.com",
      null,
      null,
      false,
      null,
      90,
      false
    );
    expect(result).toBe("open");

    await new Promise((r) => setTimeout(r, 50));


    expect(overlayManager.isOpen("login")).toBe(false);
  });

  it("bypassJustClosed=true also opens with no matching entries (inline trigger path)", async () => {
    const { showOverlay } = await loadShim();
    const result = showOverlay(
      [],
      "https://example.com",
      null,
      null,
      true,
      null,
      90,
      false
    );
    expect(result).toBe("open");
    await vi.waitFor(() => expect(overlayManager.isOpen("login")).toBe(true), {
      timeout: 2000
    });
  });
});