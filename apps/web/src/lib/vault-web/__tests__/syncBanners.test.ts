import { describe, expect, it } from "vitest";
import {
  EXPIRY_WARN_THRESHOLD_MS,
  computeExpiryBannerState,
  formatExpiryRemaining
} from "../../../app/vault/screens/SyncBanners";

describe("computeExpiryBannerState", () => {
  it("hides when the parent sets visible to false", () => {
    expect(computeExpiryBannerState(false, Date.now() - 1000, Date.now())).toBe("hidden");
  });

  it("hides when no expiry timestamp is provided", () => {
    expect(computeExpiryBannerState(true, null, Date.now())).toBe("hidden");
  });

  it("reports expired at the deadline", () => {
    const now = 1_000_000;
    expect(computeExpiryBannerState(true, now, now)).toBe("expired");
    expect(computeExpiryBannerState(true, now - 1, now)).toBe("expired");
  });

  it("warns within the 24h threshold before expiry", () => {
    const now = 1_000_000;
    expect(computeExpiryBannerState(true, now + EXPIRY_WARN_THRESHOLD_MS, now)).toBe("warning");
    expect(computeExpiryBannerState(true, now + 60_000, now)).toBe("warning");
  });

  it("hides while the deadline is more than 24h away", () => {
    const now = 1_000_000;
    expect(computeExpiryBannerState(true, now + EXPIRY_WARN_THRESHOLD_MS + 1, now)).toBe("hidden");
  });
});

describe("formatExpiryRemaining", () => {
  it("formats hours and minutes", () => {
    const now = 0;
    expect(formatExpiryRemaining(2 * 3_600_000 + 5 * 60_000, now)).toBe("2h 5m");
  });

  it("drops zero minutes", () => {
    expect(formatExpiryRemaining(3 * 3_600_000, 0)).toBe("3h");
  });

  it("formats minutes only under one hour", () => {
    expect(formatExpiryRemaining(45 * 60_000, 0)).toBe("45m");
  });

  it("returns an empty string at or after expiry", () => {
    expect(formatExpiryRemaining(1000, 1000)).toBe("");
    expect(formatExpiryRemaining(1000, 2000)).toBe("");
  });
});
