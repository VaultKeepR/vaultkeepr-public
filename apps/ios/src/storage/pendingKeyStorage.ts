/**
 * Pending key of a one-time passage (keyPassage.ts): the key created before the account moves.
 *
 * Kept apart from the committed account key (secretKeyStorage.ts). Same protection: the keychain,
 * accessible only while the device is unlocked, never synced. It is never the identity: the app
 * switches to it only once the passage has activated it. Its own keychain service, so it never
 * shares an entry with the committed key or with the backup.
 *
 * Read errors propagate: an unreadable entry must not look empty, or a new pending key would replace it.
 */
import * as Keychain from "react-native-keychain";

export const PENDING_KEYCHAIN_SERVICE = "com.vaultkeeper.pendingkey";

export async function readPendingKey(): Promise<string | null> {
  const result = await Keychain.getGenericPassword({ service: PENDING_KEYCHAIN_SERVICE });
  if (!result || !result.password) return null;
  return result.password;
}

export async function writePendingKey(secretKey: string): Promise<void> {
  await Keychain.setGenericPassword("pendingKey", secretKey, {
    service: PENDING_KEYCHAIN_SERVICE,
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY
  });
}

export async function clearPendingKey(): Promise<void> {
  await Keychain.resetGenericPassword({ service: PENDING_KEYCHAIN_SERVICE });
}

/** The PassageEnv.pending adapter. */
export const pendingKeyAdapter = {
  read: readPendingKey,
  write: writePendingKey,
  clear: clearPendingKey
};
