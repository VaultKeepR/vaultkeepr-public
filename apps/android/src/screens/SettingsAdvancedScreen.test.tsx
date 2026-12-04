


import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

describe("SettingsAdvancedScreen — Android", () => {
  const src = readFile("./SettingsAdvancedScreen.tsx");

  it("has back and title", () => {
    expect(src).toContain("common.back");
    expect(src).toContain("settings.menuAdvanced");
  });

  it("has language chips", () => {
    expect(src).toContain("settingsPage.langEn");
    expect(src).toContain("settingsPage.langFr");
    expect(src).toContain("setLocale");
  });

  it("has language toggle", () => {
    expect(src).toContain("setLocale");
    expect(src).toContain("settingsPage.langEn");
    expect(src).toContain("settingsPage.langFr");
  });

  it("has import section", () => {
    expect(src).toContain("DocumentPicker");
    expect(src).toContain("handleImportFile");
  });

  it("has danger zone with resetApp", () => {
    expect(src).toContain("dangerZone");
    expect(src).toContain("resetApp");
    expect(src).toContain("Alert.alert");
  });
});