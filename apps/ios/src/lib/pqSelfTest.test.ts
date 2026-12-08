import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The self-test is dev-only code, so the suite has to say it is running in one.
 * The real Argon2id is used, because the fixtures were sealed with it. On a
 * device the panel injects the app's Argon2 WebView instead, which is why one
 * test here checks the injected derivation is the one that gets called.
 */
(globalThis as any).__DEV__ = true;

import { isPqHybridWriteEnabled, setPqHybridWriteEnabled } from "@vaultkeepr/core";
import { runPqSelfTest, type PqSelfTestProgress } from "./pqSelfTest";

describe("pqSelfTest", () => {
  beforeEach(() => {
    (globalThis as any).__DEV__ = true;
    setPqHybridWriteEnabled(null);
  });

  it("runs every post-quantum step green", async () => {
    const report = await runPqSelfTest();

    const failed = report.steps.filter((s) => s.status !== "PASS");
    expect(failed.map((s) => `${s.id}: ${s.detail}`)).toEqual([]);
    expect(report.failed).toBe(0);
    expect(report.steps.length).toBeGreaterThanOrEqual(12);
  }, 120000);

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
  }, 120000);

  it("derives each password and salt once, and reuses the key afterwards", async () => {
    const report = await runPqSelfTest();

    // The scenario opens several payloads with the same password and salt; the
    // cache is what keeps the run short on a device.
    expect(report.kdf.reused).toBeGreaterThan(0);
    expect(report.kdf.computed).toBeLessThan(report.steps.length);
    expect(report.kdf.slowestMs).toBeGreaterThan(0);
  }, 120000);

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
