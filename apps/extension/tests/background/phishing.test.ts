import { describe, it, expect, beforeEach } from "vitest";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";

let mock: MockChrome;

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
});





describe("Phishing config integrity", () => {



  function verifyConfigIntegrity(config: any): boolean {
    if (!config || typeof config !== "object") return false;
    if (!Array.isArray(config.blacklist) || config.blacklist.length < 10) return false;
    if (!Array.isArray(config.whitelist)) return false;
    if (!Array.isArray(config.fuzzylist)) return false;
    if (typeof config.tolerance !== "number") return false;
    if (!config.blacklist.every((e: any) => typeof e === "string")) return false;
    return true;
  }

  it("accepts a valid config", () => {
    expect(verifyConfigIntegrity({
      blacklist: Array(20).fill("evil.com"),
      whitelist: ["good.com"],
      fuzzylist: ["meta-mask.io"],
      tolerance: 1
    })).toBe(true);
  });

  it("rejects null/undefined", () => {
    expect(verifyConfigIntegrity(null)).toBe(false);
    expect(verifyConfigIntegrity(undefined)).toBe(false);
  });

  it("rejects config with too few blacklist entries", () => {
    expect(verifyConfigIntegrity({
      blacklist: ["a.com", "b.com"],
      whitelist: [],
      fuzzylist: [],
      tolerance: 1
    })).toBe(false);
  });

  it("rejects config with non-array blacklist", () => {
    expect(verifyConfigIntegrity({
      blacklist: "not-an-array",
      whitelist: [],
      fuzzylist: [],
      tolerance: 1
    })).toBe(false);
  });

  it("rejects config with non-number tolerance", () => {
    expect(verifyConfigIntegrity({
      blacklist: Array(15).fill("evil.com"),
      whitelist: [],
      fuzzylist: [],
      tolerance: "1"
    })).toBe(false);
  });

  it("rejects config with non-string blacklist entries", () => {
    expect(verifyConfigIntegrity({
      blacklist: [123, 456, ...Array(18).fill("evil.com")],
      whitelist: [],
      fuzzylist: [],
      tolerance: 1
    })).toBe(false);
  });
});

describe("Levenshtein distance (phishing fuzzy matching)", () => {

  function levenshtein(a: string, b: string): number {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    let curr = new Array(b.length + 1);
    for (let i = 1; i <= a.length; i++) {
      curr[0] = i;
      for (let j = 1; j <= b.length; j++) {
        curr[j] = Math.min(
          prev[j] + 1,
          curr[j - 1] + 1,
          prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
        );
      }
      [prev, curr] = [curr, prev];
    }
    return prev[b.length];
  }

  it("returns 0 for identical strings", () => {
    expect(levenshtein("abc", "abc")).toBe(0);
  });

  it("calculates distance for single char diff", () => {
    expect(levenshtein("abc", "adc")).toBe(1);
  });

  it("calculates distance for insertions", () => {
    expect(levenshtein("cat", "cart")).toBe(1);
  });

  it("calculates distance for deletions", () => {
    expect(levenshtein("cart", "cat")).toBe(1);
  });

  it("calculates distance for multiple edits", () => {
    expect(levenshtein("kitten", "sitting")).toBe(3);
  });

  it("returns 0 for empty strings", () => {
    expect(levenshtein("", "")).toBe(0);
  });

  it("returns string length when one is empty", () => {
    expect(levenshtein("abc", "")).toBe(3);
    expect(levenshtein("", "xyz")).toBe(3);
  });
});