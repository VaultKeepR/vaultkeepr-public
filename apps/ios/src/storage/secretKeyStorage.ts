














import * as Keychain from "react-native-keychain";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { logger } from "@vaultkeepr/logger";

const KEYCHAIN_SERVICE = "com.vaultkeeper.secretkey";
const LEGACY_ASYNC_KEY = "vaultKeeperSecretKey";


export function generateSecretKey(): string {
  const bytes = new Uint8Array(32);


  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error(
      "CSPRNG unavailable: crypto.getRandomValues is required to generate a secret key. " +
      "Ensure react-native-quick-crypto polyfill is loaded before this module."
    );
  }
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}


/**
 * Reads the stored key. Returns null only when no key is stored. A Keychain error with no legacy key throws: it is
 * never reported as "no key", because a missing key sends sync down the wrong decryption path, and key creation
 * would overwrite a key that could not be read. The key value never appears in an error message.
 */
export async function readSecretKeyStrict(): Promise<string | null> {
  let stored: string | null = null;
  let readError: unknown = null;
  try {
    const result = await Keychain.getGenericPassword({ service: KEYCHAIN_SERVICE });
    stored = result && result.password ? result.password : null;
  } catch (e) {
    readError = e ?? new Error("unknown");
  }
  if (stored) {
    return stored;
  }

  const legacy = await AsyncStorage.getItem(LEGACY_ASYNC_KEY).catch(() => null);
  if (legacy) {
    if (readError === null) {
      try {
        await Keychain.setGenericPassword("secretKey", legacy, {
          service: KEYCHAIN_SERVICE,
          accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY
        });

        await AsyncStorage.removeItem(LEGACY_ASYNC_KEY);
      } catch {


      }
    }
    return legacy;
  }

  if (readError !== null) {
    const code = (readError as { code?: unknown }).code;
    throw new Error(`secret key read failed (code: ${String(code ?? "unknown")})`);
  }
  return null;
}

/** Same as readSecretKeyStrict, but a read error is reported as "no key" (for status displays only). */
export async function getStoredSecretKey(): Promise<string | null> {
  try {
    return await readSecretKeyStrict();
  } catch {
    return null;
  }
}


export async function getOrCreateSecretKey(): Promise<string> {
  const existing = await readSecretKeyStrict();
  if (existing) return existing;
  const key = generateSecretKey();
  await Keychain.setGenericPassword("secretKey", key, {
    service: KEYCHAIN_SERVICE,
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY
  });
  return key;
}


export async function setStoredSecretKey(key: string): Promise<void> {
  await Keychain.setGenericPassword("secretKey", key, {
    service: KEYCHAIN_SERVICE,
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY
  });

  await AsyncStorage.removeItem(LEGACY_ASYNC_KEY).catch((e) => logger.warn("[VK] legacy secret key removal after write failed:", (e as Error)?.message));
}


export async function clearSecretKey(): Promise<void> {
  await Keychain.resetGenericPassword({ service: KEYCHAIN_SERVICE }).catch((e) => logger.warn("[VK] secret key reset on clear failed:", (e as Error)?.message));
  await AsyncStorage.removeItem(LEGACY_ASYNC_KEY).catch((e) => logger.warn("[VK] legacy secret key removal on clear failed:", (e as Error)?.message));
}