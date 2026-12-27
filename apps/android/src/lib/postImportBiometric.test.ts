import { describe, expect, it, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  pref: true,
  hasHardware: true,
  enrolled: true,
  types: [2]
}));

vi.mock("react-native", () => ({
  Platform: { OS: "android" },
  Linking: { sendIntent: vi.fn(), openSettings: vi.fn() }
}));

vi.mock("expo-local-authentication", () => ({
  hasHardwareAsync: async () => mocks.hasHardware,
  isEnrolledAsync: async () => mocks.enrolled,
  supportedAuthenticationTypesAsync: async () => mocks.types,
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 }
}));

vi.mock("../storage/vaultStorage", () => ({
  isBiometricPrefEnabled: async () => mocks.pref
}));

import { resolvePostImportBiometricNotice } from "./postImportBiometric";

const messages: Record<string, string> = {
  "postImportReenroll.refreshedBiometric": "refreshed:{method}",
  "pair.biometricSetupNotice": "setup:{method}",
  "pair.biometricFaceId": "Face ID",
  "pair.biometricTouchId": "Touch ID",
  "pair.biometricIris": "Iris",
  "pair.biometricFaceUnlock": "Face unlock",
  "pair.biometricFingerprint": "Fingerprint",
  "pair.biometricGeneric": "Biometrics"
};
const t = (key: string) => messages[key] ?? key;

beforeEach(() => {
  mocks.pref = true;
  mocks.hasHardware = true;
  mocks.enrolled = true;
  mocks.types = [2];
});

describe("resolvePostImportBiometricNotice", () => {
  it("says biometrics were refreshed after an import when the automatic enrollment succeeded", async () => {
    const notice = await resolvePostImportBiometricNotice(t);
    expect(notice).toEqual({ kind: "enabled", message: "refreshed:Face unlock" });
  });

  it("uses the re-enrollment setup notice when biometrics are not available", async () => {
    mocks.hasHardware = false;
    const notice = await resolvePostImportBiometricNotice(t);
    expect(notice).toEqual({ kind: "setup", message: "setup:Biometrics" });
  });

  it("leaves the notice to the re-enrollment offer modal when the preference is off", async () => {
    mocks.pref = false;
    const notice = await resolvePostImportBiometricNotice(t);
    expect(notice).toBeNull();
  });
});
