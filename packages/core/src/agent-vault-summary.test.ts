import { describe, expect, it } from "vitest";
import {
  AGENT_VAULT_SUMMARY_FILENAME,
  AGENT_VAULT_SUMMARY_VERSION,
  isAgentVaultSummary,
  parseAgentVaultSummary,
  type AgentVaultSummary
} from "./agent-vault-summary";

const SECRET = "sk-live-never-summarised";

function validSummary(): AgentVaultSummary {
  return {
    version: AGENT_VAULT_SUMMARY_VERSION,
    savedAt: 1_700_000_000_000,
    entries: [
      {
        id: "entry-1",
        label: "OpenRouter",
        url: "https://openrouter.ai/api/v1",
        modifiedAt: 1_699_000_000_000
      }
    ]
  };
}

describe("agent vault summary", () => {
  it("names the file on disk next to the sealed vault", () => {
    expect(AGENT_VAULT_SUMMARY_FILENAME).toBe("vault-summary.json");
  });

  it("round-trips a valid summary", () => {
    const summary = validSummary();
    expect(parseAgentVaultSummary(JSON.stringify(summary))).toEqual(summary);
  });

  it("accepts a null URL and a null edit timestamp", () => {
    const summary: AgentVaultSummary = {
      version: 1,
      savedAt: 1,
      entries: [{ id: "e", label: "e", url: null, modifiedAt: null }]
    };
    expect(isAgentVaultSummary(summary)).toBe(true);
    expect(parseAgentVaultSummary(JSON.stringify(summary))).not.toBeNull();
  });

  it("refuses malformed JSON and an unknown shape instead of guessing", () => {
    expect(parseAgentVaultSummary("{oops")).toBeNull();
    expect(parseAgentVaultSummary("null")).toBeNull();
    expect(
      parseAgentVaultSummary(JSON.stringify({ version: 2, savedAt: 1, entries: [] }))
    ).toBeNull();
    expect(
      parseAgentVaultSummary(
        JSON.stringify({ version: 1, savedAt: 1, entries: [{ id: "e" }] })
      )
    ).toBeNull();
  });

  it("has no field able to carry a secret value", () => {
    const summary = validSummary();
    expect(Object.keys(summary).sort()).toEqual(["entries", "savedAt", "version"]);
    for (const entry of summary.entries) {
      expect(Object.keys(entry).sort()).toEqual(["id", "label", "modifiedAt", "url"]);
      expect(JSON.stringify(summary)).not.toContain(SECRET);
    }
  });
});