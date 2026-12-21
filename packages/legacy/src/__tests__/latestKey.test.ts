import { describe, it, expect } from "vitest";
import { deriveLegacyLatestKey, hashLegacyLatestKey, isLegacyLatestKey } from "../latestKey";
import { generateClaimSecret } from "../claimSecret";

describe("legacy latest key", () => {
  it("derives a deterministic opaque key from the claim secret, distinct per secret", () => {
    const a = generateClaimSecret();
    const b = generateClaimSecret();
    const keyA = deriveLegacyLatestKey(a);
    expect(keyA).toMatch(/^[0-9a-f]{64}$/);
    expect(deriveLegacyLatestKey(a)).toBe(keyA);
    expect(deriveLegacyLatestKey(`0x${a.toUpperCase()}`)).toBe(keyA);
    expect(deriveLegacyLatestKey(b)).not.toBe(keyA);
    expect(keyA).not.toContain(a.slice(0, 16));
    expect(isLegacyLatestKey(keyA)).toBe(true);
    expect(isLegacyLatestKey(a.slice(0, 16))).toBe(false);
    expect(hashLegacyLatestKey(keyA)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashLegacyLatestKey(keyA)).not.toBe(keyA);
  });

  it("refuses a malformed secret", () => {
    expect(() => deriveLegacyLatestKey("not-a-secret")).toThrow();
    expect(() => hashLegacyLatestKey("short")).toThrow();
  });
});
