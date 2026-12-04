import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { setupDOM } from "./test-helper";

import { overlayManager } from "./overlays-v2/core/OverlayManager";
import { invalidateEntriesCache } from "./entries-cache";

async function loadShim() {
  return import("./overlays-v2/shims/legacy");
}

describe("showOverlay ghost entry filter (Unnamed entries)", () => {
  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();
    invalidateEntriesCache();

    (globalThis as unknown as { chrome: any }).chrome = {
      runtime: {
        id: "test-extension-id",
        lastError: undefined,
        sendMessage: (_msg: unknown, cb: (res: unknown) => void) => {
          setTimeout(() => cb({ entries: mockEntries, locked: false }), 0);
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

  const mockEntries: unknown[] = [];

  it("does not open when the only match has no username and no name", async () => {
    mockEntries.length = 0;
    mockEntries.push({ id: "g1", url: "https://www.linkedin.com", username: "", password: "pw" });
    const { showOverlay } = await loadShim();
    const result = showOverlay([], "https://www.linkedin.com/feed/", null, null, false, null, 100);
    expect(result).toBe("open");

    await new Promise((r) => setTimeout(r, 50));
    expect(overlayManager.isOpen("login")).toBe(false);
  });

  it("opens when at least one match has a username", async () => {
    mockEntries.length = 0;
    mockEntries.push(
      { id: "g1", url: "https://www.linkedin.com", username: "", password: "pw" },
      { id: "r1", url: "https://www.linkedin.com", username: "user@test.com", password: "pw" }
    );
    const { showOverlay } = await loadShim();
    const result = showOverlay([], "https://www.linkedin.com/feed/", null, null, false, null, 100);
    expect(result).toBe("open");

    await vi.waitFor(() => expect(overlayManager.isOpen("login")).toBe(true), {
      timeout: 2000
    });
  });

  it("opens when a match has no username but a name", async () => {
    mockEntries.length = 0;
    mockEntries.push({ id: "n1", url: "https://www.linkedin.com", name: "LinkedIn pro", password: "pw" });
    const { showOverlay } = await loadShim();
    const result = showOverlay([], "https://www.linkedin.com", null, null, false, null, 100);
    expect(result).toBe("open");

    await vi.waitFor(() => expect(overlayManager.isOpen("login")).toBe(true), {
      timeout: 2000
    });
  });
});
