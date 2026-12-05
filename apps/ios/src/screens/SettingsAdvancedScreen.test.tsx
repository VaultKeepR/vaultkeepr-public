





import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

describe("SettingsAdvancedScreen — iOS Advanced Settings", () => {
  const src = readFile("./SettingsAdvancedScreen.tsx");

  it("has back button and menu title", () => {
    expect(src).toContain("common.back");
    expect(src).toContain("settings.menuAdvanced");
  });

  it("calls navigation.goBack on back", () => {
    expect(src).toContain("navigation.goBack");
  });

  it("renders language chips", () => {
    expect(src).toContain("settingsPage.langEn");
    expect(src).toContain("settingsPage.langFr");
    expect(src).toContain("setLocale");
  });

  it("has IPFS gateway configuration", () => {
    expect(src).toContain("vaultkeeper_ipfs_gateway");
    expect(src).toContain("handleSaveGateway");
  });

  it("has import section with file picker", () => {
    expect(src).toContain("DocumentPicker");
    expect(src).toContain("handleImportFile");
    expect(src).toContain("header.import");
  });

  it("handles multiple import formats", () => {
    expect(src).toContain("importBitwardenJson");
    expect(src).toContain("importCsv");
    expect(src).toContain("importFromPgp");
    expect(src).toContain("import1PasswordPif");
    expect(src).toContain("importProtonPassJson");
  });

  it("handles encrypted import with password prompt", () => {
    expect(src).toContain("isEncryptedExport");
    expect(src).toContain("importEncryptedVault");
    expect(src).toContain("pendingEncryptedText");
  });

  it("renders danger zone section", () => {
    expect(src).toContain("dangerZone");
    expect(src).toContain("resetVaultDescription");
  });

  it("reset vault button shows alert before calling resetApp", () => {
    expect(src).toContain("Alert.alert");
    expect(src).toContain("resetApp");
  });

  it("uses useSecureScreen and useVaultGuard", () => {
    expect(src).toContain("useSecureScreen");
    expect(src).toContain("useVaultGuard");
  });
});