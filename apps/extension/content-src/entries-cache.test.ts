import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

describe("entries-cache without chrome global", () => {
  const hadChrome = "chrome" in globalThis;
  const originalChrome = (globalThis as unknown as { chrome?: unknown }).chrome;

  beforeEach(() => {
    vi.resetModules();
    delete (globalThis as unknown as { chrome?: unknown }).chrome;
  });

  afterEach(() => {
    if (hadChrome) {
      (globalThis as unknown as { chrome?: unknown }).chrome = originalChrome;
    }
  });

  it("getCachedEntries is a no-op when chrome is undefined", async () => {
    const { getCachedEntries } = await import("./entries-cache");
    const cb = vi.fn();
    expect(() => getCachedEntries(cb)).not.toThrow();
    expect(cb).not.toHaveBeenCalled();
  });

  it("prefetchEntries is a no-op when chrome is undefined", async () => {
    const { prefetchEntries } = await import("./entries-cache");
    expect(() => prefetchEntries()).not.toThrow();
  });
});
