import { describe, it, expect } from "vitest";
import { ttlValueToMs, SESSION_TTL_OPTIONS } from "./sessionTtl";

describe("ttlValueToMs", () => {
  it("returns 0 for '0' (lock on background)", () => {
    expect(ttlValueToMs("0")).toBe(0);
  });

  it("converts 60 minutes to ms", () => {
    expect(ttlValueToMs("60")).toBe(60 * 60 * 1000);
  });

  it("converts 1440 minutes (24h) to ms", () => {
    expect(ttlValueToMs("1440")).toBe(24 * 60 * 60 * 1000);
  });

  it("converts 10080 minutes (7d) to ms", () => {
    expect(ttlValueToMs("10080")).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it("returns default 24h for unknown value", () => {
    expect(ttlValueToMs("99999")).toBe(24 * 60 * 60 * 1000);
  });

  it("returns default 24h for empty string", () => {
    expect(ttlValueToMs("")).toBe(24 * 60 * 60 * 1000);
  });
});

describe("SESSION_TTL_OPTIONS", () => {
  it("has 4 options", () => {
    expect(SESSION_TTL_OPTIONS).toHaveLength(4);
  });

  it("includes close (0), 1h, 24h, 7d", () => {
    const values = SESSION_TTL_OPTIONS.map((o) => o.value);
    expect(values).toEqual(["0", "60", "1440", "10080"]);
  });

  it("all options have required fields", () => {
    for (const opt of SESSION_TTL_OPTIONS) {
      expect(opt).toHaveProperty("value");
      expect(opt).toHaveProperty("minutes");
      expect(opt).toHaveProperty("labelKey");
      expect(typeof opt.value).toBe("string");
      expect(typeof opt.minutes).toBe("number");
    }
  });
});