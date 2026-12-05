




import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

describe("SettingsAccessScreen — Android", () => {
  const src = readFile("./SettingsAccessScreen.tsx");

  it("has back and title", () => {
    expect(src).toContain("common.back");
    expect(src).toContain("settings.menuAccess");
  });

  it("calls navigation.goBack", () => expect(src).toContain("navigation.goBack"));

  it("checks biometry from keychain", () => expect(src).toContain("getSupportedBiometryType"));

  it("shows passkey unlock label", () => expect(src).toContain("sync.passkeyUnlock"));

  it("has biometric probe with BIOMETRY_CURRENT_SET", () => {
    expect(src).toContain("BIOMETRY_CURRENT_SET");
    expect(src).toContain("vaultKeeperBiometricProbe");
  });

  it("calls setBiometricEnabled", () => expect(src).toContain("setBiometricEnabled"));

  it("renders session TTL options from SESSION_TTL_OPTIONS", () => {
    expect(src).toContain("SESSION_TTL_OPTIONS");
    expect(src).toContain("settings.sessionDuration");
  });

  it("calls setSessionTtlValue", () => expect(src).toContain("setSessionTtlValue"));

  it("has clipboard auto-clear toggle", () => {
    expect(src).toContain("clipboardAutoClear");
    expect(src).toContain("vaultkeeper_clipboard_clear");
  });

  it("uses useSecureScreen and useVaultGuard", () => {
    expect(src).toContain("useSecureScreen");
    expect(src).toContain("useVaultGuard");
  });
});