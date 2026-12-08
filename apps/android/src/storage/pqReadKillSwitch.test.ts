/**
 * L4, Android side: same promises as iOS, checked through the core gate the
 * storage layer uses.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PQ_HYBRID_READERS,
  isHybridWriteBuildAllowed,
  isPqHybridReadEnabled,
  isPqHybridWriteEnabled,
  setPqHybridReadEnabled,
  setPqHybridWriteEnabled
} from "@vaultkeepr/core";

beforeEach(() => {
  (globalThis as any).__DEV__ = true;
  vi.unstubAllEnvs();
  setPqHybridWriteEnabled(null);
  setPqHybridReadEnabled(null);
});

afterEach(() => {
  (globalThis as any).__DEV__ = true;
  vi.unstubAllEnvs();
  setPqHybridWriteEnabled(null);
  setPqHybridReadEnabled(null);
});

describe("Android — flags off by default", () => {
  it("refuses hybrid writes in a dev build unless asked", () => {
    expect(isHybridWriteBuildAllowed()).toBe(true);
    expect(isPqHybridWriteEnabled()).toBe(false);
  });

  it("refuses hybrid writes in a release bundle", () => {
    (globalThis as any).__DEV__ = false;
    vi.stubEnv("VK_PQ_HYBRID_WRITE", "1");
    expect(isPqHybridWriteEnabled()).toBe(false);
    expect(() => setPqHybridWriteEnabled(true)).toThrow(/production build/);
  });

  it("keeps its reader capability false until real hardware proves it", () => {
    expect(PQ_HYBRID_READERS.android).toBe(false);
  });

  it("can stop reading v5 without a new build", () => {
    setPqHybridReadEnabled(false);
    expect(isPqHybridReadEnabled()).toBe(false);
    setPqHybridReadEnabled(null);
    expect(isPqHybridReadEnabled()).toBe(true);
  });
});
