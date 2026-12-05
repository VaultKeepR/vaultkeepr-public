import { describe, expect, it } from "vitest";
import { urlMatches } from "../../content-src/utils";
import { urlMatchesEntry } from "../../background-src/utils.js";

describe("credential origin policy parity", () => {
  it.each([
    ["https://example.com", "https://www.example.com/login", true],
    ["https://example.com", "https://accounts.example.com/login", true],
    ["https://login.example.com", "https://accounts.example.com/login", true],
    ["example.com", "https://accounts.example.com/login", true],
    ["https://alice.github.io", "https://bob.github.io/login", false],
    ["https://example.com", "https://example.com.attacker.invalid/login", false],
    ["javascript:void(0)", "https://example.com/login", false],
    ["https://", "https://example.com/login", false],
  ])("uses the same safe match for %s → %s", (entry, page, expected) => {
    expect(urlMatches({ url: entry }, page)).toBe(expected);
    expect(urlMatchesEntry(entry, page)).toBe(expected);
  });
});
