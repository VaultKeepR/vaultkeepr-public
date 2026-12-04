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
import { biometricKeyStore, biometricKeyStoreOrNull } from "./biometricKeyStore";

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



// Biometric unlock (C7). The master key and master password are wrapped by a hardware-backed
// Keystore key (BiometricKeyStore native module): writes need no prompt, each read needs one
// BiometricPrompt. The legacy plaintext Keychain items (BIOMETRY_CURRENT_SET) are only read to
// migrate, then removed.

interface BiometricSecrets {
  key: string;
  pwd: string;
}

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

export async function isBiometricPrefEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(BIOMETRIC_PREF_KEY)) === "1";
}

async function unlockWrappedSecrets(title: string): Promise<BiometricSecrets | null> {
  const store = biometricKeyStore();
  if (!store.hasSecrets()) return null;
  const json = await store.unlockSecrets(title, _localeStrings.cancel);
  return json ? (JSON.parse(json) as BiometricSecrets) : null;
}

async function removeLegacySecrets(): Promise<void> {
  await Keychain.resetGenericPassword({ service: BIOMETRIC_SERVICE });
  await Keychain.resetGenericPassword({ service: BIOMETRIC_PASSWORD_SERVICE });
  await Keychain.resetGenericPassword({ service: BIOMETRIC_COMBINED_SERVICE });
}

/** Reads the legacy plaintext items (one prompt per Keychain read). Null when absent or cancelled. */
async function readLegacySecrets(): Promise<BiometricSecrets | null> {
  const combined = await Keychain.getGenericPassword(getCombinedKeychainReadOptions());
  if (combined) {
    const parsed = JSON.parse(combined.password);
    return { key: parsed.key, pwd: parsed.pwd || "" };
  }
  const keyItem = await Keychain.getGenericPassword(getKeychainReadOptions());
  if (!keyItem || !keyItem.password) return null;
  const pwdItem = await Keychain.getGenericPassword(getPasswordKeychainReadOptions());
  return { key: keyItem.password, pwd: (pwdItem && pwdItem.password) || "" };
}

/**
 * Moves a legacy plaintext item into the wrapped store. The legacy items are removed only when the
 * new item decrypts back to the same secrets. Otherwise the wrapped item is dropped and the legacy
 * items stay, so nothing is lost.
 */
async function migrateLegacySecrets(legacy: BiometricSecrets): Promise<BiometricSecrets> {
  const store = biometricKeyStore();
  const wrote = await store.saveSecrets(JSON.stringify(legacy)).catch(() => false);
  if (!wrote) return legacy;
  const verified = await unlockWrappedSecrets(_localeStrings.unlockTitle).catch(() => null);
  if (!verified || verified.key !== legacy.key || verified.pwd !== legacy.pwd) {
    await store.clearSecrets().catch(() => undefined);
    return legacy;
  }
  await removeLegacySecrets();
  return verified;
}

async function readBiometricSecrets(title: string): Promise<BiometricSecrets | null> {
  if (biometricKeyStore().hasSecrets()) {
    const secrets = await unlockWrappedSecrets(title);
    if (secrets) await removeLegacySecrets();
    return secrets;
  }
  const legacy = await readLegacySecrets().catch(() => null);
  if (!legacy) return null;
  return migrateLegacySecrets(legacy);
}

export async function setBiometricPrefEnabled(enabled: boolean, password?: string): Promise<void> {
  if (enabled) {
    if (!_cachedKey) throw new Error(_localeStrings.noCachedKey);
    const saved = await biometricKeyStore().saveSecrets(
      JSON.stringify({ key: bytesToHex(_cachedKey), pwd: password || "" })
    );
    if (!saved) throw new Error("Biometric key store write failed");
    await removeLegacySecrets();
    await AsyncStorage.setItem(BIOMETRIC_PREF_KEY, "1");
  } else {
    await clearBiometricKey();
  }
}


export async function setBiometricPassword(password: string): Promise<void> {
  const pref = await AsyncStorage.getItem(BIOMETRIC_PREF_KEY);
  if (pref !== "1" || !_cachedKey) return;
  try {
    await biometricKeyStore().saveSecrets(
      JSON.stringify({ key: bytesToHex(_cachedKey), pwd: password })
    );
  } catch {

  }
}


export async function getBiometricPassword(): Promise<string | null> {
  try {
    const secrets = await readBiometricSecrets(_localeStrings.syncTitle);
    return secrets ? secrets.pwd : null;
  } catch {
    return null;
  }
}


export async function getBiometricKey(): Promise<Uint8Array | null> {
  try {
    const secrets = await readBiometricSecrets(_localeStrings.unlockTitle);
    if (!secrets || !secrets.key) return null;
    return hexToBytes(secrets.key);
  } catch {
    return null;
  }
}


export async function getBiometricCombined(): Promise<{key: Uint8Array;pwd: string;} | null> {
  try {
    const secrets = await readBiometricSecrets(_localeStrings.unlockTitle);
    if (!secrets || !secrets.key) return null;
    return { key: hexToBytes(secrets.key), pwd: secrets.pwd || "" };
  } catch {
    return null;
  }
}


export async function clearBiometricKey(): Promise<void> {
  await biometricKeyStoreOrNull()?.clearSecrets();
  await removeLegacySecrets();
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