










import { logger } from "@vaultkeepr/logger";
import { getActivePremiumUntil, isPremiumUntilValue } from "./utils.js";
export const STORAGE_KEYS = {
  PENDING_OPS: "vaultKeeperPendingOps",
  CUSTOM_FOLDERS: "vaultKeeperCustomFolders",
  STORACHA_SYNC: "vaultKeeperStorachaSync",
  PENDING_UNLOCK: "vaultKeeperPendingUnlock",
  EXTENSION_BACKUP: "vaultKeeperExtensionBackup",
  UNLOCK_DELEGATION: "vaultKeeperUnlockDelegation",
  UNLOCK_DELEGATION_HOURS: "vaultKeeperUnlockDelegationHours",
  AUTOSAVE_DELEGATION: "vaultKeeperAutosaveDelegation",
  SECRET_KEY: "vaultKeeperSecretKey",
  PENDING_SECRET_KEY: "vaultKeeperPendingSecretKey",
  PASSAGE_STATE: "vaultKeeperPassageState",




  SECRET_KEY_SESSION: "vaultKeeperSyncSecretKey",
  UPLOAD_STATUS: "vaultKeeperLastUploadStatus",
  PHISHING_CONFIG: "vk_phishing_config",
  DAPP_VISITS: "vk_dapp_visits",
  SYNC_CONFLICT_PREFIX: "vaultKeeperSyncConflict_",





  BACKUP_RECOVERY: "vaultKeeperBackupRecoveryEnvelope"
};









export const EXTENSION_BACKUP_KEYS = [
"vaultKeeperExtensionBackup_0",
"vaultKeeperExtensionBackup_1",
"vaultKeeperExtensionBackup_2"];






export async function getLocalBackupBlob() {
  const r = await chrome.storage.local.get([
  ...EXTENSION_BACKUP_KEYS,
  STORAGE_KEYS.EXTENSION_BACKUP]
  );
  for (const k of EXTENSION_BACKUP_KEYS) {
    const v = r[k];
    if (typeof v === "string" && v.length > 0) return v;
  }
  const legacy = r[STORAGE_KEYS.EXTENSION_BACKUP];
  return typeof legacy === "string" && legacy.length > 0 ? legacy : null;
}






export async function setLocalBackupBlob(encrypted, checkSession) {
  const r = await chrome.storage.local.get(EXTENSION_BACKUP_KEYS);
  const prev0 = r[EXTENSION_BACKUP_KEYS[0]];
  const prev1 = r[EXTENSION_BACKUP_KEYS[1]];
  if (checkSession) await checkSession();
  await chrome.storage.local.set({
    [EXTENSION_BACKUP_KEYS[0]]: encrypted,
    [EXTENSION_BACKUP_KEYS[1]]: prev0 || "",
    [EXTENSION_BACKUP_KEYS[2]]: prev1 || "",
    [STORAGE_KEYS.EXTENSION_BACKUP]: encrypted
  });
}

const DEFAULT_UNLOCK_DELEGATION_HOURS = 24;
const DEVICE_KEY_STORAGE = "vaultKeeperDeviceKey";
const LICENSE_KEY_PREFIX = "vaultKeeperLicenseKey";
const PREMIUM_UNTIL_PREFIX = "vaultKeeperPremiumUntil";
const MIN_UNLOCK_HOURS = 1;
const MAX_UNLOCK_HOURS = 720;



function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes;
}

function bytesToB64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}



async function getOrCreateDeviceKey() {
  const r = await chrome.storage.local.get(DEVICE_KEY_STORAGE);
  const existing = r[DEVICE_KEY_STORAGE];
  if (typeof existing === "string" && /^[0-9a-f]{64}$/i.test(existing)) {
    return existing;
  }
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  await chrome.storage.local.set({ [DEVICE_KEY_STORAGE]: hex });
  return hex;
}

const SECRET_KEY_SHAPE = /^[0-9a-f]{64}$/i;

function isSecretKeyShape(value) {
  return typeof value === "string" && SECRET_KEY_SHAPE.test(value);
}

// Accepted account keys: the standard 64-hex key, or a single-line string of at least 32
// characters that is neither JSON nor PGP armour. Older clients stored keys in another format,
// and the account identity is derived from the exact string, so it is kept as given.
// The extension's own envelope has the shape {v, iv, ct}. It is never an account key.
function isEnvelopeShape(value) {
  if (typeof value !== "string" || !value.startsWith("{")) return false;
  try {
    const o = JSON.parse(value);
    return !!o && typeof o.v === "number" && typeof o.iv === "string" && typeof o.ct === "string";
  } catch (e) {
    return false;
  }
}

// An account key is the standard 64-hex key or any other string of 32 to 4096 characters, kept exactly
// as given: the account identity is derived from the exact string. Envelopes and PGP armour are refused.
function isAccountKeyShape(value) {
  if (isSecretKeyShape(value)) return true;
  return typeof value === "string" && value.length >= 32 && value.length <= 4096 &&
    !value.includes("BEGIN PGP") && !isEnvelopeShape(value);
}

// Shape only, for diagnosis: lengths and character classes, never the characters themselves.
function describeKeyShape(value) {
  if (typeof value !== "string") return { type: typeof value };
  const count = (re) => (value.match(re) || []).length;
  return {
    type: "string",
    length: value.length,
    startsWithBrace: value.startsWith("{"),
    pgpMarker: value.includes("BEGIN PGP"),
    hexDigits: count(/[0-9a-fA-F]/g),
    upper: count(/[A-Z]/g),
    lower: count(/[a-z]/g),
    digits: count(/[0-9]/g),
    whitespace: count(/\s/g),
    other: count(/[^0-9A-Za-z]/g),
  };
}

// Reads the device key without creating one. A read must never mint a new device key:
// every envelope sealed under the previous one would become unreadable.
async function readDeviceKey() {
  const r = await chrome.storage.local.get(DEVICE_KEY_STORAGE);
  const existing = r[DEVICE_KEY_STORAGE];
  return typeof existing === "string" && /^[0-9a-f]{64}$/i.test(existing) ? existing : null;
}

// Returns the plaintext of an encrypted envelope, or null. It never returns the envelope text.
async function decryptStoredEnvelope(raw) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  try {
    const deviceKey = await readDeviceKey();
    if (!deviceKey) return null;
    const key = await importDeviceKey(deviceKey);
    if (parsed.v === 1 && typeof parsed.iv === "string" && typeof parsed.ct === "string") {
      return await decryptString(raw, key);
    }
    if (Array.isArray(parsed.iv) && Array.isArray(parsed.data)) {
      const pt = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: new Uint8Array(parsed.iv) },
        key,
        new Uint8Array(parsed.data)
      );
      return new TextDecoder().decode(pt);
    }
    return null;
  } catch {
    return null;
  }
}

async function dropSecretKeySession() {
  await chrome.storage.session?.remove(STORAGE_KEYS.SECRET_KEY_SESSION).catch(() => {});
}

async function importDeviceKey(hex) {
  return crypto.subtle.importKey(
    "raw",
    hexToBytes(hex),
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"]
  );
}

async function encryptString(plain, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(plain)
  );
  return JSON.stringify({
    v: 1,
    iv: bytesToB64(iv),
    ct: bytesToB64(new Uint8Array(ct))
  });
}

async function decryptString(envelope, key) {
  const parsed = JSON.parse(envelope);
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b64ToBytes(parsed.iv) },
    key,
    b64ToBytes(parsed.ct)
  );
  return new TextDecoder().decode(pt);
}








async function encryptSecretKeyForLocal(plain) {
  const deviceKey = await getOrCreateDeviceKey();
  const key = await importDeviceKey(deviceKey);
  return encryptString(plain, key);
}






export async function encryptWithDeviceKey(plain) {
  try {
    const deviceKey = await getOrCreateDeviceKey();
    const key = await importDeviceKey(deviceKey);
    return await encryptString(plain, key);
  } catch (e) {
    logger.warn("[VK-storage] encryptWithDeviceKey failed:", e?.message);
    return null;
  }
}





export async function decryptWithDeviceKey(envelope) {
  try {
    if (!envelope || typeof envelope !== "string") return null;
    const deviceKey = await getOrCreateDeviceKey();
    const key = await importDeviceKey(deviceKey);
    return await decryptString(envelope, key);
  } catch (e) {
    logger.warn("[VK-storage] decryptWithDeviceKey failed:", e?.message);
    return null;
  }
}






















function isValidLicenseValue(v) {




  return typeof v === "string" && v.length >= 4;
}

function isValidPremiumUntilValue(v) {
  if (typeof v !== "string" || v.length === 0) return false;
  const t = Date.parse(v);
  return Number.isFinite(t);
}








export async function findStoredLicenseKey(address) {
  try {
    const all = await chrome.storage.local.get(null);
    const scoped = address ?
    `${LICENSE_KEY_PREFIX}_${address.toLowerCase()}` :
    null;

    if (scoped && isValidLicenseValue(all[scoped])) return all[scoped];

    if (isValidLicenseValue(all[LICENSE_KEY_PREFIX])) {
      return all[LICENSE_KEY_PREFIX];
    }


    const prefix = `${LICENSE_KEY_PREFIX}_0x`;
    const candidates = Object.keys(all).
    filter((k) => k.startsWith(prefix) && k !== scoped).
    sort();
    for (const k of candidates) {
      if (isValidLicenseValue(all[k])) return all[k];
    }
    return null;
  } catch {
    return null;
  }
}











export async function findStoredPremiumUntil(address) {
  const empty = { until: null, key: null };
  try {
    const all = await chrome.storage.local.get(null);
    const scoped = address ?
    `${PREMIUM_UNTIL_PREFIX}_${address.toLowerCase()}` :
    null;
    if (scoped && isValidPremiumUntilValue(all[scoped])) {
      return { until: all[scoped], key: scoped };
    }
    if (isValidPremiumUntilValue(all[PREMIUM_UNTIL_PREFIX])) {
      return { until: all[PREMIUM_UNTIL_PREFIX], key: PREMIUM_UNTIL_PREFIX };
    }
    const prefix = `${PREMIUM_UNTIL_PREFIX}_0x`;
    const candidates = Object.keys(all).
    filter((k) => k.startsWith(prefix) && k !== scoped).
    sort();
    for (const k of candidates) {
      if (isValidPremiumUntilValue(all[k])) {
        return { until: all[k], key: k };
      }
    }
    return empty;
  } catch {
    return empty;
  }
}











export async function getStoredSecretKey() {
  try {
    try {
      const session = await chrome.storage.session.get(STORAGE_KEYS.SECRET_KEY_SESSION);
      const sessionSk = session[STORAGE_KEYS.SECRET_KEY_SESSION];
      if (isAccountKeyShape(sessionSk)) return sessionSk;
      if (sessionSk != null) await dropSecretKeySession();
    } catch {}

    const r = await chrome.storage.local.get(STORAGE_KEYS.SECRET_KEY);
    const raw = r[STORAGE_KEYS.SECRET_KEY];
    if (raw == null) return null;
    if (typeof raw !== "string") {
      logger.warn("[VK-storage] getStoredSecretKey: stored value has an unexpected type");
      return null;
    }

    if (!raw.startsWith("{")) {
      // Legacy plaintext: accept it only when it is a real key, then move it under encryption.
      if (!isAccountKeyShape(raw)) {
        logger.warn("[VK-storage] getStoredSecretKey: legacy value is not a valid key (value not logged)");
        return null;
      }
      const envelope = await encryptSecretKeyForLocal(raw).catch(() => null);
      if (!envelope) {
        logger.warn("[VK-storage] getStoredSecretKey: legacy migration failed");
        return null;
      }
      await chrome.storage.local.set({ [STORAGE_KEYS.SECRET_KEY]: envelope });
      chrome.storage.session?.set({ [STORAGE_KEYS.SECRET_KEY_SESSION]: raw }).catch(() => {});
      return raw;
    }

    // Encrypted envelope: only its plaintext can be returned, never the envelope text.
    const sk = await decryptStoredEnvelope(raw);
    if (!isAccountKeyShape(sk)) {
      logger.warn("[VK-storage] getStoredSecretKey: stored key cannot be read on this device (value not logged)");
      await dropSecretKeySession();
      return null;
    }
    chrome.storage.session?.set({ [STORAGE_KEYS.SECRET_KEY_SESSION]: sk }).catch(() => {});
    return sk;
  } catch (e) {
    return null;
  }
}

export async function cacheSecretKeyInSession(sk) {
  if (!isAccountKeyShape(sk)) {
    logger.warn("[VK-storage] cacheSecretKeyInSession: refused a value that is not a valid key (value not logged)", describeKeyShape(sk));
    return false;
  }
  try {
    await chrome.storage.session.set({ [STORAGE_KEYS.SECRET_KEY_SESSION]: sk });
  } catch {}
  try {
    const envelope = await encryptSecretKeyForLocal(sk);
    await chrome.storage.local.set({ [STORAGE_KEYS.SECRET_KEY]: envelope });
    return true;
  } catch {
    return false;
  }
}

export async function generateAndStoreSecretKey() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const key = Array.from(bytes).
  map((b) => b.toString(16).padStart(2, "0")).
  join("");



  const envelope = await encryptSecretKeyForLocal(key);
  await chrome.storage.local.set({ [STORAGE_KEYS.SECRET_KEY]: envelope });
  chrome.storage.session?.set({ [STORAGE_KEYS.SECRET_KEY_SESSION]: key }).catch(() => {});
  if (process.env.NODE_ENV !== "production") {
    logger.debug("[VK-storage] Secret Key generated: <redacted>");
  }
  return key;
}






// Pending key of the passage to a key (keyPassage.ts). It is never the identity: getStoredSecretKey
// does not read it. Encrypted with the device key, like the committed key.
const SECRET_KEY_HEX_RE = /^[0-9a-f]{64}$/i;

export function isSecretKeyHex(value) {
  return typeof value === "string" && SECRET_KEY_HEX_RE.test(value);
}

/**
 * Storage adapter for the pending key: the shape passageClient expects (read, write, clear).
 * The dependencies are injectable so the adapter is tested without a browser.
 */
export function createPendingKeyAdapter({
  getStorage = () => chrome.storage.local,
  encrypt = encryptWithDeviceKey,
  decrypt = decryptWithDeviceKey,
  storageKey = STORAGE_KEYS.PENDING_SECRET_KEY
} = {}) {
  const read = async () => {
    const r = await getStorage().get(storageKey);
    const envelope = r?.[storageKey];
    if (typeof envelope !== "string" || envelope.length === 0) return null;
    const secretKey = await decrypt(envelope);
    return isSecretKeyHex(secretKey) ? secretKey : null;
  };
  return {
    read,
    async write(secretKey) {
      if (!isSecretKeyHex(secretKey)) throw new Error("pending key: invalid key");
      const envelope = await encrypt(secretKey);
      if (typeof envelope !== "string" || envelope.length === 0) {
        throw new Error("pending key: encryption failed");
      }
      await getStorage().set({ [storageKey]: envelope });
      // The pending key may be the only copy: check it reads back before the caller relies on it.
      if ((await read()) !== secretKey) {
        await getStorage().remove(storageKey);
        throw new Error("pending key: stored copy does not match");
      }
    },
    async clear() {
      await getStorage().remove(storageKey);
    }
  };
}

export const pendingSecretKeyStorage = createPendingKeyAdapter();

/** True when the committed key is stored durably on this device: its encrypted copy decrypts to it. */
export async function isCommittedSecretKeyStored(secretKey) {
  if (!isAccountKeyShape(secretKey)) return false;
  try {
    const r = await chrome.storage.local.get(STORAGE_KEYS.SECRET_KEY);
    const envelope = r?.[STORAGE_KEYS.SECRET_KEY];
    if (typeof envelope !== "string") return false;
    return (await decryptWithDeviceKey(envelope)) === secretKey;
  } catch {
    return false;
  }
}

export async function forgetSessionSecretKey() {
  try {
    await chrome.storage.session.remove(STORAGE_KEYS.SECRET_KEY_SESSION);
  } catch {}
}

const PASSAGE_KEY_STATES = ["pass_to_key", "pair_required", "join_or_create"];

/**
 * Last read of the legacy pointer of a key-less account, for this browser session (session storage,
 * cleared at lock). Null means unknown: the write guard then refuses writes (fail closed).
 */
export async function getPassageStateCache() {
  try {
    const r = await chrome.storage.session.get(STORAGE_KEYS.PASSAGE_STATE);
    const v = r?.[STORAGE_KEYS.PASSAGE_STATE];
    if (!v || typeof v.address !== "string" || !PASSAGE_KEY_STATES.includes(v.kind)) return null;
    return { address: v.address, kind: v.kind };
  } catch {
    return null;
  }
}

export async function setPassageStateCache({ address, kind }) {
  if (typeof address !== "string" || address.length === 0 || !PASSAGE_KEY_STATES.includes(kind)) {
    throw new Error("passage state: invalid value");
  }
  await chrome.storage.session.set({
    [STORAGE_KEYS.PASSAGE_STATE]: { address: address.toLowerCase(), kind }
  });
}

export async function clearPassageStateCache() {
  try {
    await chrome.storage.session.remove(STORAGE_KEYS.PASSAGE_STATE);
  } catch {}
}





export async function getStoredUnlockDelegation(address) {
  try {
    const r = await chrome.storage.local.get(STORAGE_KEYS.UNLOCK_DELEGATION);
    const data = r[STORAGE_KEYS.UNLOCK_DELEGATION];
    if (
    !data ||
    !address ||
    data.address?.toLowerCase() !== address.toLowerCase())

    return null;
    if (
    !data.signature ||
    !data.expiryTimestamp ||
    Date.now() >= data.expiryTimestamp * 1000)

    return null;
    return data.signature;
  } catch {
    return null;
  }
}








export async function getUnlockDelegationHours() {
  const r = await chrome.storage.local.get(
    STORAGE_KEYS.UNLOCK_DELEGATION_HOURS
  );
  const v = r[STORAGE_KEYS.UNLOCK_DELEGATION_HOURS];
  const n = v != null ? parseInt(v, 10) : NaN;
  if (
  Number.isFinite(n) &&
  n >= MIN_UNLOCK_HOURS &&
  n <= MAX_UNLOCK_HOURS)
  {
    return n;
  }
  return DEFAULT_UNLOCK_DELEGATION_HOURS;
}




export async function setStoredUnlockDelegation(address, signature, checkSession) {
  try {
    const hours = await getUnlockDelegationHours();
    if (checkSession) await checkSession();
    await chrome.storage.local.set({
      [STORAGE_KEYS.UNLOCK_DELEGATION]: {
        address: address.toLowerCase(),
        signature,
        expiryTimestamp: Math.floor(Date.now() / 1000) + hours * 3600
      }
    });
  } catch (e) {
    if (typeof __DEV__ !== "undefined" && __DEV__)
    logger.warn("[VK-storage] setStoredUnlockDelegation:", e);
  }
}




export async function getUnlockDelegationUiStatus() {
  try {
    const r = await chrome.storage.local.get(STORAGE_KEYS.UNLOCK_DELEGATION);
    const data = r[STORAGE_KEYS.UNLOCK_DELEGATION];
    const wallet = null;

    if (!data?.signature || !data.expiryTimestamp) {
      return { status: "none" };
    }
    const now = Math.floor(Date.now() / 1000);
    if (now >= data.expiryTimestamp) {
      return { status: "expired" };
    }
    const expiresAtMs = data.expiryTimestamp * 1000;
    if (wallet && data.address && data.address.toLowerCase() !== wallet) {
      return { status: "otherWallet", expiresAtMs };
    }
    return { status: "active", expiresAtMs, address: data.address };
  } catch {
    return { status: "none" };
  }
}






export async function getPendingOps() {
  const r = await chrome.storage.local.get(STORAGE_KEYS.PENDING_OPS);
  return r[STORAGE_KEYS.PENDING_OPS] || [];
}




export async function appendPendingOp(type, data) {
  const ops = await getPendingOps();
  ops.push({ type, data, ts: Date.now() });
  await chrome.storage.local.set({ [STORAGE_KEYS.PENDING_OPS]: ops });
}




export async function clearPendingOps() {
  await chrome.storage.local.set({ [STORAGE_KEYS.PENDING_OPS]: [] });
}
































export async function setSyncConflict(address, descriptor) {
  const key = STORAGE_KEYS.SYNC_CONFLICT_PREFIX + address.toLowerCase();
  await chrome.storage.local.set({ [key]: descriptor });
}




export async function getSyncConflict(address) {
  const key = STORAGE_KEYS.SYNC_CONFLICT_PREFIX + address.toLowerCase();
  const r = await chrome.storage.local.get(key);
  return r[key] || null;
}




export async function clearSyncConflict(address) {
  const key = STORAGE_KEYS.SYNC_CONFLICT_PREFIX + address.toLowerCase();
  await chrome.storage.local.remove(key);
}

export async function getVaultEntries() {
  const data = await chrome.storage.session.get([
  "vaultEntries",
  "vaultLocked"]
  );
  const entries = data?.vaultEntries;
  // After an extension/browser restart chrome.storage.session is cleared:
  // a missing entries array is a locked vault, never an empty unlocked one.
  const locked = data?.vaultLocked === true || !Array.isArray(entries);
  logger.debug("[VK-bg-get] getVaultEntries", {
    entriesCount: Array.isArray(entries) ? entries.length : "no-entries",
    locked
  });
  if (locked) return { entries: [], locked: true, isPremium: false };



  const premiumUntil = await getActivePremiumUntil();
  const isPremium = isPremiumUntilValue(premiumUntil);
  return {
    entries: Array.isArray(entries) ? entries : [],
    locked: false,
    isPremium
  };
}






export async function getLocal(key) {
  try {
    const r = await chrome.storage.local.get(key);
    return r[key] || null;
  } catch {
    return null;
  }
}




export async function setLocal(key, value) {
  try {
    await chrome.storage.local.set({ [key]: value });
  } catch (e) {
    logger.warn("[VK-storage] setLocal failed:", e);
  }
}




export async function removeLocal(key) {
  try {
    await chrome.storage.local.remove(key);
  } catch (e) {
    logger.warn("[VK-storage] removeLocal failed:", e);
  }
}




export async function getSession(key) {
  try {
    const r = await chrome.storage.session.get(key);
    return r[key] || null;
  } catch {
    return null;
  }
}




export async function setSession(key, value) {
  try {
    await chrome.storage.session.set({ [key]: value });
  } catch (e) {
    logger.warn("[VK-storage] setSession failed:", e);
  }
}



















let cachedPasswordSync = null;
let cachedPasswordHydrated = false;





let backupKeyCache = null;


export function getBackupKeyCache() {
  return backupKeyCache;
}


export function setBackupKeyCache(cache) {
  backupKeyCache = cache;
}











let _persistSession = true;

const PERSIST_SESSION_KEY = "vaultKeeperPersistSession";
const CACHED_PASSWORD_SESSION_KEY = "vaultKeeperCachedPassword";






export async function initPersistSession() {
  try {
    const r = await chrome.storage.local.get(PERSIST_SESSION_KEY);
    if (r?.[PERSIST_SESSION_KEY] === "false") _persistSession = false;else
    _persistSession = true;
  } catch {
    _persistSession = true;
  }
}





export function initPersistSessionSync() {
  if (typeof chrome === "undefined" || !chrome.storage?.onChanged) return;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes?.[PERSIST_SESSION_KEY]) {
      _persistSession = changes[PERSIST_SESSION_KEY].newValue !== "false";
      if (!_persistSession) {

        logger.warn("[VK-storage] persistSession disabled — wiping cached password");
        chrome.storage.session.
        remove(CACHED_PASSWORD_SESSION_KEY).
        catch(() => {});
      }
    }


    if (area === "session" && changes?.vaultLocked?.newValue === true) {
      chrome.storage.session.remove(STORAGE_KEYS.PASSAGE_STATE).catch(() => {});
      logger.warn("[VK-storage] vault locked — wiping cached password");
      chrome.storage.session.
      remove(CACHED_PASSWORD_SESSION_KEY).
      catch(() => {});
    }
  });
}





export function setPersistSession(enabled) {
  _persistSession = !!enabled;
  if (!_persistSession) {
    chrome.storage.session.remove(CACHED_PASSWORD_SESSION_KEY).catch(() => {});
  }
}

export function isPersistSession() {
  return _persistSession;
}





export async function clearPersistedPassword() {
  try {
    logger.warn("[VK-storage] clearPersistedPassword called — wiping cached password");
    await chrome.storage.session.remove(CACHED_PASSWORD_SESSION_KEY);
  } catch {

  }
}

export function setCachedPassword(password) {
  cachedPasswordSync = password;
  cachedPasswordHydrated = true;



  backupKeyCache = null;
  if (_persistSession) {



    if (password == null) {
      logger.warn("[VK-storage] setCachedPassword(null) — wiping cached password");
      chrome.storage.session.
      remove(CACHED_PASSWORD_SESSION_KEY).
      catch(() => {});
    } else {
      chrome.storage.session.
      set({ [CACHED_PASSWORD_SESSION_KEY]: password }).
      catch((e) => logger.warn("[VK-storage] cached password session write failed:", e?.message || e));
    }
  } else {
    logger.warn("[VK-storage] setCachedPassword skipped — persistSession disabled");
  }
}





export function getCachedPassword() {
  return cachedPasswordSync;
}









export async function getCachedPasswordAsync() {
  if (cachedPasswordSync) return cachedPasswordSync;
  if (_persistSession) {
    try {
      const r = await chrome.storage.session.get(CACHED_PASSWORD_SESSION_KEY);
      const pwd = r?.[CACHED_PASSWORD_SESSION_KEY];
      if (typeof pwd === "string" && pwd.length > 0) {
        cachedPasswordSync = pwd;
        cachedPasswordHydrated = true;
        return pwd;
      }
    } catch {

    }
  }
  return null;
}




export async function clearSession() {
  try {
    await chrome.storage.session.clear();
  } catch (e) {
    logger.warn("[VK-storage] clearSession failed:", e);
  }
}