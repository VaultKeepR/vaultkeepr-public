import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readScreen(): string {
  return readFileSync(resolve(import.meta.dirname, "./AddApiKeyScreen.tsx"), "utf-8");
}

describe("AddApiKeyScreen — Android", () => {
  const src = readScreen();

  it("is a dedicated screen, not the login form", () => {
    // Own route component with its own fields; the login form is not reused.
    expect(src).toContain("export default function AddApiKeyScreen()");
    expect(src).not.toContain("AddEntryScreen");
    expect(src).not.toContain("generatePassword");
    expect(src).not.toContain("PasswordStrengthBar");
    expect(src).not.toContain('t("addEntryScreen.username")');
    expect(src).not.toContain('t("addEntryScreen.password")');
  });

  it("offers exactly the API-key fields: label, key, service url, note, expiry", () => {
    expect(src).toContain('t("apiEntry.label")');
    expect(src).toContain('t("apiEntry.key")');
    expect(src).toContain('t("apiEntry.serviceUrl")');
    expect(src).toContain('t("apiEntry.note")');
    expect(src).toContain('t("apiEntry.expirationDays")');
    expect(src).toContain("apiKeyToEntry(");
  });

  it("reveals and copies the key value only, with no network call", () => {
    expect(src).toContain("secureTextEntry={!showValue}");
    expect(src).toContain("copyWithAutoClear(value)");
    expect(src).not.toContain("fetch(");
    expect(src).not.toContain("axios");
  });

  it("documents that the service url is free text and never fetched", () => {
    expect(src).toContain('t("apiEntry.serviceUrlHint")');
    // The hint explains the free-text/no-lookup rule in both locales (i18n).
    expect(src).not.toContain("https://api.");
  });

  it("keeps the keyboard avoidance (edge-to-edge)", () => {
    expect(src).toContain('behavior={Platform.OS === "ios" ? "padding" : "height"}');
    expect(src).not.toMatch(/padding"\s*:\s*undefined/);
  });

  it("flags a delegated entry without blocking the save", () => {
    // The mandate is a snapshot: a hint, never a modal, never a blocked save.
    expect(src).toContain("isEntryDelegated(");
    expect(src).toContain('t("agentMandate.delegatedEntryHint")');
    expect(src).not.toMatch(/Alert\.alert\([^)]*delegatedEntryHint/);
    expect(src).toContain("delegatedToAgent &&");
  });
});