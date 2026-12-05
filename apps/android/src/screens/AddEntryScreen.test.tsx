import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readScreen(): string {
  return readFileSync(resolve(import.meta.dirname, "./AddEntryScreen.tsx"), "utf-8");
}

describe("AddEntryScreen — delegated entry hint (Android)", () => {
  const src = readScreen();

  it("is a passive hint on an entry a live mandate still scopes", () => {
    expect(src).toContain("isEntryDelegated(");
    expect(src).toContain('t("agentMandate.delegatedEntryHint")');
    // Passive by design (Justin): no modal, the save stays available.
    expect(src).not.toMatch(/Alert\.alert\([^)]*delegatedEntryHint/);
    expect(src).toContain("delegatedToAgent &&");
  });

  it("keeps the hint out of the new-entry path", () => {
    // Only an existing, delegated entry can diverge from a mandate.
    expect(src).toContain("if (!isEdit || !selectedEntry) {");
  });
});