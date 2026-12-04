import { describe, it, expect, vi } from "vitest";
import { setupDOM } from "../helpers/dom-mock";

beforeEach(() => {
  setupDOM();
});

describe("phishing-data.ts", () => {
  it("checkPhishingDomain returns false for empty hostname", async () => {
    const { checkPhishingDomain } = await import("../../content-src/phishing-data");
    expect(checkPhishingDomain("")).toEqual({ isPhishing: false, type: null });
  });

  it("checkPhishingDomain detects a known blacklisted domain", async () => {
    const { checkPhishingDomain, getPhishingConfig } = await import("../../content-src/phishing-data");
    await getPhishingConfig();
    const result = checkPhishingDomain("metamask.pro");
    expect(result.isPhishing).toBe(true);
    expect(result.type).toBe("blocklist");
  });

  it("checkPhishingDomain returns false for whitelisted domain", async () => {
    const { checkPhishingDomain, getPhishingConfig } = await import("../../content-src/phishing-data");
    await getPhishingConfig();
    const result = checkPhishingDomain("metamask.io");
    expect(result.isPhishing).toBe(false);
  });

  it("checkPhishingDomain strips www prefix", async () => {
    const { checkPhishingDomain, getPhishingConfig } = await import("../../content-src/phishing-data");
    await getPhishingConfig();
    const result = checkPhishingDomain("www.metamask.pro");
    expect(result.isPhishing).toBe(true);
  });

  it("getPhishingStats returns counts", async () => {
    const { getPhishingStats, getPhishingConfig } = await import("../../content-src/phishing-data");
    await getPhishingConfig();
    const stats = getPhishingStats();
    expect(stats.blocked).toBeGreaterThan(0);
    expect(stats.fuzzy).toBeGreaterThan(0);
  });

  it("fuzzy detection catches typosquatting", async () => {
    const { checkPhishingDomain, getPhishingConfig } = await import("../../content-src/phishing-data");
    await getPhishingConfig();

    const result = checkPhishingDomain("metamasq.io");
    expect(result.isPhishing).toBe(true);
    expect(result.type).toBe("fuzzy");
  });

  it("refreshPhishingConfig loads the bundled config locally (no fetch)", async () => {
    const { refreshPhishingConfig, getPhishingConfig } = await import("../../content-src/phishing-data");


    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await getPhishingConfig();
    const result = await refreshPhishingConfig();
    expect(result).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});