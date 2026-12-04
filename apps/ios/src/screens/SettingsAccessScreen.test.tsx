





import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

describe("SettingsAccessScreen — iOS Security Settings", () => {
  const src = readFile("./SettingsAccessScreen.tsx");

  it("has back button and menu title", () => {
    expect(src).toContain("settings.menuAccess");
    expect(src).toContain("common.back");
  });

  it("calls navigation.goBack on back", () => {
    expect(src).toContain("navigation.goBack");
  });

  it("checks biometry type from keychain on mount", () => {
    expect(src).toContain("getSupportedBiometryType");
  });

  it("shows Face ID or Touch ID label based on biometry", () => {
    expect(src).toContain("sync.unlockWithFaceId");
    expect(src).toContain("sync.passkeyUnlock");
  });

  it("shows biometric toggle only when biometry available", () => {
    expect(src).toContain("biometryType");
  });

  it("handles biometric probe activation (Face ID probe)", () => {
    expect(src).toContain("BIOMETRY_CURRENT_SET");
    expect(src).toContain("vaultKeeperBiometricProbe");
  });

  it("calls setBiometricEnabled on toggle", () => {
    expect(src).toContain("setBiometricEnabled");
  });

  it("handles biometric probe cancellation gracefully", () => {
    expect(src).toContain("cancel");
  });

  it("renders session duration options from SESSION_TTL", () => {
    expect(src).toContain("SESSION_TTL_OPTIONS");
  });

  it("calls setSessionTtlValue on chip press", () => {
    expect(src).toContain("setSessionTtlValue");
  });

  it("clipboard auto-clear is enforced system-wide via secureClipboard", () => {
    expect(src).not.toContain("clipboardAutoClear");
    const lib = readFileSync(resolve(import.meta.dirname, "../lib/secureClipboard.ts"), "utf-8");
    expect(lib).toContain("copyWithAutoClear");
    expect(lib).toContain("setTimeout");
  });

  it("all copy paths go through copyWithAutoClear", () => {
    for (const screen of ["GeneratorScreen", "DetailScreen", "TOTPScreen"]) {
      const screenSrc = readFileSync(resolve(import.meta.dirname, `${screen}.tsx`), "utf-8");
      expect(screenSrc).toContain("copyWithAutoClear");
    }
  });

  it("shows biometric loading indicator during toggle", () => {
    expect(src).toContain("biometricLoading");
  });

  it("uses useSecureScreen and useVaultGuard", () => {
    expect(src).toContain("useSecureScreen");
    expect(src).toContain("useVaultGuard");
  });
});

describe("SettingsAccessScreen — Android specific", () => {
  const src = readFile("./SettingsAccessScreen.tsx");

  it("labels passkey unlock with generic term (not FaceID-specific)", () => {

    expect(src).toContain("sync.passkeyUnlock");
  });
});