import { describe, it, expect } from "vitest";
import {
  AGENT_MANDATE_MANUAL_PRESET_ID,
  AGENT_MANDATE_PRESETS,
  entryUrlMatchesPrefixes,
  entryUrlOrigin,
  getAgentMandatePreset,
  mergeUrlPrefixes,
  parseUrlPrefixInput,
  presetCommandsForEntry
} from "./agent-presets";
import { urlMatchesAllowedPrefixes } from "./agent-url-allowlist";
import { isInterpreterBin } from "./agent-bin-policy";

describe("agent presets", () => {
  it("ships a starter catalog of brand presets with stable ids", () => {
    const ids = AGENT_MANDATE_PRESETS.map((preset) => preset.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("github");
    expect(ids).toContain("ai-apis");
    expect(ids).toContain("cloudflare");
    expect(ids).toContain("stripe");
  });

  it("never offers an interpreter as a preset binary", () => {
    for (const preset of AGENT_MANDATE_PRESETS) {
      for (const command of preset.commands) {
        expect(isInterpreterBin(command.bin)).toBe(false);
      }
    }
  });

  it("keeps the HTTP broker presets domain-restricted", () => {
    for (const preset of AGENT_MANDATE_PRESETS) {
      for (const command of preset.commands) {
        if (command.bin === "vaultkeepr-agent-http") {
          expect(command.allowedUrlPrefixes?.length ?? 0).toBeGreaterThan(0);
        }
      }
    }
  });

  it("the manual id is not a real preset", () => {
    expect(getAgentMandatePreset(AGENT_MANDATE_MANUAL_PRESET_ID)).toBeUndefined();
  });

  it("expands GitHub into the gh binary plus a domain-restricted wrapper", () => {
    const rules = presetCommandsForEntry("github", "entry-github");
    expect(rules).toEqual([
      { entryId: "entry-github", bin: "gh" },
      {
        entryId: "entry-github",
        bin: "vaultkeepr-agent-http",
        allowedUrlPrefixes: ["https://api.github.com"]
      }
    ]);
  });

  it("emits prefixes the matcher actually accepts for the AI preset", () => {
    const rules = presetCommandsForEntry("ai-apis", "entry-openai");
    const prefixes = rules?.[0].allowedUrlPrefixes ?? [];
    expect(urlMatchesAllowedPrefixes("https://api.openai.com/v1/models", prefixes)).toBe(true);
    expect(urlMatchesAllowedPrefixes("https://api.anthropic.com/v1/messages", prefixes)).toBe(true);
    expect(urlMatchesAllowedPrefixes("https://evil.example.com/v1/models", prefixes)).toBe(false);
  });

  it("returns null for an unknown preset id", () => {
    expect(presetCommandsForEntry("nope", "e1")).toBeNull();
  });
});

describe("entry service url -> mandate prefix defaults", () => {
  it("normalises an entry url to its origin, https by default", () => {
    expect(entryUrlOrigin("https://openrouter.ai/api/v1/chat?x=1")).toBe("https://openrouter.ai");
    expect(entryUrlOrigin("api.github.com")).toBe("https://api.github.com");
    expect(entryUrlOrigin("http://127.0.0.1:8080/v1")).toBe("http://127.0.0.1:8080");
    expect(entryUrlOrigin("  ")).toBeNull();
    expect(entryUrlOrigin(undefined)).toBeNull();
    expect(entryUrlOrigin("ftp://files.example.com")).toBeNull();
  });

  it("splits the free-text prefix field and treats blanks as no restriction", () => {
    expect(parseUrlPrefixInput(" https://api.x.com,https://api.y.com/v1 ")).toEqual([
      "https://api.x.com",
      "https://api.y.com/v1"
    ]);
    expect(parseUrlPrefixInput("   ")).toBeUndefined();
    expect(parseUrlPrefixInput("")).toBeUndefined();
    expect(parseUrlPrefixInput("https://a https://a")).toEqual(["https://a"]);
  });

  it("merges the entry default with preset prefixes without duplicates", () => {
    expect(mergeUrlPrefixes(["https://api.openai.com"], ["https://openrouter.ai"])).toEqual([
      "https://api.openai.com",
      "https://openrouter.ai"
    ]);
    expect(mergeUrlPrefixes(undefined, [])).toEqual([]);
  });

  it("flags a mandate whose prefixes do not cover the entry's own service url", () => {
    expect(entryUrlMatchesPrefixes("https://openrouter.ai", [])).toBe(true);
    expect(entryUrlMatchesPrefixes(undefined, ["https://api.github.com"])).toBe(true);
    expect(entryUrlMatchesPrefixes("openrouter.ai", ["https://openrouter.ai"])).toBe(true);
    expect(entryUrlMatchesPrefixes("https://openrouter.ai/v1", ["https://api.stripe.com"])).toBe(false);
  });
});
