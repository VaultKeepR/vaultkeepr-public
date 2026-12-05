import { describe, expect, it } from "vitest";
import { REDACTED, redactValues } from "./redact.js";

describe("redactValues", () => {
  it("returns the text unchanged when no value is known", () => {
    expect(redactValues("hello", [])).toBe("hello");
  });

  it("replaces every occurrence of every known value", () => {
    const out = redactValues("token=abc123456 and again abc123456", [
      "abc123456"
    ]);
    expect(out).not.toContain("abc123456");
    expect(out).toBe(`token=${REDACTED} and again ${REDACTED}`);
  });

  it("replaces the longest value first so a nested value is not split", () => {
    const out = redactValues("value sk-live-abcdefgh here", [
      "sk-live-abcdefgh",
      "sk-live"
    ]);
    expect(out).toBe(`value ${REDACTED} here`);
  });

  it("ignores empty values, which would otherwise destroy the text", () => {
    expect(redactValues("plain text", [""])).toBe("plain text");
  });

  it("compares as plain substrings, not as a pattern", () => {
    expect(redactValues("a.b.c", ["a.b"])).toBe(`${REDACTED}.c`);
  });
});
