import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The self-test is dev-only code, so the suite has to say it is running in one.
 * The real Argon2id is used, because the fixtures were sealed with it: this is
 * also the derivation the extension registers in `lib/argon2Setup.ts`.
 */
(globalThis as any).__DEV__ = true;

import { isPqHybridWriteEnabled, setPqHybridWriteEnabled } from "@vaultkeepr/core";
import { PQ_SELF_TEST_STEP_COUNT, runPqSelfTest, type PqSelfTestProgress } from "./pqSelfTest";

describe("extension pqSelfTest", () => {
  beforeEach(() => {
    (globalThis as any).__DEV__ = true;
    setPqHybridWriteEnabled(null);
  });

  it("runs every post-quantum step green", async () => {
    const report = await runPqSelfTest();

    const failed = report.steps.filter((s) => s.status !== "PASS");
    expect(failed.map((s) => `${s.id}: ${s.detail}`)).toEqual([]);
    expect(report.failed).toBe(0);
    expect(report.steps.length).toBe(PQ_SELF_TEST_STEP_COUNT);
  }, 180000);

  it("reports progress and timings for every step", async () => {
    const progress: PqSelfTestProgress[] = [];
    const report = await runPqSelfTest({
      onProgress: (entry) => progress.push(entry)
    });

    const starts = progress.filter((p) => p.phase === "start");
    const ends = progress.filter((p) => p.phase === "end");
    expect(starts.map((p) => p.index)).toEqual(report.steps.map((_, i) => i + 1));
    expect(ends.length).toBe(starts.length);
    // Every step carries a duration, so a slow one is visible as a number.
    expect(ends.every((p) => typeof p.ms === "number" && p.ms >= 0)).toBe(true);
    expect(report.slowest?.id).toBeTruthy();
    expect(report.slowest?.ms).toBeGreaterThanOrEqual(0);
  }, 180000);

  it("derives each password and salt once, and reuses the key afterwards", async () => {
    const report = await runPqSelfTest();

    // The scenario opens several payloads with the same password and salt; the
    // cache is what keeps the run short.
    expect(report.kdf.reused).toBeGreaterThan(0);
    expect(report.kdf.computed).toBeLessThan(report.steps.length);
    expect(report.kdf.slowestMs).toBeGreaterThan(0);
  }, 180000);

  it("uses the derivation it is given, once per distinct password and salt", async () => {
    const spy = vi.fn(async (password: string, salt: Uint8Array) => {
      const { deriveKeyFromPasswordArgon2 } = await import("@vaultkeepr/core");
      return deriveKeyFromPasswordArgon2(password, salt);
    });

    const report = await runPqSelfTest({ deriveKey: spy });

    expect(report.failed).toBe(0);
    expect(spy.mock.calls.length).toBe(report.kdf.computed);
    const pairs = spy.mock.calls.map(
      ([password, salt]) =>
      `${password}|${Array.from(salt as Uint8Array, (b) => b.toString(16).padStart(2, "0")).join("")}`
    );
    expect(new Set(pairs).size).toBe(pairs.length);
  }, 240000);

  it("puts the write flag back where it found it", async () => {
    setPqHybridWriteEnabled(false);
    await runPqSelfTest();
    expect(isPqHybridWriteEnabled()).toBe(false);

    setPqHybridWriteEnabled(true);
    await runPqSelfTest();
    expect(isPqHybridWriteEnabled()).toBe(true);
  }, 240000);

  it("refuses to run outside a development build", async () => {
    (globalThis as any).__DEV__ = false;
    await expect(runPqSelfTest()).rejects.toThrow(/only runs in a development build/);
  });
});

describe("extension pqSelfTest isolation", () => {
  beforeAll(() => {
    (globalThis as any).__DEV__ = true;
  });

  it("touches no extension storage, IPFS or network during a run", async () => {
    const storageGet = vi.fn();
    const fetchSpy = vi.fn();
    const originalStorage = (globalThis as any).chrome?.storage;
    const originalFetch = globalThis.fetch;
    (globalThis as any).chrome = { ...(globalThis as any).chrome, storage: { local: { get: storageGet, set: vi.fn() } } };
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    try {
      const report = await runPqSelfTest();
      expect(report.failed).toBe(0);
      expect(storageGet).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
      if (originalStorage === undefined) {
        delete (globalThis as any).chrome;
      } else {
        (globalThis as any).chrome = { ...(globalThis as any).chrome, storage: originalStorage };
      }
    }
  }, 180000);
});
