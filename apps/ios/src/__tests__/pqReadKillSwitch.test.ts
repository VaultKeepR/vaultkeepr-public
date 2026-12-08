/**
 * L4, iOS side: a release bundle can never publish v5 (`__DEV__` false), and
 * the read side can be pulled back to v4 without shipping a new build.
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

declare const globalThis: { __DEV__?: boolean };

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

describe("iOS — flags off by default", () => {
  it("refuses hybrid writes in a dev build unless asked", () => {
    expect(isHybridWriteBuildAllowed()).toBe(true);
    expect(isPqHybridWriteEnabled()).toBe(false);
  });

  it("refuses hybrid writes in a release bundle, whatever the environment", () => {
    (globalThis as any).__DEV__ = false;
    vi.stubEnv("VK_PQ_HYBRID_WRITE", "1");
    expect(isHybridWriteBuildAllowed()).toBe(false);
    expect(isPqHybridWriteEnabled()).toBe(false);
    expect(() => setPqHybridWriteEnabled(true)).toThrow(/production build/);
  });

  it("keeps its reader capability false until real hardware proves it", () => {
    expect(PQ_HYBRID_READERS.ios).toBe(false);
  });

  it("can stop reading v5 without a new build", () => {
    expect(isPqHybridReadEnabled()).toBe(true);
    setPqHybridReadEnabled(false);
    expect(isPqHybridReadEnabled()).toBe(false);
  });
});
