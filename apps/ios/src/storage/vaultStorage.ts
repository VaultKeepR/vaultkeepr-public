import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Keychain from "react-native-keychain";
import {
  encryptVault,
  decryptVault,
  deriveKeyFromPasswordArgon2,
  generateSaltArgon2,
  parseVault,
  serializeVault,
  createEmptyVault,
  type Vault,
  type EncryptedVault } from
"@vaultkeepr/core";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { Buffer } from "buffer";
import { NativeModules } from "react-native";
import { logger } from "@vaultkeepr/logger";

const STORAGE_KEY = "vault-keeper-payload";
const BIOMETRIC_SERVICE = "vaultKeeperBiometricKey";
const BIOMETRIC_PASSWORD_SERVICE = "vaultKeeperBiometricPassword";
const BIOMETRIC_COMBINED_SERVICE = "vaultKeeperBiometricCombined";
const BIOMETRIC_PREF_KEY = "vaultKeeperBiometricPref";


export interface StoredPayload {
  ciphertext: string;
  nonce: string;
  saltHex: string;
  commitment?: string;
  version: number;
}

export type DeriveKeyPasswordFn = (
password: string,
salt: Uint8Array)
=> Promise<Uint8Array>;

let _cachedSalt: Uint8Array | null = null;
let _cachedKey: Uint8Array | null = null;




const KEY_CACHE_TTL_MS = 15 * 60 * 1000;
let _keyCacheTimer: ReturnType<typeof setTimeout> | null = null;

function _resetKeyCacheTimer(): void {
  if (_keyCacheTimer) clearTimeout(_keyCacheTimer);
  if (!_cachedKey) return;
  _keyCacheTimer = setTimeout(() => {
    if (_cachedKey) {
      _cachedKey.fill(0);
      _cachedKey = null;
    }
    if (_cachedSalt) {
      _cachedSalt.fill(0);
      _cachedSalt = null;
    }
    _keyCacheTimer = null;
  }, KEY_CACHE_TTL_MS);
}





export function markKeyCacheActivity(): void {
  if (_cachedKey) _resetKeyCacheTimer();
}

export function clearKeyCache(): void {
  if (_keyCacheTimer) {
    clearTimeout(_keyCacheTimer);
    _keyCacheTimer = null;
  }
  if (_cachedKey) {_cachedKey.fill(0);_cachedKey = null;}
  if (_cachedSalt) {_cachedSalt.fill(0);_cachedSalt = null;}
}


export function hasCachedKey(): boolean {
  return _cachedKey != null;
}


export async function hasStoredVault(): Promise<boolean> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  return raw != null && raw.length > 0;
}


let _localeStrings = {
  unlockTitle: "Unlock VaultKeepR",
  syncTitle: "Authentication for sync",
  cancel: "Cancel",
  noVaultStored: "No vault stored.",
  invalidVaultFormat: "Invalid vault format.",
  noCachedKey: "No cached key. Unlock with your password first."
};

export function setVaultStorageLocale(strings: Partial<typeof _localeStrings>): void {
  _localeStrings = { ..._localeStrings, ...strings };
}

export async function loadVault(
password: string,
deriveKeyFn?: DeriveKeyPasswordFn)
: Promise<Vault> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) throw new Error(_localeStrings.noVaultStored);
  const payload: StoredPayload = JSON.parse(raw);
  if (!payload.ciphertext || !payload.nonce || !payload.saltHex) throw new Error(_localeStrings.invalidVaultFormat);
  const salt = hexToBytes(payload.saltHex);
  const deriveFn = deriveKeyFn ?? deriveKeyFromPasswordArgon2;
  const key = await deriveFn(password, salt);
  const encrypted: EncryptedVault = {
    ciphertext: payload.ciphertext,
    nonce: payload.nonce,
    commitment: payload.commitment,
    version: payload.commitment ? 2 : 1
  };
  const plaintext = decryptVault(encrypted, key, { wipeKeyAfterUse: false });
  _cachedSalt = salt;
  _cachedKey = key;
  _resetKeyCacheTimer();
  return parseVault(plaintext as string);
}


export async function loadVaultWithKey(key: Uint8Array): Promise<Vault> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) throw new Error(_localeStrings.noVaultStored);
  const payload: StoredPayload = JSON.parse(raw);
  if (!payload.ciphertext || !payload.nonce || !payload.saltHex) throw new Error(_localeStrings.invalidVaultFormat);
  const salt = hexToBytes(payload.saltHex);
  const encrypted: EncryptedVault = {
    ciphertext: payload.ciphertext,
    nonce: payload.nonce,
    commitment: payload.commitment,
    version: payload.commitment ? 2 : 1
  };
  const plaintext = decryptVault(encrypted, key, { wipeKeyAfterUse: false });
  _cachedSalt = salt;
  _cachedKey = key;
  _resetKeyCacheTimer();
  return parseVault(plaintext as string);
}

// C7 (iOS): the master key and the master password are sealed by a Secure Enclave key
// (native module VKSecureEnclaveModule, ECIES). Writing needs no prompt; reading needs one
// biometric authentication. The Keychain only holds the ciphertext.
// The plaintext layout (three biometric-protected items) is kept for reading and migration only.
const SE_BLOB_SERVICE = "vaultKeeperSecureEnclaveBlob";
const SE_BLOB_WRITE: Keychain.Options = {
  service: SE_BLOB_SERVICE,
  accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY
};

// Read options of the legacy layout (prompt text localised).
function getKeychainReadOptions(): Keychain.Options {
  return {
    service: BIOMETRIC_SERVICE,
    authenticationPrompt: { title: _localeStrings.unlockTitle, cancel: _localeStrings.cancel }
  };
}

function getPasswordKeychainReadOptions(): Keychain.Options {
  return {
    service: BIOMETRIC_PASSWORD_SERVICE,
    authenticationPrompt: { title: _localeStrings.syncTitle, cancel: _localeStrings.cancel }
  };
}

function getCombinedKeychainReadOptions(): Keychain.Options {
  return {
    service: BIOMETRIC_COMBINED_SERVICE,
    authenticationPrompt: { title: _localeStrings.unlockTitle, cancel: _localeStrings.cancel }
  };
}

interface SecureEnclaveNative {
  ensureKey(): Promise<boolean>;
  encrypt(plainBase64: string): Promise<string>;
  decrypt(cipherBase64: string, reason: string): Promise<string>;
  deleteKey(): Promise<boolean>;
}

interface BiometricSecrets {
  key: Uint8Array;
  pwd: string;
}

function secureEnclave(): SecureEnclaveNative {
  const mod = NativeModules.VKSecureEnclaveModule as SecureEnclaveNative | undefined;
  if (!mod) throw new Error("VKSecureEnclaveModule unavailable");
  return mod;
}

async function sealSecrets(key: Uint8Array, pwd: string): Promise<void> {
  const se = secureEnclave();
  await se.ensureKey();
  const payload = JSON.stringify({ key: bytesToHex(key), pwd });
  const cipher = await se.encrypt(Buffer.from(payload, "utf8").toString("base64"));
  await Keychain.setGenericPassword("bio", cipher, SE_BLOB_WRITE);
}

async function readSealedSecrets(): Promise<BiometricSecrets | null> {
  const stored = await Keychain.getGenericPassword({ service: SE_BLOB_SERVICE });
  if (stored === false || !stored.password) return null;
  const plainBase64 = await secureEnclave().decrypt(stored.password, _localeStrings.unlockTitle);
  const parsed = JSON.parse(Buffer.from(plainBase64, "base64").toString("utf8")) as { key: string; pwd: string };
  return { key: hexToBytes(parsed.key), pwd: parsed.pwd || "" };
}

// Legacy plaintext layout. Read only, to migrate.
async function readLegacyKey(): Promise<Uint8Array | null> {
  try {
    const result = await Keychain.getGenericPassword(getKeychainReadOptions());
    if (result === false || !result.password) return null;
    return hexToBytes(result.password);
  } catch {
    return null;
  }
}

async function readLegacyPassword(): Promise<string | null> {
  try {
    const result = await Keychain.getGenericPassword(getPasswordKeychainReadOptions());
    if (result === false) return null;
    return result.password ?? null;
  } catch {
    return null;
  }
}

async function readLegacySecrets(): Promise<BiometricSecrets | null> {
  try {
    const combined = await Keychain.getGenericPassword(getCombinedKeychainReadOptions());
    if (combined && combined.password) {
      const parsed = JSON.parse(combined.password);
      return { key: hexToBytes(parsed.key), pwd: parsed.pwd || "" };
    }
  } catch (e) {
    logger.debug("[VK] legacy combined biometric item unreadable:", (e as Error)?.message);
  }
  const key = await readLegacyKey();
  if (!key) return null;
  const pwd = await readLegacyPassword();
  return { key, pwd: pwd || "" };
}

async function clearLegacyItems(): Promise<void> {
  await Keychain.resetGenericPassword({ service: BIOMETRIC_SERVICE });
  await Keychain.resetGenericPassword({ service: BIOMETRIC_PASSWORD_SERVICE });
  await Keychain.resetGenericPassword({ service: BIOMETRIC_COMBINED_SERVICE });
}

async function deleteSecureEnclaveKey(): Promise<void> {
  try {
    await secureEnclave().deleteKey();
  } catch (e) {
    logger.warn("[VK] secure enclave key delete failed:", (e as Error)?.message);
  }
}

export async function isBiometricPrefEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(BIOMETRIC_PREF_KEY)) === "1";
}

export async function setBiometricPrefEnabled(enabled: boolean, password?: string): Promise<void> {
  if (enabled) {
    if (!_cachedKey) throw new Error(_localeStrings.noCachedKey);
    await sealSecrets(_cachedKey, password || "");
    await clearLegacyItems();
    await AsyncStorage.setItem(BIOMETRIC_PREF_KEY, "1");
  } else {
    await Keychain.resetGenericPassword({ service: SE_BLOB_SERVICE });
    await clearLegacyItems();
    await deleteSecureEnclaveKey();
    await AsyncStorage.removeItem(BIOMETRIC_PREF_KEY);
  }
}

export async function setBiometricPassword(password: string): Promise<void> {
  const pref = await AsyncStorage.getItem(BIOMETRIC_PREF_KEY);
  if (pref !== "1") return;
  // The sealed blob holds the key too: rewrite it only when the key is cached in memory.
  if (!_cachedKey) return;
  try {
    await sealSecrets(_cachedKey, password);
  } catch (e) {
    logger.warn("[VK] biometric password update failed:", (e as Error)?.message);
  }
}

export async function getBiometricPassword(): Promise<string | null> {
  const secrets = await getBiometricCombined();
  return secrets ? secrets.pwd : null;
}

export async function getBiometricKey(): Promise<Uint8Array | null> {
  const secrets = await getBiometricCombined();
  return secrets ? secrets.key : null;
}

// Reads the sealed secrets (one biometric prompt). If only the legacy layout exists, it is
// migrated: seal, verify by decrypting, then delete the plaintext items. On any failure the
// legacy items are kept, so the user can still unlock.
export async function getBiometricCombined(): Promise<BiometricSecrets | null> {
  try {
    const sealed = await readSealedSecrets();
    if (sealed) return sealed;
  } catch (e) {
    logger.warn("[VK] sealed biometric read failed:", (e as Error)?.message);
    return null;
  }

  const legacy = await readLegacySecrets();
  if (!legacy) return null;
  try {
    await sealSecrets(legacy.key, legacy.pwd);
    const check = await readSealedSecrets();
    if (!check || check.key.length !== legacy.key.length) {
      throw new Error("verification mismatch");
    }
    await clearLegacyItems();
  } catch (e) {
    logger.warn("[VK] biometric migration kept legacy items:", (e as Error)?.message);
  }
  return legacy;
}

export async function clearBiometricKey(): Promise<void> {
  await Keychain.resetGenericPassword({ service: SE_BLOB_SERVICE });
  await clearLegacyItems();
  await deleteSecureEnclaveKey();
  await AsyncStorage.removeItem(BIOMETRIC_PREF_KEY);
}


export async function clearAllVaultData(): Promise<void> {
  clearKeyCache();
  await clearBiometricKey();

  const { clearSecretKey } = await import("./secretKeyStorage");
  await clearSecretKey();

  const keys = await AsyncStorage.getAllKeys();
  const toRemove = keys.filter((k) => k.startsWith("vault-keeper") || k.startsWith("vaultKeeper"));
  if (toRemove.length > 0) {
    await AsyncStorage.multiRemove(toRemove);
  }

  const { clearCachedVaultSignature } = await import("../sync/vaultSignatureCache");
  clearCachedVaultSignature();

  const { clearAutofillCredentials } = await import("./autofillStorage");
  await clearAutofillCredentials();
}

export async function saveVault(
vault: Vault,
password: string,
deriveKeyFn?: DeriveKeyPasswordFn)
: Promise<void> {
  let salt: Uint8Array;
  let key: Uint8Array;

  if (_cachedSalt && _cachedKey) {
    salt = _cachedSalt;
    key = _cachedKey;
  } else {



    const existingRaw = await AsyncStorage.getItem(STORAGE_KEY);
    if (existingRaw) {
      try {
        const existing: StoredPayload = JSON.parse(existingRaw);
        if (existing.saltHex) {
          salt = hexToBytes(existing.saltHex);
        } else {
          salt = generateSaltArgon2();
        }
      } catch {
        salt = generateSaltArgon2();
      }
    } else {
      salt = generateSaltArgon2();
    }
    const deriveFn = deriveKeyFn ?? deriveKeyFromPasswordArgon2;
    key = await deriveFn(password, salt);
    _cachedSalt = salt;
    _cachedKey = key;
  }

  const plaintext = serializeVault(vault);
  const encrypted = encryptVault(plaintext, key, { wipeKeyAfterUse: false });
  const payload: StoredPayload = {
    ciphertext: encrypted.ciphertext,
    nonce: encrypted.nonce,
    saltHex: bytesToHex(salt),
    commitment: encrypted.commitment,
    version: 2
  };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload));









}

export async function createAndSaveVault(
password: string,
deriveKeyFn?: DeriveKeyPasswordFn)
: Promise<Vault> {
  const vault = createEmptyVault();
  clearKeyCache();
  await saveVault(vault, password, deriveKeyFn);
  return vault;
}