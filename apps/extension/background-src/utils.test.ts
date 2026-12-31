import { describe, it, expect } from "vitest";
import {
  isVaultKeeperTab,
  sanitizeForChromeMessage,
  isIframeOriginAllowed,
  urlMatchesEntry,
  uniformRandomBg,
  generatePasswordForAlias,
  stableEntryId,
  WC_SIGN_TIMEOUT_MS } from
"./utils";

describe("isVaultKeeperTab", () => {
  it("detects vaultkeepr domain", () => {
    expect(isVaultKeeperTab("https://app.vaultkeepr.xyz")).toBe(true);
  });

  it("detects vault-keeper domain", () => {
    expect(isVaultKeeperTab("https://vault-keeper.example.com")).toBe(true);
  });

  it("detects localhost", () => {
    expect(isVaultKeeperTab("http://localhost:3000")).toBe(true);
    expect(isVaultKeeperTab("http://127.0.0.1:3000")).toBe(true);
  });

  it("returns false for other domains", () => {
    expect(isVaultKeeperTab("https://github.com")).toBe(false);
  });

  it("returns false for empty/null", () => {
    expect(isVaultKeeperTab("")).toBe(false);
    expect(isVaultKeeperTab(null as any)).toBe(false);
  });
});

describe("sanitizeForChromeMessage (background)", () => {
  it("removes circular references", () => {
    const a: any = { x: 1 };
    a.self = a;
    const result = sanitizeForChromeMessage(a) as any;
    expect(result.x).toBe(1);
  });

  it("passes primitives", () => {
    expect(sanitizeForChromeMessage("test")).toBe("test");
    expect(sanitizeForChromeMessage(42)).toBe(42);
  });

  it("returns null/undefined as-is", () => {
    expect(sanitizeForChromeMessage(null)).toBeNull();
    expect(sanitizeForChromeMessage(undefined)).toBeUndefined();
  });
});

describe("isIframeOriginAllowed", () => {
  it("allows https URLs", () => {
    expect(isIframeOriginAllowed("https://example.com")).toBe(true);
  });

  it("allows http URLs", () => {
    expect(isIframeOriginAllowed("http://example.com")).toBe(true);
  });

  it("rejects about:blank", () => {
    expect(isIframeOriginAllowed("about:blank")).toBe(false);
  });

  it("rejects about:srcdoc", () => {
    expect(isIframeOriginAllowed("about:srcdoc")).toBe(false);
  });

  it("rejects data: URLs", () => {
    expect(isIframeOriginAllowed("data:text/html,<h1>Hi</h1>")).toBe(false);
  });

  it("rejects blob: URLs", () => {
    expect(isIframeOriginAllowed("blob:https://example.com/abc")).toBe(false);
  });

  it("rejects javascript: URLs", () => {
    expect(isIframeOriginAllowed("javascript:alert(1)")).toBe(false);
  });

  it("rejects empty/null", () => {
    expect(isIframeOriginAllowed("")).toBe(false);
    expect(isIframeOriginAllowed(null as any)).toBe(false);
  });
});

describe("urlMatchesEntry", () => {
  it("matches exact hostname", () => {
    expect(urlMatchesEntry("https://github.com", "https://github.com")).toBe(true);
  });

  it("ignores www prefix", () => {
    expect(urlMatchesEntry("https://github.com", "https://www.github.com")).toBe(true);
  });

  it("matches subdomain of entry", () => {
    expect(urlMatchesEntry("https://github.com", "https://gist.github.com")).toBe(true);
  });

  it("matches entry subdomain of page", () => {
    expect(urlMatchesEntry("https://mail.google.com", "https://google.com")).toBe(true);
  });

  it("returns false for different domains", () => {
    expect(urlMatchesEntry("https://github.com", "https://gitlab.com")).toBe(false);
  });

  it("returns false for empty inputs", () => {
    expect(urlMatchesEntry("", "https://github.com")).toBe(false);
    expect(urlMatchesEntry("https://github.com", "")).toBe(false);
  });

  it("handles URLs without protocol", () => {
    expect(urlMatchesEntry("github.com", "https://github.com")).toBe(true);
  });

  it("exactHost option refuses sibling subdomains but keeps www equivalence", () => {
    expect(urlMatchesEntry("https://example.com", "https://www.example.com/login", { exactHost: true })).toBe(true);
    expect(urlMatchesEntry("https://example.com", "https://accounts.example.com/login", { exactHost: true })).toBe(false);
    expect(urlMatchesEntry("https://example.com", "https://accounts.example.com/login")).toBe(true);
  });
});

describe("uniformRandomBg", () => {
  it("returns values in range [0, max)", () => {
    for (let i = 0; i < 100; i++) {
      const v = uniformRandomBg(10);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(10);
    }
  });

  it("returns 0 for max <= 0", () => {
    expect(uniformRandomBg(0)).toBe(0);
    expect(uniformRandomBg(-5)).toBe(0);
  });

  it("returns 0 for max=1", () => {
    expect(uniformRandomBg(1)).toBe(0);
  });
});

describe("generatePasswordForAlias", () => {
  it("generates password of default length 20", () => {
    const pw = generatePasswordForAlias();
    expect(pw).toHaveLength(20);
  });

  it("generates password of custom length", () => {
    const pw = generatePasswordForAlias(32);
    expect(pw).toHaveLength(32);
  });

  it("contains at least one uppercase", () => {
    const pw = generatePasswordForAlias(50);
    expect(pw).toMatch(/[A-Z]/);
  });

  it("contains at least one lowercase", () => {
    const pw = generatePasswordForAlias(50);
    expect(pw).toMatch(/[a-z]/);
  });

  it("contains at least one digit", () => {
    const pw = generatePasswordForAlias(50);
    expect(pw).toMatch(/[0-9]/);
  });

  it("contains at least one symbol", () => {
    const pw = generatePasswordForAlias(50);
    expect(pw).toMatch(/[!@#$%&*+=?-]/);
  });

  it("all passwords are unique (statistical)", () => {
    const passwords = new Set(Array.from({ length: 20 }, () => generatePasswordForAlias()));
    expect(passwords.size).toBe(20);
  });
});

describe("stableEntryId (Fix 2 / R5)", () => {
  it("is deterministic for the same content", () => {
    const d = { url: "example.com", username: "alice", password: "pw" };
    expect(stableEntryId(d)).toBe(stableEntryId(d));
  });

  it("produces different ids for different content", () => {
    const a = stableEntryId({ url: "a.com", username: "u", password: "p" });
    const b = stableEntryId({ url: "b.com", username: "u", password: "p" });
    expect(a).not.toBe(b);
  });

  it("is stable across re-applies (idempotent add)", () => {
    const op = { url: "example.com", username: "alice", password: "pw" };
    const id1 = stableEntryId(op);
    const id2 = stableEntryId({ ...op });
    expect(id1).toBe(id2);
  });

  it("handles missing/undefined fields", () => {
    expect(stableEntryId({})).toBe(stableEntryId({}));
    expect(stableEntryId(undefined as any)).toBe(stableEntryId(undefined as any));
  });
});

describe("WC_SIGN_TIMEOUT_MS", () => {
  it("is 120 seconds", () => {
    expect(WC_SIGN_TIMEOUT_MS).toBe(120_000);
  });
});