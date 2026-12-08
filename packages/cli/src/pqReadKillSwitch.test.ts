/**
 * L4, CLI side: the tool reads v5 but can be told to stop, and it never writes
 * v5 outside an explicit opt-in.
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

describe("CLI — flags off by default", () => {
  it("never writes v5 without VK_PQ_HYBRID_WRITE=1", () => {
    expect(isPqHybridWriteEnabled()).toBe(false);
    vi.stubEnv("VK_PQ_HYBRID_WRITE", "1");
    expect(isPqHybridWriteEnabled()).toBe(true);
  });

  it("declares itself a reader of v5", () => {
    expect(PQ_HYBRID_READERS.cli).toBe(true);
  });

  it("honours VK_PQ_HYBRID_READ=0", () => {
    vi.stubEnv("VK_PQ_HYBRID_READ", "0");
    expect(isPqHybridReadEnabled()).toBe(false);
  });

  it("refuses the write path in a production build", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VK_PQ_HYBRID_WRITE", "1");
    expect(isPqHybridWriteEnabled()).toBe(false);
  });
});
