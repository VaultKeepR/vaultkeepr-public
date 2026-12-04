import { describe, it, expect } from "vitest";
import {
  isVaultKeeperTab,
  sanitizeForChromeMessage,
  isIframeOriginAllowed,
  urlMatchesEntry,
  uniformRandomBg,
  generatePasswordForAlias } from
"../../background-src/utils.js";


describe("isVaultKeeperTab", () => {
  it("returns true for vaultkeepr domain", () => {
    expect(isVaultKeeperTab("https://app.vaultkeepr.xyz/page")).toBe(true);
  });

  it("returns true for vault-keeper domain", () => {
    expect(isVaultKeeperTab("https://vault-keeper.example.com")).toBe(true);
  });

  it("returns true for localhost", () => {
    expect(isVaultKeeperTab("http://localhost:3000")).toBe(true);
  });

  it("returns true for 127.0.0.1", () => {
    expect(isVaultKeeperTab("http://127.0.0.1:8080")).toBe(true);
  });

  it("returns false for external sites", () => {
    expect(isVaultKeeperTab("https://google.com")).toBe(false);
    expect(isVaultKeeperTab("https://github.com")).toBe(false);
  });

  it("returns false for empty/null/undefined", () => {
    expect(isVaultKeeperTab("")).toBe(false);
    expect(isVaultKeeperTab(null as any)).toBe(false);
    expect(isVaultKeeperTab(undefined as any)).toBe(false);
  });

  it("returns false for invalid URLs", () => {
    expect(isVaultKeeperTab("not-a-url")).toBe(false);
  });
});


describe("sanitizeForChromeMessage", () => {
  it("passes through primitives", () => {
    expect(sanitizeForChromeMessage("hello")).toBe("hello");
    expect(sanitizeForChromeMessage(42)).toBe(42);
    expect(sanitizeForChromeMessage(true)).toBe(true);
  });

  it("passes through null and undefined", () => {
    expect(sanitizeForChromeMessage(null)).toBeNull();
    expect(sanitizeForChromeMessage(undefined)).toBeUndefined();
  });

  it("sanitizes plain objects", () => {
    expect(sanitizeForChromeMessage({ a: 1, b: "x" })).toEqual({ a: 1, b: "x" });
  });

  it("removes functions", () => {
    const obj = { a: 1, fn: () => {} };
    expect(sanitizeForChromeMessage(obj)).toEqual({ a: 1 });
  });

  it("removes symbols", () => {
    const obj = { a: 1, sym: Symbol("test") };
    expect(sanitizeForChromeMessage(obj)).toEqual({ a: 1 });
  });

  it("converts BigInt to string", () => {
    const obj = { val: BigInt(123) };
    expect(sanitizeForChromeMessage(obj)).toEqual({ val: "123" });
  });

  it("handles circular references", () => {
    const obj: any = { a: 1 };
    obj.self = obj;
    const result = sanitizeForChromeMessage(obj);
    expect(result).toEqual({ a: 1 });
  });

  it("handles nested objects", () => {
    const obj = { a: { b: { c: 1 } } };
    expect(sanitizeForChromeMessage(obj)).toEqual({ a: { b: { c: 1 } } });
  });
});


describe("isIframeOriginAllowed", () => {
  it("allows http URLs", () => {
    expect(isIframeOriginAllowed("http://example.com")).toBe(true);
  });

  it("allows https URLs", () => {
    expect(isIframeOriginAllowed("https://example.com")).toBe(true);
  });

  it("rejects about:blank", () => {
    expect(isIframeOriginAllowed("about:blank")).toBe(false);
  });

  it("rejects about:srcdoc", () => {
    expect(isIframeOriginAllowed("about:srcdoc")).toBe(false);
  });

  it("rejects data: URLs", () => {
    expect(isIframeOriginAllowed("data:text/html,<h1>hi</h1>")).toBe(false);
  });

  it("rejects blob: URLs", () => {
    expect(isIframeOriginAllowed("blob:https://example.com/id")).toBe(false);
  });

  it("rejects javascript: URLs", () => {
    expect(isIframeOriginAllowed("javascript:alert(1)")).toBe(false);
  });

  it("rejects empty/null", () => {
    expect(isIframeOriginAllowed("")).toBe(false);
    expect(isIframeOriginAllowed(null as any)).toBe(false);
  });

  it("rejects non-strings", () => {
    expect(isIframeOriginAllowed(123 as any)).toBe(false);
  });
});


describe("urlMatchesEntry", () => {
  it("matches exact hostnames", () => {
    expect(urlMatchesEntry("https://example.com", "https://example.com/page")).toBe(true);
  });

  it("ignores www prefix", () => {
    expect(urlMatchesEntry("https://www.example.com", "https://example.com")).toBe(true);
    expect(urlMatchesEntry("https://example.com", "https://www.example.com")).toBe(true);
  });

  it("handles bare domain input", () => {
    expect(urlMatchesEntry("example.com", "https://example.com")).toBe(true);
  });

  it("rejects different domains", () => {
    expect(urlMatchesEntry("https://example.com", "https://google.com")).toBe(false);
  });

  it("returns false for empty/null inputs", () => {
    expect(urlMatchesEntry("", "https://example.com")).toBe(false);
    expect(urlMatchesEntry("https://example.com", "")).toBe(false);
    expect(urlMatchesEntry(null as any, "https://example.com")).toBe(false);
  });
});


describe("uniformRandomBg", () => {
  it("returns values in range [0, max)", () => {
    for (let i = 0; i < 100; i++) {
      const val = uniformRandomBg(10);
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(10);
    }
  });

  it("returns 0 for max=0 or max<=0", () => {
    expect(uniformRandomBg(0)).toBe(0);
    expect(uniformRandomBg(-5)).toBe(0);
  });

  it("returns 0 for max=1", () => {
    expect(uniformRandomBg(1)).toBe(0);
  });
});


describe("generatePasswordForAlias", () => {
  it("generates password of correct length", () => {
    const pwd = generatePasswordForAlias(20);
    expect(pwd).toHaveLength(20);
  });

  it("generates password of custom length", () => {
    const pwd = generatePasswordForAlias(32);
    expect(pwd).toHaveLength(32);
  });

  it("contains at least one uppercase letter", () => {
    const pwd = generatePasswordForAlias(20);
    expect(pwd).toMatch(/[A-Z]/);
  });

  it("contains at least one lowercase letter", () => {
    const pwd = generatePasswordForAlias(20);
    expect(pwd).toMatch(/[a-z]/);
  });

  it("contains at least one digit", () => {
    const pwd = generatePasswordForAlias(20);
    expect(pwd).toMatch(/[0-9]/);
  });

  it("contains at least one special character", () => {
    const pwd = generatePasswordForAlias(20);
    expect(pwd).toMatch(/[!@#$%&*+=?-]/);
  });

  it("only contains valid characters from the pool", () => {
    const validChars = /^[A-Za-z0-9!@#$%&*+=?-]+$/;
    for (let i = 0; i < 10; i++) {
      expect(generatePasswordForAlias(20)).toMatch(validChars);
    }
  });
});