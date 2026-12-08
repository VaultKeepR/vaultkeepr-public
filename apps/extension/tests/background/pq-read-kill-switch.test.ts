/**
 * L4, extension side: v5 stays read-only-by-default-on with a kill switch, and
 * the service worker never publishes one until someone opts in on this machine.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PQ_HYBRID_READERS,
  isPqHybridReadEnabled,
  isPqHybridWriteEnabled,
  setPqHybridReadEnabled,
  setPqHybridWriteEnabled
} from "@vaultkeepr/core";

beforeEach(() => {
  vi.unstubAllEnvs();
  setPqHybridWriteEnabled(null);
  setPqHybridReadEnabled(null);
});

afterEach(() => {
  vi.unstubAllEnvs();
  setPqHybridWriteEnabled(null);
  setPqHybridReadEnabled(null);
});

describe("extension — flags off by default", () => {
  it("never writes v5 without an explicit opt-in", () => {
    expect(isPqHybridWriteEnabled()).toBe(false);
  });

  it("declares itself a reader of v5", () => {
    expect(PQ_HYBRID_READERS.extension).toBe(true);
  });

  it("honours the read kill switch", () => {
    expect(isPqHybridReadEnabled()).toBe(true);
    vi.stubEnv("VK_PQ_HYBRID_READ", "0");
    expect(isPqHybridReadEnabled()).toBe(false);
  });

  it("refuses the write opt-in in a production build", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VK_PQ_HYBRID_WRITE", "1");
    expect(isPqHybridWriteEnabled()).toBe(false);
    expect(() => setPqHybridWriteEnabled(true)).toThrow(/production build/);
  });
});
