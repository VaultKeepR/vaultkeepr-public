import { Linking, Platform } from "react-native";
import { logger } from "@vaultkeepr/logger";

export type PostImportBiometricNotice = { kind: "enabled" | "setup"; message: string };
type Translate = (key: string) => string;

export async function resolveBiometricMethod(
  t: Translate
): Promise<{ available: boolean; label: string }> {
  try {
    const LocalAuthentication = await import("expo-local-authentication");
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    if (hasHardware && isEnrolled) {
      const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
      if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
        return {
          available: true,
          label: Platform.OS === "ios" ? t("pair.biometricFaceId") : t("pair.biometricFaceUnlock")
        };
      }
      if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
        return {
          available: true,
          label: Platform.OS === "ios" ? t("pair.biometricTouchId") : t("pair.biometricFingerprint")
        };
      }
      if (types.includes(LocalAuthentication.AuthenticationType.IRIS)) {
        return { available: true, label: t("pair.biometricIris") };
      }
    }
  } catch {}
  return { available: false, label: t("pair.biometricGeneric") };
}

export async function openBiometricSettings(): Promise<void> {
  if (Platform.OS === "android") {
    await Linking.sendIntent("android.settings.SECURITY_SETTINGS").catch(() => {});
  } else {
    await Linking.openSettings().catch(() => {});
  }
}

export async function resolvePostImportBiometricNotice(
  t: Translate
): Promise<PostImportBiometricNotice | null> {
  try {
    const { isBiometricPrefEnabled } = await import("../storage/vaultStorage");
    const [prefEnabled, biometric] = await Promise.all([
      isBiometricPrefEnabled(),
      resolveBiometricMethod(t)
    ]);
    if (!prefEnabled) {
      // Biometrics are off: the import paths arm the re-enrollment offer modal instead.
      return null;
    }
    if (biometric.available) {
      return {
        kind: "enabled",
        message: t("postImportReenroll.refreshedBiometric").replace("{method}", biometric.label)
      };
    }
    return {
      kind: "setup",
      message: t("pair.biometricSetupNotice").replace("{method}", biometric.label)
    };
  } catch (e) {
    logger.warn("[postImportBiometric] notice failed:", e);
    return null;
  }
}
