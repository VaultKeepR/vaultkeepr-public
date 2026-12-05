import { describe, it, expect } from "vitest";
import { urlMatchesAllowedPrefixes } from "./agent-url-allowlist";

describe("agent URL allowlist", () => {
  const prefixes = ["https://api.github.com", "https://api.stripe.com/v1"];

  it("accepts a URL on an allowed origin", () => {
    expect(urlMatchesAllowedPrefixes("https://api.github.com/user", prefixes)).toBe(true);
    expect(urlMatchesAllowedPrefixes("https://api.github.com/", prefixes)).toBe(true);
  });

  it("accepts a URL under an allowed path prefix", () => {
    expect(urlMatchesAllowedPrefixes("https://api.stripe.com/v1/charges", prefixes)).toBe(true);
    expect(urlMatchesAllowedPrefixes("https://api.stripe.com/v1", prefixes)).toBe(true);
  });

  it("refuses another origin", () => {
    expect(urlMatchesAllowedPrefixes("https://evil.example.com/user", prefixes)).toBe(false);
    expect(urlMatchesAllowedPrefixes("https://api.github.com.evil.example/user", prefixes)).toBe(false);
  });

  it("refuses a path outside an allowed path prefix", () => {
    expect(urlMatchesAllowedPrefixes("https://api.stripe.com/v2/charges", prefixes)).toBe(false);
    // "/v1x" must not be treated as under "/v1".
    expect(urlMatchesAllowedPrefixes("https://api.stripe.com/v1x", prefixes)).toBe(false);
  });

  it("refuses everything when no prefix matches or the list is empty", () => {
    expect(urlMatchesAllowedPrefixes("https://api.github.com/user", [])).toBe(false);
    expect(urlMatchesAllowedPrefixes("not a url", prefixes)).toBe(false);
  });

  it("ignores a malformed prefix without widening the list", () => {
    expect(
      urlMatchesAllowedPrefixes("https://api.github.com/user", [
        "not-a-url",
        "https://api.github.com"
      ])
    ).toBe(true);
    expect(urlMatchesAllowedPrefixes("https://api.github.com/user", ["not-a-url"])).toBe(false);
  });

  it("ignores query and fragment when matching origin and path", () => {
    expect(
      urlMatchesAllowedPrefixes("https://api.stripe.com/v1/charges?key=leak#frag", prefixes)
    ).toBe(true);
  });

  it("accepts a service URL whose prefix carries a path (OpenRouter)", () => {
    const apiPrefixes = ["https://openrouter.ai/api/v1"];
    expect(urlMatchesAllowedPrefixes("https://openrouter.ai/api/v1", apiPrefixes)).toBe(true);
    expect(urlMatchesAllowedPrefixes("https://openrouter.ai/api/v1/", apiPrefixes)).toBe(true);
    expect(urlMatchesAllowedPrefixes("https://openrouter.ai/api/v1/models", apiPrefixes)).toBe(true);
    expect(
      urlMatchesAllowedPrefixes("https://openrouter.ai/api/v1/chat/completions?x=1", apiPrefixes)
    ).toBe(true);
    // Outside the path prefix, a lookalike continuation, or the wrong host.
    expect(urlMatchesAllowedPrefixes("https://openrouter.ai/api/v2/models", apiPrefixes)).toBe(false);
    expect(urlMatchesAllowedPrefixes("https://openrouter.ai/api/v1x", apiPrefixes)).toBe(false);
    expect(urlMatchesAllowedPrefixes("https://openrouter.ai/models", apiPrefixes)).toBe(false);
    expect(
      urlMatchesAllowedPrefixes("https://openrouter.ai.evil.example/api/v1/models", apiPrefixes)
    ).toBe(false);
  });
});
