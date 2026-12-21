/**
 * L4, web side: the browser client reads v5 but can be pulled back to v4 by the
 * kill switch, and it never writes v5 without an explicit opt-in.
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

describe("web — flags off by default", () => {
  it("never writes v5 without an opt-in", () => {
    expect(isPqHybridWriteEnabled()).toBe(false);
  });

  it("declares itself a reader of v5", () => {
    expect(PQ_HYBRID_READERS.web).toBe(true);
  });

  it("honours the read kill switch", () => {
    vi.stubEnv("VK_PQ_HYBRID_READ", "0");
    expect(isPqHybridReadEnabled()).toBe(false);
  });

  it("refuses the write opt-in in a production build", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VK_PQ_HYBRID_WRITE", "1");
    expect(isPqHybridWriteEnabled()).toBe(false);
  });
});
