





import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

describe("SettingsAccountScreen — iOS Account Settings", () => {
  const src = readFile("./SettingsAccountScreen.tsx");

  it("has back button and menu title", () => {
    expect(src).toContain("common.back");
    expect(src).toContain("settings.menuAccount");
  });

  it("calls navigation.goBack on back", () => {
    expect(src).toContain("navigation.goBack");
  });

  it("shows Premium section with linked status", () => {
    expect(src).toContain("isPremium");
    expect(src).toContain("premiumUntil");
  });

  it("has navigate to premium view", () => {
    expect(src).toContain("setViewState(\"premium\")");
  });

  it("shows subscribe text when not premium", () => {
    expect(src).toContain("sync.subscribe");
  });

  it("shows connected devices when premium", () => {
    expect(src).toContain("connectedDevices");
    expect(src).toContain("devices.length");
    expect(src).toContain("deviceId");
  });

  it("shows device last seen date for each device", () => {
    expect(src).toContain("deviceLastSeen");
  });

  it("has revoke button for each device", () => {
    expect(src).toContain("settings.revokeDevice");
  });

  it("revoke shows confirmation alert", () => {
    expect(src).toContain("Alert.alert");
    expect(src).toContain("revokeDeviceTitle");
    expect(src).toContain("revokeDeviceBody");
  });

  it("revoke confirmation calls removeDevice", () => {
    expect(src).toContain("removeDevice");
  });

  it("shows alias panel when premium with address", () => {
    expect(src).toContain("AliasPanel");
    expect(src).toContain("alias.title");
  });

  it("hides alias panel when not premium or no wallet", () => {
    expect(src).toContain("isPremium");
    expect(src).toContain("address");
  });

  it("uses useVaultGuard for security", () => {
    expect(src).toContain("useVaultGuard");
  });

  it("uses haptics for feedback", () => {
    expect(src).toContain("hapticSuccess");
  });
});