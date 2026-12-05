


import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

describe("SettingsAccountScreen — Android", () => {
  const src = readFile("./SettingsAccountScreen.tsx");

  it("has back and title", () => {
    expect(src).toContain("common.back");
    expect(src).toContain("settings.menuAccount");
  });

  it("shows Premium section", () => {
    expect(src).toContain("isPremium");
    expect(src).toContain("premiumUntil");
    expect(src).toContain("sync.subscribe");
  });

  it("shows connected devices with revoke", () => {
    expect(src).toContain("connectedDevices");
    expect(src).toContain("settings.revokeDevice");
    expect(src).toContain("removeDevice");
  });

  it("shows alias panel when premium + address", () => {
    expect(src).toContain("AliasPanel");
    expect(src).toContain("alias.title");
  });

  it("uses useVaultGuard", () => expect(src).toContain("useVaultGuard"));
});