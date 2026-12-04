/**
 * Key of a passage in progress (see packages/smart-account keyPassage.ts). It is kept apart
 * from the account key and is never the identity of this device. Same secure storage and
 * accessibility as the account key, without biometric options.
 */
import * as Keychain from "react-native-keychain";

const PENDING_SERVICE = "com.vaultkeeper.pendingsecretkey";

export async function readPendingKey(): Promise<string | null> {
  // Errors propagate on purpose: an unreadable pending key must never be replaced by a new one.
  const result = await Keychain.getGenericPassword({ service: PENDING_SERVICE });
  return result && result.password ? result.password : null;
}

export async function writePendingKey(secretKey: string): Promise<void> {
  await Keychain.setGenericPassword("pendingKey", secretKey, {
    service: PENDING_SERVICE,
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function clearPendingKey(): Promise<void> {
  await Keychain.resetGenericPassword({ service: PENDING_SERVICE });
}
