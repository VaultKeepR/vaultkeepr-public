import * as Keychain from "react-native-keychain";

const BIOMETRIC_PROBE_SERVICE = "vaultKeeperBiometricProbe";

export async function probeBiometricAuthentication(promptTitle: string, cancelLabel: string): Promise<boolean> {
  try {
    await Keychain.setGenericPassword("probe", "1", {
      service: BIOMETRIC_PROBE_SERVICE,
      accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_CURRENT_SET
    });
    const probeResult = await Keychain.getGenericPassword({
      service: BIOMETRIC_PROBE_SERVICE,
      authenticationPrompt: { title: promptTitle, cancel: cancelLabel }
    });
    await Keychain.resetGenericPassword({ service: BIOMETRIC_PROBE_SERVICE }).catch(() => {});
    return probeResult !== false;
  } catch {
    return false;
  }
}