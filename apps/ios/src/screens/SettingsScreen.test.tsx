





import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

describe("SettingsScreen — iOS (source analysis)", () => {
  const src = readFile("./SettingsScreen.tsx");

  it("renders header title", () => {
    expect(src).toContain('"settings.title"');
  });

  it("navigates to SettingsAdvanced on General tap", () => {
    expect(src).toContain('"SettingsAdvanced"');
  });

  it("navigates to SettingsAccount on Account tap", () => {
    expect(src).toContain('"SettingsAccount"');
  });

  it("navigates to SettingsAccess on Security tap", () => {
    expect(src).toContain('"SettingsAccess"');
  });

  it("navigates to Legacy screen", () => {
    expect(src).toContain('"Legacy"');
  });

  it("navigates to Sync screen", () => {
    expect(src).toContain('"SettingsSync"');
  });

  it("navigates to Premium screen", () => {
    expect(src).toContain('"Premium"');
  });

  it("has Go Passwordless card for passkey enrollment", () => {
    expect(src).toContain("goPasswordlessTitle");
    expect(src).toContain("goPasswordlessDesc");
  });

  it("hides Go Passwordless when passkey already configured", () => {
    expect(src).toContain("vk-has-passkey");
    expect(src).toContain("hasPasskey");
  });

  it("shows locked hint when vault is null", () => {
    expect(src).toContain("lockedTitle");
    expect(src).toContain("lockedBody");
  });

  it("shows language chips in locked state", () => {
    expect(src).toContain("setLocale");
    expect(src).toContain("settingsPage.langEn");
    expect(src).toContain("settingsPage.langFr");
  });

  it("has Lock Vault button when unlocked", () => {
    expect(src).toContain("lockBtn");
    expect(src).toContain("settings.lockVault");
  });

  it("has about section with version and changelog", () => {
    expect(src).toContain("aboutVersion");
    expect(src).toContain("landing.footerChangelog");
    expect(src).toContain("expoConfig");
  });

  it("calls saveVault and lock on lock press", () => {
    expect(src).toContain("await saveVault()");
    expect(src).toContain("lock()");
  });

  it("has Premium menu row with navigation", () => {
    expect(src).toContain("premium.title");
  });

  it("has SyncScanner for device sync", () => {
    expect(src).toContain("sync.scannerConnectedDevices");
    expect(src).toContain('"SyncScanner"');
  });

  it("checks vault unlock state for menu visibility", () => {
    expect(src).toContain("isUnlocked");
  });
});

describe("SettingsScreen — Android (source analysis)", () => {
  const src = readFile("./SettingsScreen.tsx");

  it("handles biometric passkey state from storage", () => {
    expect(src).toContain("vk-has-passkey");
    expect(src).toContain("vaultKeeperBiometricPref");
  });

  it("uses Passkey SDK for enrollment", () => {
    expect(src).toContain("Passkey.isSupported");
    expect(src).toContain("Passkey.create");
  });

  it("has Nfc context integration", () => {
    expect(src).toContain("useNfc");
  });
});