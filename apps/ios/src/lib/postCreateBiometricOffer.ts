import AsyncStorage from "@react-native-async-storage/async-storage";

// Pending offer to enable device biometric unlock after a password-only vault creation.
const OFFER_KEY = "vaultKeeperBiometricOfferPending";

export function markBiometricOfferPending(): void {
  void AsyncStorage.setItem(OFFER_KEY, "1").catch(() => {});
}

export async function hasPendingBiometricOffer(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(OFFER_KEY)) === "1";
  } catch {
    return false;
  }
}

export async function clearPendingBiometricOffer(): Promise<void> {
  try {
    await AsyncStorage.removeItem(OFFER_KEY);
  } catch {
    // The offer is non-critical.
  }
}
