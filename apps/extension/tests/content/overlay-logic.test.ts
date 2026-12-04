import { describe, it, expect, beforeEach, vi } from "vitest";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";

let mock: MockChrome;

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
});

describe("Overlay cache (TTL logic)", () => {



  it("cache invalidation works", () => {
    let cachedEntries: any[] | null = null;
    let cacheTime = 0;
    const TTL = 5000;

    function invalidate() {
      cachedEntries = null;
    }

    function prewarm(entries: any[], _locked: boolean) {
      cachedEntries = entries;
      cacheTime = Date.now();
    }

    function isCacheValid(): boolean {
      return cachedEntries !== null && Date.now() - cacheTime < TTL;
    }


    expect(isCacheValid()).toBe(false);


    prewarm([{ id: "1" }], false);
    expect(isCacheValid()).toBe(true);
    expect(cachedEntries).toHaveLength(1);


    invalidate();
    expect(isCacheValid()).toBe(false);
    expect(cachedEntries).toBeNull();
  });

  it("cache expires after TTL", async () => {
    let cachedEntries: any[] | null = null;
    let cacheTime = 0;
    const TTL = 50;

    function prewarm(entries: any[], _locked: boolean) {
      cachedEntries = entries;
      cacheTime = Date.now();
    }

    function isCacheValid(): boolean {
      return cachedEntries !== null && Date.now() - cacheTime < TTL;
    }

    prewarm([{ id: "1" }], false);
    expect(isCacheValid()).toBe(true);


    await new Promise((r) => setTimeout(r, 60));
    expect(isCacheValid()).toBe(false);
  });
});

describe("Rate limiting logic", () => {

  const MAX_ATTEMPTS = 5;
  const BASE_DELAY_MS = 1000;
  const LOCKOUT_MS = 5 * 60 * 1000;

  function createRateLimiter() {
    const limits = new Map<string, {failures: number;lastFailure: number;lockedUntil?: number;}>();

    function check(address: string) {
      const key = address.toLowerCase();
      const now = Date.now();
      const entry = limits.get(key);
      if (!entry) return { allowed: true };
      if (entry.lockedUntil && now < entry.lockedUntil) {
        return { allowed: false, retryAfterMs: entry.lockedUntil - now };
      }
      if (entry.lockedUntil && now >= entry.lockedUntil) {
        limits.delete(key);
        return { allowed: true };
      }
      if (entry.failures >= MAX_ATTEMPTS) {
        entry.lockedUntil = now + LOCKOUT_MS;
        return { allowed: false, retryAfterMs: LOCKOUT_MS };
      }
      return { allowed: true };
    }

    function record(address: string, success: boolean) {
      const key = address.toLowerCase();
      if (success) {
        limits.delete(key);
        return;
      }
      const now = Date.now();
      const entry = limits.get(key) || { failures: 0, lastFailure: 0 };
      if (now - entry.lastFailure > 3600000) entry.failures = 0;
      entry.failures++;
      entry.lastFailure = now;
      if (entry.failures >= MAX_ATTEMPTS) entry.lockedUntil = now + LOCKOUT_MS;
      limits.set(key, entry);
    }

    return { check, record };
  }

  it("allows initially", () => {
    const limiter = createRateLimiter();
    expect(limiter.check("0xabc").allowed).toBe(true);
  });

  it("blocks after max failures", () => {
    const limiter = createRateLimiter();
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      limiter.record("0xabc", false);
    }
    expect(limiter.check("0xabc").allowed).toBe(false);
  });

  it("resets on success", () => {
    const limiter = createRateLimiter();
    limiter.record("0xabc", false);
    limiter.record("0xabc", false);
    limiter.record("0xabc", true);
    expect(limiter.check("0xabc").allowed).toBe(true);
  });

  it("different addresses are independent", () => {
    const limiter = createRateLimiter();
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      limiter.record("0xabc", false);
    }
    expect(limiter.check("0xabc").allowed).toBe(false);
    expect(limiter.check("0xdef").allowed).toBe(true);
  });
});