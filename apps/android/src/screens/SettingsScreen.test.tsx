




import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

describe("SettingsScreen — Android (source analysis)", () => {
  const src = readFile("./SettingsScreen.tsx");

  it("has header title", () => expect(src).toContain('"settings.title"'));

  it("navigates to SettingsAdvanced", () => expect(src).toContain('"SettingsAdvanced"'));
  it("navigates to SettingsAccount", () => expect(src).toContain('"SettingsAccount"'));
  it("navigates to SettingsAccess", () => expect(src).toContain('"SettingsAccess"'));
  it("navigates to Legacy", () => expect(src).toContain('"Legacy"'));
  it("navigates to SettingsSync", () => expect(src).toContain('"SettingsSync"'));
  it("navigates to Premium", () => expect(src).toContain('"Premium"'));
  it("navigates to SyncScanner", () => expect(src).toContain('"SyncScanner"'));

  it("has Go Passwordless card", () => {
    expect(src).toContain("goPasswordlessTitle");
    expect(src).toContain("goPasswordlessDesc");
  });

  it("tracks hasPasskey via AsyncStorage", () => {
    expect(src).toContain("vk-has-passkey");
    expect(src).toContain("vaultKeeperBiometricPref");
  });

  it("shows locked hint when vault null", () => {
    expect(src).toContain("lockedTitle");
    expect(src).toContain("lockedBody");
  });

  it("shows language chips in locked state", () => {
    expect(src).toContain("setLocale");
    expect(src).toContain("settingsPage.langEn");
    expect(src).toContain("settingsPage.langFr");
  });

  it("has lock button calling saveVault + lock", () => {
    expect(src).toContain("await saveVault()");
    expect(src).toContain("lock()");
  });

  it("has about section", () => {
    expect(src).toContain("aboutVersion");
    expect(src).toContain("landing.footerChangelog");
    expect(src).toContain("expoConfig");
  });
});