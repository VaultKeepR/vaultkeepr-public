import { assertCanWrite } from "./writeGate";




















let _syncModule: typeof import("@vaultkeepr/sync") | null = null;
let _wasmChecked = false;
let _wasmAvailable = false;


import { fetchFromStorage, publishToNode, publishIpnsName, createIpnsKey } from "@vaultkeepr/ipfs";
import { getStoredSecretKey, readSecretKeyStrict } from "../storage/secretKeyStorage";
import { getPersonalNode, applyPersonalReadGateways, setPersonalNodeIpnsName } from "../storage/personalNode";
import {identityFromKey} from "./keyIdentity";
import {signOwnerProof} from "./ownerProof";
import { ensureKeyedPointerMigrated, resolvePointerAddress } from "./pointerAddress";

function isWasmAvailable(): boolean {
  if (_wasmChecked) return _wasmAvailable;
  _wasmChecked = true;
  try {

    const bytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    const mod = new WebAssembly.Module(bytes);
    const inst = new WebAssembly.Instance(mod);
    _wasmAvailable = inst !== null && typeof inst.exports === "object";
  } catch {
    _wasmAvailable = false;
  }
  if (__DEV__) logger.debug(`[ipfsSync] WebAssembly available: ${_wasmAvailable}`);
  return _wasmAvailable;
}


async function getSyncModule(): Promise<typeof import("@vaultkeepr/sync") | null> {
  if (!isWasmAvailable()) return null;
  if (!_syncModule) {
    _syncModule = await import("@vaultkeepr/sync");
  }
  return _syncModule;
}
import {deriveV3Key} from "./kdfRoute";
import {
  encryptVault,
  decryptWithCandidates,
  DecryptCandidatesError,
  type DecryptCandidate,
  deriveKeyFromPasswordArgon2,
  deriveKeyFromPasswordAndSignatureArgon2,
  generateSaltArgon2,
  parseVault,
  serializeVault,
  threeWayMerge,
  type Vault,
  type EncryptedVault } from
"@vaultkeepr/core";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";

import { logger } from "@vaultkeepr/logger";
import {
  PAYLOAD_VERSION_CURRENT,
  MOBILE_MIN_PAYLOAD_VERSION } from
"@vaultkeepr/core";
import { readPublishedPayload } from "./publishedPayload";
export const SIGN_MESSAGE_PREFIX = "VaultKeepR:";


export interface PasswordPayload {
  ciphertext: string;
  nonce: string;
  salt: string;
  commitment?: string;
  version: number;
  updatedAt?: number;
}

export function getPayloadUpdatedAt(p: PasswordPayload): number {
  return p?.updatedAt ?? 0;
}

const STORAGE_CID_PREFIX = "vault-keeper-cid-";
const STORAGE_BACKUP_PREFIX = "vault-keeper-backup-";
const STORAGE_LAST_UPDATED_PREFIX = "vault-keeper-last-updated-";

export function storageKeyCid(addr: string): string {
  return `${STORAGE_CID_PREFIX}${addr.toLowerCase()}`;
}

export function storageKeyBackup(addr: string): string {
  return `${STORAGE_BACKUP_PREFIX}${addr.toLowerCase()}`;
}

export function storageKeyLastUpdatedAt(addr: string): string {
  return `${STORAGE_LAST_UPDATED_PREFIX}${addr.toLowerCase()}`;
}

const LOG = (s: string) => {
  try {
    if (typeof __DEV__ !== "undefined" && __DEV__) logger.warn("[loadFromIpfs]", s);
  } catch {

  }
};

export type DeriveKeyFn = (
password: string,
signatureHex: string,
salt: Uint8Array)
=> Promise<Uint8Array>;


export async function loadFromIpfs(
cid: string,
password: string,
signature: string,
_unused?: unknown,
deriveKeyFn?: DeriveKeyFn)
: Promise<Vault> {
  LOG("Fetch IPFS…");
  await applyPersonalReadGateways();
  let raw: string;
  try {
    raw = await fetchFromStorage(cid);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.warn("[loadFromIpfs] Fetch échoué:", msg);
    throw e;
  }
  LOG("Fetch OK, parse payload…");
  const payload = readPublishedPayload(raw);
  if (!payload.salt) {
    throw new Error("Format de payload invalide.");
  }
  const version = payload.version;
  if (version < MOBILE_MIN_PAYLOAD_VERSION) {
    throw new Error(
      `Version de payload non supportée : ${version} (attendu au moins ${MOBILE_MIN_PAYLOAD_VERSION}).`
    );
  }
  const salt = hexToBytes(payload.salt);
  const encrypted: EncryptedVault = {
    ciphertext: payload.ciphertext,
    nonce: payload.nonce,
    commitment: payload.commitment,
    version: payload.commitment ? 2 : 1
  };

  function parseDecryptedVault(plaintext: string | Uint8Array): Vault {
    const sync = _syncModule;
    if (sync) {
      const format = sync.detectPayloadFormat(plaintext);
      if (format === "crdt") {
        let doc = sync.importBinary(plaintext as Uint8Array);

        if (sync.purgeTombstones) {
          doc = sync.purgeTombstones(doc);
        }
        return sync.toVault(doc);
      } else {






        return parseVault(plaintext as string);
      }
    } else {
      if (typeof plaintext === "string") {
        return parseVault(plaintext);
      }
      throw new Error("CRDT binary payload requires WebAssembly support.");
    }
  }

  const syncMod = await getSyncModule();
  if (syncMod) _syncModule = syncMod;


  // Passwordless identities: the extension writes Argon2(secretKey, salt) (background-src/vault-sync.js),
  // so a secret-key payload is only readable with the stored secret key. Try it first when present.
  const storedSecretKey = await readSecretKeyStrict();
  // Argon2 runs in the WebView when one is given: the JS derivation takes seconds on the phone's JS
  // engine and blocks the UI thread. It is only the fallback when no WebView derivation is available.
  const webviewDerive = deriveKeyFn && deriveKeyFn !== (deriveKeyFromPasswordAndSignatureArgon2 as unknown as DeriveKeyFn) ? deriveKeyFn : null;

  const candidates: DecryptCandidate[] = [];
  if (storedSecretKey) {
    candidates.push({
      label: "V4-secretKey",
      deriveKey: () => {
        LOG("Tentative V4-secretKey...");
        return webviewDerive ? webviewDerive(storedSecretKey, "", salt) : deriveKeyFromPasswordArgon2(storedSecretKey, salt);
      }
    });
  }
  if (webviewDerive) {
    candidates.push({
      label: "V4-webview",
      deriveKey: () => {
        LOG("Tentative V4-webview...");
        return webviewDerive(password, "", salt);
      }
    });
  } else {
    candidates.push({
      label: "V4-core",
      deriveKey: () => {
        LOG("Tentative V4-core...");
        return deriveKeyFromPasswordArgon2(password, salt);
      }
    });
  }


  if (signature) {
    const cleanSig = signature.replace(/^0x/i, "").toLowerCase();
    if (cleanSig.length >= 128) {
      const normalizedSig = "0x" + cleanSig.slice(0, 128);
      candidates.push({
        label: "V3 fallback",
        deriveKey: () => {
          LOG("V3 fallback: sig normalisée...");
          return deriveV3Key(webviewDerive, deriveKeyFromPasswordAndSignatureArgon2, password, normalizedSig, salt);
        }
      });
    }
  }

  try {
    return await decryptWithCandidates(
      encrypted,
      candidates,
      (plaintext, label) => {
        LOG(`Déchiffrement OK (${label})`);
        return parseDecryptedVault(plaintext);
      },
      (failure) => LOG(`${failure.label} échoué: ${failure.message.slice(0, 60)}`)
    );
  } catch (e) {
    const sawInvalidCommitment = e instanceof DecryptCandidatesError && e.sawInvalidCommitment;
    throw new Error(sawInvalidCommitment ? "Mot de passe incorrect." : "Déchiffrement impossible : mot de passe incorrect.");
  }
}

















export function mergeVaults(local: Vault, remote: Vault, base?: Vault | null): Vault {
  return threeWayMerge(base ?? null, local, remote);
}


export async function encryptVaultPayload(
vault: Vault,
password: string,
_signature?: string,
_deriveKeyFn?: DeriveKeyFn)
: Promise<string> {


  if (typeof __DEV__ !== "undefined" && __DEV__) {
    logger.debug("[encryptVaultPayload] Starting V4 (password-only)...");
  }
  const salt = generateSaltArgon2();

  if (typeof __DEV__ !== "undefined" && __DEV__) {
    logger.debug("[encryptVaultPayload] deriving key...");
  }

  // Passwordless identities must write what the extension reads: Argon2(secretKey, salt).
  // Password-only identities keep the existing derivation (unchanged).
  const encryptSecretKey = await readSecretKeyStrict();
  let key: Uint8Array;
  // Same rule as the read path: Argon2 in the WebView when one is given, the JS derivation only as fallback.
  const webviewDerive = _deriveKeyFn && _deriveKeyFn !== (deriveKeyFromPasswordAndSignatureArgon2 as unknown as DeriveKeyFn) ? _deriveKeyFn : null;
  if (encryptSecretKey) {
    key = webviewDerive ? await webviewDerive(encryptSecretKey, "", salt) : await deriveKeyFromPasswordArgon2(encryptSecretKey, salt);
  } else if (webviewDerive) {
    key = await webviewDerive(password, "", salt);
  } else {
    key = await deriveKeyFromPasswordArgon2(password, salt);
  }
  if (typeof __DEV__ !== "undefined" && __DEV__) {
    logger.debug("[encryptVaultPayload] key derived! serializing...");
  }


  const plaintext = serializeVault(vault);
  if (typeof __DEV__ !== "undefined" && __DEV__) {
    logger.debug("[encryptVaultPayload] serialized, encrypting...");
  }
  const encrypted = encryptVault(plaintext, key);
  if (typeof __DEV__ !== "undefined" && __DEV__) {
    logger.debug("[encryptVaultPayload] encrypted! preparing payload...");
  }
  const payload: PasswordPayload = {
    ciphertext: encrypted.ciphertext,
    nonce: encrypted.nonce,
    salt: bytesToHex(salt),
    commitment: encrypted.commitment,
    version: PAYLOAD_VERSION_CURRENT,
    updatedAt: Date.now()
  };
  return JSON.stringify(payload);
}

const API_BASE = process.env.EXPO_PUBLIC_API_URL || "https://app.vaultkeepr.xyz";
const CID_SIGN_PREFIX = "VaultKeepR CID Update:";

export interface AutosaveDelegation {
  signature: string;
  sessionId: string;
  expiryTimestamp: number;
}

function logFetchError(url: string, e: unknown): void {
  const parts: string[] = [
  "[ipfsSync] fetch failed",
  "url: " + url,
  "msg: " + (e instanceof Error ? e.message : String(e))];

  if (e instanceof Error && e.cause) {
    parts.push("cause: " + (e.cause instanceof Error ? e.cause.message : String(e.cause)));
  }
  if (e && typeof e === "object") {
    try {
      const keys = Object.getOwnPropertyNames(e);
      if (keys.length > 0) parts.push("keys: " + keys.join(","));
    } catch (_) {}
  }
  logger.warn(parts.join(" | "));
}


function postWithXHR(url: string, body: string): Promise<{status: number;data: unknown;}> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const timeout = setTimeout(() => {
      xhr.abort();
      reject(new Error("Timeout 60s"));
    }, 60000);
    xhr.onload = () => {
      clearTimeout(timeout);
      let data: unknown;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {
        data = { error: xhr.responseText };
      }
      resolve({ status: xhr.status, data });
    };
    xhr.onerror = () => {
      clearTimeout(timeout);
      reject(new Error("XHR network error"));
    };
    xhr.ontimeout = () => {
      clearTimeout(timeout);
      reject(new Error("XHR timeout"));
    };
    xhr.open("POST", url);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.timeout = 60000;
    xhr.send(body);
  });
}


export interface PasskeyAuthHint {
  signature: string;
  authMode?: "passkey-ecdsa";
  expectedCid?: string;
}

export async function uploadToIpfsWithDelegation(
payloadStr: string,
address: string,
delegation: AutosaveDelegation,
passkeyAuth?: PasskeyAuthHint)
: Promise<{cid: string;}> {
  // Lecture seule sans clé secrète : aucune écriture du pointeur (keyPassage.ts).
  assertCanWrite(!!(await getStoredSecretKey()));
  const url = `${API_BASE.replace(/\/$/, "")}/api/ipfs/upload`;
  const bodyObj: any = {
    encryptedPayload: payloadStr,
    walletAddress: await resolvePointerAddress(address),
    delegationSignature: delegation.signature,
    sessionId: delegation.sessionId,
    expiryTimestamp: delegation.expiryTimestamp,
    pointerWrite: false
  };
  if (passkeyAuth?.authMode === "passkey-ecdsa") {
    bodyObj.authType = "passkey-ecdsa";
    if (passkeyAuth.expectedCid) bodyObj.expectedCid = passkeyAuth.expectedCid;
  }
  const body = JSON.stringify(bodyObj);
  logger.debug("[ipfsSync] uploadToIpfsWithDelegation", url, "(XHR)");
  let status: number;
  let data: {cid?: string;error?: string;};
  try {
    const result = await postWithXHR(url, body);
    status = result.status;
    data = result.data as {cid?: string;error?: string;} || {};
  } catch (e) {
    logFetchError(url, e);
    throw e;
  }
  if (typeof __DEV__ !== "undefined" && __DEV__) {
    logger.debug("[ipfsSync] upload response", status, data?.cid ? "OK" : "err", data?.error || "");
  }
  if (status < 200 || status >= 300) throw new Error(data?.error || `Upload IPFS: ${status}`);
  const cid = data?.cid;
  if (!cid) throw new Error("Upload IPFS: CID manquant");
  return { cid };
}





export async function uploadToIpfsWithWalletSig(
payloadStr: string,
address: string,
signature: string,
message: string,
passkeyAuth?: PasskeyAuthHint)
: Promise<{cid: string;}> {
  // Lecture seule sans clé secrète : aucune écriture du pointeur (keyPassage.ts).
  assertCanWrite(!!(await getStoredSecretKey()));
  const url = `${API_BASE.replace(/\/$/, "")}/api/ipfs/upload`;
  const bodyObj: any = {
    encryptedPayload: payloadStr,
    walletAddress: await resolvePointerAddress(address),
    signature,
    message,
    pointerWrite: false
  };
  if (passkeyAuth?.authMode === "passkey-ecdsa") {
    bodyObj.authType = "passkey-ecdsa";
    if (passkeyAuth.expectedCid) bodyObj.expectedCid = passkeyAuth.expectedCid;
  }
  const body = JSON.stringify(bodyObj);
  logger.debug("[ipfsSync] uploadToIpfsWithWalletSig", url, "(XHR)");
  let status: number;
  let data: {cid?: string;error?: string;};
  try {
    const result = await postWithXHR(url, body);
    status = result.status;
    data = result.data as {cid?: string;error?: string;} || {};
  } catch (e) {
    logFetchError(url, e);
    throw e;
  }
  if (typeof __DEV__ !== "undefined" && __DEV__) {
    logger.debug("[ipfsSync] upload (walletSig) response", status, data?.cid ? "OK" : "err", data?.error || "");
  }
  if (status < 200 || status >= 300) throw new Error(data?.error || `Upload IPFS: ${status}`);
  const cid = data?.cid;
  if (!cid) throw new Error("Upload IPFS: CID manquant");
  return { cid };
}


/**
 * Uploads a vault file with an owner proof signed now, with the account key (ownerProof.ts). The upload does not
 * write the pointer (pointerWrite: false): the caller publishes it afterwards, signed over the CID.
 * Throws (MissingKeyError) when the key is not readable: nothing is sent.
 */
export async function uploadVaultWithOwnerProof(payloadStr: string, address: string, passkeyAuth?: PasskeyAuthHint): Promise<{cid: string;}> {
  const identity = await identityFromKey(await getStoredSecretKey());
  const proof = await signOwnerProof(identity, "upload");
  return uploadToIpfsWithWalletSig(payloadStr, address, proof.signature, proof.message, passkeyAuth);
}

/** Personal-node sync: record the CID for the armed legacy only (never the managed pointer), best effort. */
async function notifyLegacyLatestFromPersonal(cid: string): Promise<void> {
  try {
    const identity = await identityFromKey(await getStoredSecretKey());
    const proof = await signOwnerProof(identity, "legacy-latest");
    const res = await fetch(`${API_BASE.replace(/\/$/, "")}/api/legacy/latest/update`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        walletAddress: identity.address,
        cid,
        signature: proof.signature,
        message: proof.message,
      }),
    });
    if (!res.ok && __DEV__) logger.warn("[ipfsSync] legacy latest update refused:", res.status);
  } catch (e) {
    if (__DEV__) logger.warn("[ipfsSync] legacy latest update skipped:", e);
  }
}

export async function saveToIpfs(
vault: Vault,
password: string,
signature: string,
address: string,
signMessage: (msg: string) => Promise<string>,
deriveKeyFn?: DeriveKeyFn)
: Promise<{cid: string;provider: "ipfs";}> {
  // Personal mode: add to the user's node + publish the IPNS name. No managed upload, no
  // account-key guard (self-hosting needs no account), fails loud — never falls back.
  const personal = await getPersonalNode();
  if (personal) {
    const payloadStr = await encryptVaultPayload(vault, password, signature, deriveKeyFn);
    const cid = await publishToNode(personal.rpcUrl, personal.token, payloadStr);
    if (!personal.ipnsName) {
      personal.ipnsName = await createIpnsKey(personal.rpcUrl, personal.token, "vaultkeepr-vault");
      await setPersonalNodeIpnsName(personal.ipnsName);
    }
    await publishIpnsName(personal.rpcUrl, personal.token, "vaultkeepr-vault", cid);
    await notifyLegacyLatestFromPersonal(cid);
    return { cid, provider: "ipfs" };
  }
  const payloadStr = await encryptVaultPayload(vault, password, signature, deriveKeyFn);
  // Lecture seule sans clé secrète : aucune écriture du pointeur (keyPassage.ts).
  assertCanWrite(!!(await getStoredSecretKey()));
  const uploadUrl = `${API_BASE.replace(/\/$/, "")}/api/ipfs/upload`;


  await ensureKeyedPointerMigrated(address.toLowerCase(), API_BASE);
  const pointer = await resolvePointerAddress(address);
  const uploadBodyObj: Record<string, unknown> = {
    encryptedPayload: payloadStr,
    walletAddress: pointer,
    pointerWrite: false
  };


  // The owner proof is signed now, with the key (ownerProof.ts). No delegation, no stored signature.
  const saveProof = await signOwnerProof(await identityFromKey(await getStoredSecretKey()), "upload");
  uploadBodyObj.signature = saveProof.signature;
  uploadBodyObj.message = saveProof.message;

  const uploadBody = JSON.stringify(uploadBodyObj);
  const { status: uploadStatus, data: uploadData } = await postWithXHR(uploadUrl, uploadBody);
  const data = uploadData as {cid?: string;error?: string;};
  if (uploadStatus < 200 || uploadStatus >= 300) throw new Error(data?.error || `Upload IPFS: ${uploadStatus}`);
  const cid = data?.cid;
  if (!cid) throw new Error("Upload IPFS: CID manquant");
  return { cid, provider: "ipfs" };
}