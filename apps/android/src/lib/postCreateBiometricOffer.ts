import AsyncStorage from "@react-native-async-storage/async-storage";

// Pending offer to enable device biometric unlock after a password-only vault creation or import.
const OFFER_KEY = "vaultKeeperBiometricOfferPending";

export type BiometricOfferKind = "create" | "import";

export function markBiometricOfferPending(kind: BiometricOfferKind = "create"): void {
  void AsyncStorage.setItem(OFFER_KEY, kind === "import" ? "import" : "1").catch(() => {});
}

export async function hasPendingBiometricOffer(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(OFFER_KEY)) !== null;
  } catch {
    return false;
  }
}

export async function getPendingBiometricOfferKind(): Promise<BiometricOfferKind> {
  try {
    return (await AsyncStorage.getItem(OFFER_KEY)) === "import" ? "import" : "create";
  } catch {
    return "create";
  }
}

export async function clearPendingBiometricOffer(): Promise<void> {
  try {
    await AsyncStorage.removeItem(OFFER_KEY);
  } catch {
    // The offer is non-critical.
  }
}
