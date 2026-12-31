








import "./argon2-provider.js";
import { isVaultKeeperTab, waitForTabLoad, stableEntryId } from "./utils.js";
import { redactAddress, redactSignature, redactCid } from "./redact.js";
import {
  STORAGE_KEYS,
  getStoredSecretKey,
  getStoredUnlockDelegation,
  setStoredUnlockDelegation,
  getPendingOps,
  clearPendingOps,
  getLocalBackupBlob,
  setLocalBackupBlob,
  setCachedPassword,
  getCachedPasswordAsync,
  getBackupKeyCache,
  setBackupKeyCache,
  setSyncConflict } from
"./storage.js";
import {
  decryptVault,
  decryptWithCandidates,
  parseVault,
  encryptVault,
  deriveKeyFromPasswordArgon2,
  deriveKeyFromPasswordAndSignatureArgon2,
  generateSaltArgon2,
  serializeVault,
  exportEncryptedVault,
  importEncryptedVault,
  isEncryptedExport,
  getChecksumAddress,
  getHiddenWalletFromPassword,
  getHiddenWalletFromSecretKey,
  threeWayMerge,
  readPublishedPayloadVersion,
  openVaultPayloadMasterKey,
  PAYLOAD_VERSION_CURRENT,
  PAYLOAD_VERSION_V2,
  PAYLOAD_VERSION_V3,
  PAYLOAD_VERSION_V5 } from
"@vaultkeepr/core";
import { readPublishedPayload } from "./published-payload.js";
import { hexToBytes, bytesToHex } from "@noble/hashes/utils.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { fetchFromIpfs, setIpfsGateways, publishToNode, publishIpnsName, resolveIpns, resolveIpnsOnNode } from "@vaultkeepr/ipfs";
import { readPersonalNode, createPersonalIpnsName, writePersonalIpnsName, personalPublishError, PERSONAL_VAULT_KEY } from "./personal-node.js";
import { formatAutosaveDelegationMessage } from "@vaultkeepr/wallet-messages";
import { signOwnerProof } from "./proof.js";
import {
  toVault as crdtToVault,
  detectPayloadFormat,
  importBinary,
  migrateLegacyPayload,
  purgeTombstones } from
"@vaultkeepr/sync";
import { initAutomergeAsync } from "@automerge/automerge";

import { logger } from "@vaultkeepr/logger";
import { withVaultWriteLock } from "./vault-write-lock.js";
import { checkPassageWrite, PASSAGE_READ_ONLY_ERROR } from "./passage-guard.js";
import { ensureKeyedPointerMigrated, resolvePointerAddress } from "./pointer-address.js";
import { applyEntryUpdatePatch } from "./entry-merge.js";

// The public gateways (ipfs.io, dweb.link) retired direct HTTP access (HTTP 429,
// gatewaychanges.ipfs.io) — the SW bundle never picked up the popup's gateway
// config, so pulls must not rely on the library defaults either.
setIpfsGateways(["https://ipfs.vaultkeepr.xyz/ipfs"]);

// A v4 write would replace the v5 envelope. Keep local edits until this format can be written.
export const V5_READ_ONLY_ERROR =
  "This vault uses format v5. This version cannot save that format. Your changes are still on this device. Update VaultKeepR to sync.";

const VAULT_APP_ORIGIN = "https://app.vaultkeepr.xyz";


const STORACHA_SYNC_KEY = STORAGE_KEYS.STORACHA_SYNC;





const AUTO_SYNC_INTERVAL_MIN = 5;


const CID_POLL_INTERVAL_MIN = 5;


const SYNC_FREQUENCY_KEY = "vk_sync_frequency";


const SIG_CACHE_KEY = "vaultKeeperCachedSignature";


const CID_SIGN_PREFIX = "VaultKeepR CID Update:";


const EXTENSION_BACKUP_KEY = STORAGE_KEYS.EXTENSION_BACKUP;


const CUSTOM_FOLDERS_KEY = STORAGE_KEYS.CUSTOM_FOLDERS;


const ENTRY_TOMBSTONES_KEY = "vaultKeeperEntryTombstones";


const PRF_CREDENTIAL_TOMBSTONES_KEY = "vaultKeeperPrfCredentialTombstones";






let backupDebounceTimer = null;


let ipfsUploadDebounceTimer = null;


let lastIpfsUploadSnapshot = null;

// Unlock flows elsewhere in the worker must record the snapshot they just decrypted, or the
// next upload re-uploads an identical payload. The variable lives here, so it is set here:
// assigning it from another module only worked in sloppy mode and throws in a strict bundle.
export function setLastIpfsUploadSnapshot(snapshot) {
  lastIpfsUploadSnapshot = snapshot;
}


let globalSyncState = "idle";


let globalSyncError = null;


let lastSyncSuccessTime = null;


let successBadgeTimer = null;


let _backupMutex = Promise.resolve();







export async function getSyncHiddenWallet(pwd) {
  const sk = await getStoredSecretKey();
  if (sk) {
    return { hw: await getHiddenWalletFromSecretKey(sk), hasSk: true };
  }
  return null;
}

export async function logSyncDiagnostics(context = "unknown") {
  try {
    const session = await chrome.storage.session.get([
    "vaultEntries",
    "vaultKeeperCachedSignature"]
    );
    const local = await chrome.storage.local.get([
    STORACHA_SYNC_KEY]
    );
    const syncData = local[STORACHA_SYNC_KEY] || {};

    const entries = session.vaultEntries || [];

    const pwd = await getCachedPasswordAsync();
    const sig = session.vaultKeeperCachedSignature;

    let address = null;
    try {
      const sk = await getStoredSecretKey();
      if (sk) {
        const hw = await getHiddenWalletFromSecretKey(sk);
        address = hw.address;
      }
    } catch (e) {
      logger.warn("[VK-bg] diag: HW derivation failed:", e?.message);
    }

    logger.debug("[VK-bg] ═══ SYNC DIAGNOSTICS ═══");
    logger.debug("[VK-bg] Context:", context);
    logger.debug("[VK-bg] Entries:", entries.length);
    logger.debug("[VK-bg] Password cached:", !!pwd);
    logger.debug("[VK-bg] Signature cached:", !!sig);
    logger.debug("[VK-bg] HW address:", address ? address.slice(0, 10) + "..." : "null");
    logger.debug("[VK-bg] Sync state:", globalSyncState);
    logger.debug("[VK-bg] Last sync:", lastSyncSuccessTime ? new Date(lastSyncSuccessTime).toISOString() : "never");
    logger.debug("[VK-bg] Last snapshot:", lastIpfsUploadSnapshot ? "set" : "null");
    logger.debug("[VK-bg] CID:", redactCid(syncData.cid));
    logger.debug("[VK-bg] lastKnownUpdatedAt:", syncData.lastKnownUpdatedAt || 0);
    logger.debug("[VK-bg] ═══ END DIAGNOSTICS ═══");
  } catch (e) {
    logger.warn("[VK-bg] diag logging failed:", e?.message);
  }
}







let updateUI = () => {};





let notifyUploadResult = () => {};







export async function loadIpfsGateways() {
  try {
    const res = await fetch(chrome.runtime.getURL("config.json"));
    const cfg = await res.json();
    const gateways = [];


    if (cfg?.ipfsGatewayUrl) gateways.push(cfg.ipfsGatewayUrl);


    if (gateways.length === 0) {
      const origin = (cfg?.vaultAppUrl || VAULT_APP_ORIGIN).replace(/\/$/, "");
      const u = new URL(origin);
      if (u.hostname === "localhost" || u.hostname === "127.0.0.1") {
        gateways.push(`http://${u.hostname}:8080/ipfs`);
      }
    }

    if (gateways.length) {
      setIpfsGateways(gateways);
      logger.debug("[VK-bg] IPFS gateways:", gateways.join(", "));
    }
  } catch (_) {}
}







export async function getApiOrigin() {
  try {
    const res = await fetch(chrome.runtime.getURL("config.json"));
    const cfg = await res.json();
    const origin = (cfg?.vaultAppUrl || VAULT_APP_ORIGIN).replace(/\/$/, "");
    logger.debug("[VK-bg] getApiOrigin:", origin);
    return origin;
  } catch (_) {
    return VAULT_APP_ORIGIN.replace(/\/$/, "");
  }
}










// The pointer as the server answers it. Throws when it cannot be read: no proof (locked), a network error,
// a refused request or an unreadable answer. A valid answer with no pointer is { cid: null }.
export async function readPointer(walletAddress) {
  const origin = await getApiOrigin();
  const owner = (walletAddress || "").toLowerCase();
  await ensureKeyedPointerMigrated(owner, origin);
  // Once moved, the pointer lives under the Smart Account. Proofs stay keyed by the owner EOA.
  const addr = await resolvePointerAddress(owner);
  const proof = await ownerProofOrNull(owner, "read");
  if (!proof) throw new Error("pointer-read: no key in session");
  const url = `${origin}/api/vault-cid?wallet=${encodeURIComponent(addr)}` +
    `&signature=${encodeURIComponent(proof.signature)}&message=${encodeURIComponent(proof.message)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`pointer-read: HTTP ${res.status}`);
  const data = await res.json();
  if (data?.cid === null) return { cid: null };
  if (typeof data?.cid !== "string" || !data.cid.trim()) {
    throw new Error("pointer-read: invalid CID response");
  }
  return { cid: data.cid.trim() };
}

// Lenient reader for display and polling: any failure reads as 'no pointer', as before.
export async function fetchCidFromApi(walletAddress) {
  try {
    return (await readPointer(walletAddress)).cid;
  } catch (err) {
    logger.debug("[VK-bg] fetchCidFromApi:", err?.message);
    return null;
  }
}


const JOIN_VERIFY_RETRY_DELAYS_MS = [300, 1000];

/**
 * Opens a published sync payload with the account key alone, exactly like a Web joiner.
 * V5 envelopes are refused here because the Web join path decrypts directly with the account key.
 */
export async function decryptSyncPayloadWithAccountKey(raw, secretKey) {
  const payload = readPublishedPayload(raw);
  if (!payload.salt) throw new Error("sync-payload-invalid");
  const salt = hexToBytes(payload.salt);
  const key = await deriveKeyFromPasswordArgon2(secretKey, salt);
  const plaintext = decryptVault(
    {
      ciphertext: payload.ciphertext,
      nonce: payload.nonce,
      commitment: payload.commitment,
      version: payload.version ?? PAYLOAD_VERSION_V2
    },
    key,
    { wipeKeyAfterUse: false }
  );
  if (typeof plaintext !== "string") throw new Error("sync-payload-invalid");
  parseVault(plaintext);
}

async function verifyJoinPayloadOnce(secretKey, address) {
  const pointer = await readPointer(address);
  if (!pointer.cid) throw new Error("join-pointer-missing");
  const raw = await fetchFromIpfs(pointer.cid);
  await decryptSyncPayloadWithAccountKey(raw, secretKey);
}

/**
 * Before a join code is issued, reads the pointer under the address derived from the account key
 * (the identity a Web joiner uses) and opens the published payload with that key alone.
 * Transient pointer/storage lag is retried a bounded number of times; any persistent mismatch refuses.
 */
export async function verifyJoinPayloadWithAccountKey(secretKey) {
  let address;
  try {
    address = (await getHiddenWalletFromSecretKey(secretKey)).address;
  } catch {
    return false;
  }
  for (let attempt = 0; attempt <= JOIN_VERIFY_RETRY_DELAYS_MS.length; attempt += 1) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, JOIN_VERIFY_RETRY_DELAYS_MS[attempt - 1]));
    }
    try {
      await verifyJoinPayloadOnce(secretKey, address);
      return true;
    } catch {
      // Bounded retry; never log key, pointer proof or payload content.
    }
  }
  return false;
}










export async function fetchVaultFromIpfs(opts = {}) {
  const { walletAddress } = opts;
  // Personal mode: the pointer is the IPNS name published by the user's node,
  // resolved through the node gateway first, then public gateways. No managed pointer read.
  const personal = await readPersonalNode();
  let cid = null;
  if (personal?.ipnsName) {
    if (personal.gatewayUrl) {
      setIpfsGateways([personal.gatewayUrl + "/ipfs", "https://ipfs.vaultkeepr.xyz/ipfs"]);
      setPersonalIpnsGateway(personal.gatewayUrl + "/ipns");
    }
    try {
      // Authoritative RPC read first: the local gateway caches IPNS records, a
      // same-node read-after-write would serve stale. Falls back to gateways (public incl.) when the node is down.
      try {
        cid = await resolveIpnsOnNode(personal.rpcUrl, personal.token, personal.ipnsName);
      } catch {
        cid = await resolveIpns(personal.ipnsName);
      }
    } catch (e) {
      logger.warn("[VK-bg] resolveIpns failed:", e?.message);
      return {
        error:
        "Résolution IPNS échouée (nœud éteint ou nom jamais publié ?). Allumez le nœud, ou publiez d'abord depuis un appareil."
      };
    }
  } else if (walletAddress) {
    cid = await fetchCidFromApi(walletAddress);
    if (!cid) {
      const r = await chrome.storage.local.get(STORACHA_SYNC_KEY);
      const sync = r[STORACHA_SYNC_KEY];
      if (
      sync?.vaultCid &&
      sync.address?.toLowerCase() === walletAddress.toLowerCase())
      {
        cid = sync.vaultCid;
      }
    }
  }
  if (!cid) {
    return {
      error:
      "Aucun CID. Connectez le wallet et déverrouillez depuis IPFS, ou publiez depuis la webapp/iOS."
    };
  }
  logger.debug(
    "[VK-bg] fetchVaultFromIpfs: CID",
    cid.slice(0, 20) + "...",
    "→ fetchFromIpfs (gateways en parallèle)"
  );
  try {
    const raw = await fetchFromIpfs(cid);
    logger.debug("[VK-bg] fetchVaultFromIpfs: got raw");
    let lastKnownUpdatedAt = 0;
    try {
      const payload = JSON.parse(raw);
      lastKnownUpdatedAt = payload?.updatedAt ?? 0;
    } catch (_) {}
    if (walletAddress) {
      const sync = {
        vaultCid: cid,
        address: walletAddress.toLowerCase(),
        syncedAt: Date.now(),
        lastKnownUpdatedAt
      };
      await chrome.storage.local.set({ [STORACHA_SYNC_KEY]: sync });
    }
    return { raw };
  } catch (e) {
    let msg = e?.message || e?.toString?.() || "Erreur";
    if (
    msg.includes("base32") ||
    msg.includes("base58btc") ||
    msg.includes("multibase"))
    {
      msg =
      "CID invalide ou format non supporté. Vérifiez que le vault a été publié sur IPFS et resynchronisez.";
    }
    logger.warn("[VK-bg] fetchVaultFromIpfs failed:", msg);
    return { error: msg };
  }
}











export async function decryptPasswordPayload(raw, password) {
  const payload = readPublishedPayload(raw);
  if (!payload.salt) {
    throw new Error("Format de payload invalide.");
  }
  const version = payload.version;
  if (version >= PAYLOAD_VERSION_V3) {
    const e = new Error("UNLOCK_NEEDS_TAB");
    e.needsTab = true;
    throw e;
  }
  const salt = hexToBytes(payload.salt);
  let key;
  if (version < 2) {
    throw new Error(
      "Vault v1 (PBKDF2) n'est plus supporté. Veuillez re-sauvegarder votre coffre."
    );
  }
  key = await deriveKeyFromPasswordArgon2(password, salt);
  const plaintext = decryptVault(
    {
      ciphertext: payload.ciphertext,
      nonce: payload.nonce,
      commitment: payload.commitment,
      version: payload.commitment ? 2 : 1
    },
    key
  );
  const v = parseVault(plaintext);
  return {
    entries: v.entries,
    folders: v.folders || [],
    prfCredentials: v.prfCredentials || [],
    prfCredentialTombstones: v.prfCredentialTombstones || {},
    documents: v.documents || [],
    cloudFiles: v.cloudFiles || [],
    cloudFolders: v.cloudFolders || [],
    cloudQuotaUsed: v.cloudQuotaUsed || 0,
    entryTombstones: v.entryTombstones || {}
  };
}












/**
 * Diagnostic en lecture seule : compare le coffre distant (pointeur du serveur, contenu IPFS)
 * à l'état local de synchronisation. N'écrit ni dans le stockage, ni sur le serveur, ni dans
 * l'IPFS, et ne renvoie jamais de contenu : seulement des comptes et des dates.
 * N'appelle volontairement pas fetchVaultFromIpfs, qui réécrit l'état de synchronisation.
 */
export async function diagnoseRemoteVault() {
  const sk = await getStoredSecretKey();
  if (!sk) return { ok: false, error: "no_secret_key" };
  const hw = await getHiddenWalletFromSecretKey(sk);
  const address = hw.address.toLowerCase();
  const stored = await chrome.storage.local.get(STORACHA_SYNC_KEY);
  const sync = stored[STORACHA_SYNC_KEY] || null;
  const localLastKnownUpdatedAt = sync?.lastKnownUpdatedAt ?? 0;
  const cid = await fetchCidFromApi(address);
  const base = {
    ok: true,
    address: redactAddress(address),
    local: {
      hasSyncState: Boolean(sync),
      lastKnownUpdatedAt: localLastKnownUpdatedAt,
      syncedAt: sync?.syncedAt ?? null,
      sameCidAsRemote: Boolean(cid) && cid === sync?.vaultCid
    }
  };
  if (!cid) return { ...base, remote: { found: false } };
  const raw = await fetchFromIpfs(cid);
  const envelope = JSON.parse(raw);
  const updatedAt = envelope?.updatedAt ?? null;
  let decrypted;
  try {
    decrypted = await decryptVaultPayload(raw, null, null);
  } catch (_e) {
    return { ...base, remote: { found: true, updatedAt, decrypted: false } };
  }
  return {
    ...base,
    remote: {
      found: true,
      updatedAt,
      decrypted: true,
      entries: decrypted.entries?.length ?? 0,
      folders: decrypted.folders?.length ?? 0,
      documents: decrypted.documents?.length ?? 0
    },
    remoteNewerThanLocal: (updatedAt ?? 0) > localLastKnownUpdatedAt
  };
}

export async function decryptVaultPayload(raw, password, signature) {
  await initAutomergeAsync();
  const payload = readPublishedPayload(raw);
  if (!payload.salt) {
    throw new Error("Format de payload invalide.");
  }
  const version = payload.version;
  if (version < PAYLOAD_VERSION_V3)
  throw new Error("Payload v1/v2 : utilisez decryptPasswordPayload.");
  const salt = hexToBytes(payload.salt);
  const ev = {
    ciphertext: payload.ciphertext,
    nonce: payload.nonce,
    commitment: payload.commitment,
    version: payload.commitment ? 2 : 1
  };





  function parseCrdtResult(plaintext) {
    const format = detectPayloadFormat(plaintext);
    let entryTombstones;
    let v;
    if (format === "crdt") {
      const crdtDoc = importBinary(plaintext);


      const cleared = purgeTombstones(crdtDoc);
      v = crdtToVault(cleared);
    } else {




      const legacy = parseVault(plaintext);
      entryTombstones = legacy.entryTombstones || {};
      v = legacy;
    }
    return {
      entries: v.entries,
      folders: v.folders || [],
      prfCredentials: v.prfCredentials || [],
      prfCredentialTombstones: v.prfCredentialTombstones || {},
      documents: v.documents || [],
      cloudFiles: v.cloudFiles || [],
      cloudFolders: v.cloudFolders || [],
      cloudQuotaUsed: v.cloudQuotaUsed || 0,
      entryTombstones: entryTombstones || {}
    };
  }


  // One shared walk over the key candidates, like the mobile clients: the order and the
  // "do not stop at Invalid commitment" rule live in @vaultkeepr/core now.
  //
  // Since v5, the vault key is stored in an envelope. The derived material opens that envelope.
  // The dispatch is core's (`openVaultPayloadMasterKey`, the same call the web unlock
  // makes), and it is only taken for a v5 payload that actually carries an envelope:
  // a v4 payload keeps exactly the direct-key walk it has always had.
  const walletFamily = version >= PAYLOAD_VERSION_V5 && !!payload.envelope;
  const directOrEnvelope = (label, deriveMaterial) =>
  walletFamily ?
  {
    label: `${label} + envelope (V5)`,
    deriveKey: async () => {
      const material = await deriveMaterial();
      return openVaultPayloadMasterKey(payload, {
        secp256k1PrivateKeyHex: bytesToHex(material),
        hybridMasterMaterial: material
      });
    }
  } :
  { label, deriveKey: deriveMaterial };

  const candidates = [
  directOrEnvelope("password-only (V4)", () => deriveKeyFromPasswordArgon2(password, salt))];

  if (signature && !walletFamily) {
    const cleanSig = signature.replace(/^0x/i, "").toLowerCase();
    if (cleanSig.length >= 128) {
      const normalizedSig = "0x" + cleanSig.slice(0, 128);
      candidates.push({
        label: "V3 fallback",
        deriveKey: () => deriveKeyFromPasswordAndSignatureArgon2(password, normalizedSig, salt)
      });
    }
  }

  const storedSk = await getStoredSecretKey();
  if (storedSk) {
    candidates.push(directOrEnvelope(
      "secret-key fallback (PRF)",
      () => deriveKeyFromPasswordArgon2(storedSk, salt)
    ));
  }

  try {
    return await decryptWithCandidates(
      ev,
      candidates,
      (plaintext, label) => {
        logger.debug(`[VK-bg] decryptVault: SUCCESS with ${label}`);
        return parseCrdtResult(plaintext);
      },
      (failure) => logger.debug(
        `[VK-bg] decryptVault: ${failure.label} failed:`,
        failure.message?.slice(0, 60)
      )
    );
  } catch (e) {
    // A v5 payload refused by the read kill switch must not read as "wrong password":
    // the password may well be right, it is this installation that refuses the format.
    const failures = Array.isArray(e?.failures) ? e.failures : [];
    if (failures.some((f) => String(f?.message).includes("VK_PQ_HYBRID_READ=0"))) {
      throw new Error(
      "Ce coffre utilise un format plus récent (v5) que cette installation ne peut pas lire (VK_PQ_HYBRID_READ=0). Mettez VaultKeepR à jour pour l'ouvrir.");
    }
    throw new Error("Déchiffrement échoué — mot de passe incorrect.");
  }
}












export async function restoreIpfsMetadata(dec, walletAddress, writeLocal = (data) => chrome.storage.local.set(data)) {

  const prfAddr = (walletAddress || "").toLowerCase();
  const prfBaseKey = prfAddr ? `vaultKeeperMergeBase_${prfAddr}` : null;
  const prfRaw = await chrome.storage.local.get([
  "vaultKeeperPrfCredentials",
  PRF_CREDENTIAL_TOMBSTONES_KEY,
  ...(prfBaseKey ? [prfBaseKey] : [])]
  );
  const localPrf = Array.isArray(prfRaw.vaultKeeperPrfCredentials) ?
  prfRaw.vaultKeeperPrfCredentials :
  [];
  const localPrfTombstones =
  prfRaw[PRF_CREDENTIAL_TOMBSTONES_KEY] &&
  typeof prfRaw[PRF_CREDENTIAL_TOMBSTONES_KEY] === "object" &&
  !Array.isArray(prfRaw[PRF_CREDENTIAL_TOMBSTONES_KEY]) ?
  prfRaw[PRF_CREDENTIAL_TOMBSTONES_KEY] :
  {};
  const remotePrf = Array.isArray(dec.prfCredentials) ?
  dec.prfCredentials :
  [];
  const remotePrfTombstones =
  dec.prfCredentialTombstones &&
  typeof dec.prfCredentialTombstones === "object" &&
  !Array.isArray(dec.prfCredentialTombstones) ?
  dec.prfCredentialTombstones :
  {};
  const hasPrfData =
  localPrf.length > 0 ||
  remotePrf.length > 0 ||
  Object.keys(localPrfTombstones).length > 0 ||
  Object.keys(remotePrfTombstones).length > 0;
  if (hasPrfData) {
    const prfBase = prfBaseKey ? prfRaw[prfBaseKey] ?? null : null;
    const mergedPrfVault = threeWayMerge(
      prfBase,
      {
        version: 4,
        createdAt: new Date().toISOString(),
        entries: [],
        folders: [],
        prfCredentials: localPrf,
        prfCredentialTombstones: localPrfTombstones
      },
      {
        version: 4,
        createdAt: new Date().toISOString(),
        entries: [],
        folders: [],
        prfCredentials: remotePrf,
        prfCredentialTombstones: remotePrfTombstones
      }
    );
    const mergedPrf = Array.isArray(mergedPrfVault.prfCredentials) ?
    mergedPrfVault.prfCredentials :
    [];
    const mergedPrfTombstones =
    mergedPrfVault.prfCredentialTombstones &&
    typeof mergedPrfVault.prfCredentialTombstones === "object" ?
    mergedPrfVault.prfCredentialTombstones :
    {};
    const prfUpdates = { vaultKeeperPrfCredentials: mergedPrf };
    if (
    Object.keys(mergedPrfTombstones).length > 0 ||
    Object.keys(localPrfTombstones).length > 0)
    {
      prfUpdates[PRF_CREDENTIAL_TOMBSTONES_KEY] = mergedPrfTombstones;
    }
    logger.debug(
      "[VK-bg] reconciled",
      mergedPrf.length,
      "PRF credentials from IPFS vault"
    );
    await writeLocal(prfUpdates);
  }










  if (Array.isArray(dec.documents)) {
    logger.debug(
      "[VK-bg] restoring",
      dec.documents.length,
      "Secure Documents from IPFS vault"
    );
    const localDocsRaw = await chrome.storage.local.get(
      "vaultKeeperSecureDocuments"
    );
    const localDocs = Array.isArray(localDocsRaw.vaultKeeperSecureDocuments) ?
    localDocsRaw.vaultKeeperSecureDocuments :
    [];
    const remoteDocs = dec.documents;
    const addr = (walletAddress || "").toLowerCase();
    const baseKey = addr ? `vaultKeeperMergeBase_${addr}` : null;
    const baseData = baseKey ?
    await chrome.storage.local.get(baseKey) :
    {};
    const base = baseKey ? baseData[baseKey] ?? null : null;



    const localVault = {
      version: 4,
      createdAt: new Date().toISOString(),
      entries: [],
      folders: [],
      documents: localDocs,
      cloudFiles: [],
      cloudFolders: []
    };
    const remoteVault = {
      version: 4,
      createdAt: new Date().toISOString(),
      entries: [],
      folders: [],
      documents: remoteDocs,
      cloudFiles: [],
      cloudFolders: []
    };
    const mergedVault = threeWayMerge(base, localVault, remoteVault);
    const mergedDocs = mergedVault.documents || [];
    await writeLocal({ vaultKeeperSecureDocuments: mergedDocs });
    logger.debug("[VK-bg] merged documents (3-way) written to chrome.storage.local OK");
  }



  if (Array.isArray(dec.cloudFiles)) {
    logger.debug(
      "[VK-bg] restoring",
      dec.cloudFiles.length,
      "Cloud files from IPFS vault"
    );
    const localCloudRaw = await chrome.storage.local.get(
      "vaultKeeperCloudFiles"
    );
    const localCloud = Array.isArray(localCloudRaw.vaultKeeperCloudFiles) ?
    localCloudRaw.vaultKeeperCloudFiles :
    [];
    const remoteCloud = dec.cloudFiles;
    const addr = (walletAddress || "").toLowerCase();
    const baseKey = addr ? `vaultKeeperMergeBase_${addr}` : null;
    const baseData = baseKey ?
    await chrome.storage.local.get(baseKey) :
    {};
    const base = baseKey ? baseData[baseKey] ?? null : null;
    const localVault = {
      version: 4,
      createdAt: new Date().toISOString(),
      entries: [],
      folders: [],
      documents: [],
      cloudFiles: localCloud,
      cloudFolders: []
    };
    const remoteVault = {
      version: 4,
      createdAt: new Date().toISOString(),
      entries: [],
      folders: [],
      documents: [],
      cloudFiles: remoteCloud,
      cloudFolders: []
    };
    const mergedVault = threeWayMerge(base, localVault, remoteVault);
    const mergedCloud = mergedVault.cloudFiles || [];
    await writeLocal({ vaultKeeperCloudFiles: mergedCloud });
    logger.debug(
      "[VK-bg] merged cloud files (3-way) written to chrome.storage.local OK"
    );
  }


  if (Array.isArray(dec.cloudFolders) && dec.cloudFolders.length > 0) {
    await writeLocal({
      vaultKeeperCloudFolders: dec.cloudFolders
    });
  }


  if (typeof dec.cloudQuotaUsed === "number" && dec.cloudQuotaUsed > 0) {
    await writeLocal({
      vaultKeeperCloudQuotaUsed: dec.cloudQuotaUsed
    });
  }


  if (walletAddress) {
    try {
      const addr = walletAddress.trim().toLowerCase();

      await writeLocal({ vaultKeeperPremiumUserId: addr });

      const apiUrl = await getApiOrigin();
      // The licence proves the owner with a signature made now (nothing is stored to prove it later).
      let premiumUrl = `${apiUrl}/api/premium?userId=${encodeURIComponent(addr)}`;
      const licenceProof = await ownerProofOrNull(addr, "licence");
      if (licenceProof) {
        premiumUrl += `&signature=${encodeURIComponent(licenceProof.signature)}`;
        premiumUrl += `&message=${encodeURIComponent(licenceProof.message)}`;
      }
      const res = await fetch(premiumUrl);
      if (res.ok) {
        const data = await res.json();
        if (data.premiumUntil) {
          logger.debug(
            "[VK-bg] premium restored:",
            data.premiumUntil,
            "tier:",
            data.tier
          );
          const tierUpdates = { vaultKeeperPremiumUntil: data.premiumUntil };
          if (data.tier) tierUpdates.vaultKeeperPremiumTier = data.tier;
          await writeLocal(tierUpdates);
        }
      }
    } catch (e) {
      logger.warn("[VK-bg] premium check failed:", e?.message);
    }
  }
}






















export async function buildVaultJson(entries) {
  const data = await chrome.storage.local.get([
  CUSTOM_FOLDERS_KEY,
  "vaultKeeperPrfCredentials",
  PRF_CREDENTIAL_TOMBSTONES_KEY,
  "vaultKeeperSecureDocuments",
  "vaultKeeperCloudFiles",
  "vaultKeeperCloudFolders",
  "vaultKeeperCloudQuotaUsed",
  "vaultKeeperEntryTombstones"]
  );
  const folders = Array.isArray(data[CUSTOM_FOLDERS_KEY]) ?
  data[CUSTOM_FOLDERS_KEY] :
  [];
  const prfCredentials = Array.isArray(data.vaultKeeperPrfCredentials) ?
  data.vaultKeeperPrfCredentials :
  [];
  const prfCredentialTombstones =
  data[PRF_CREDENTIAL_TOMBSTONES_KEY] &&
  typeof data[PRF_CREDENTIAL_TOMBSTONES_KEY] === "object" &&
  !Array.isArray(data[PRF_CREDENTIAL_TOMBSTONES_KEY]) ?
  data[PRF_CREDENTIAL_TOMBSTONES_KEY] :
  {};
  const secureDocuments = Array.isArray(data.vaultKeeperSecureDocuments) ?
  data.vaultKeeperSecureDocuments :
  [];
  const cloudFiles = Array.isArray(data.vaultKeeperCloudFiles) ?
  data.vaultKeeperCloudFiles :
  [];
  const cloudFolders = Array.isArray(data.vaultKeeperCloudFolders) ?
  data.vaultKeeperCloudFolders :
  [];


  const entryTombstones =
  data.vaultKeeperEntryTombstones &&
  typeof data.vaultKeeperEntryTombstones === "object" ?
  data.vaultKeeperEntryTombstones :
  {};


  const sanitized = (entries || []).map((e) => ({
    ...e,
    url: e.url ?? "",
    username: e.username ?? "",
    password: e.password ?? "",
    notes: e.notes ?? undefined,
    folder: e.folder ?? undefined,
    totpSecret: e.totpSecret ?? undefined,
    notesMasked: e.notesMasked ?? undefined
  }));
  const vault = {
    version: 1,
    createdAt: new Date().toISOString(),
    entries: sanitized,
    folders,
    prfCredentials,
    prfCredentialTombstones:
    Object.keys(prfCredentialTombstones).length > 0 ?
    prfCredentialTombstones :
    undefined,
    documents: secureDocuments,
    cloudFiles: cloudFiles.length > 0 ? cloudFiles : undefined,
    cloudFolders: cloudFolders.length > 0 ? cloudFolders : undefined,
    entryTombstones:
    Object.keys(entryTombstones).length > 0 ? entryTombstones : undefined
  };
  return JSON.stringify(vault);
}









export async function recordEntryTombstones(entryIds, now = Date.now()) {
  if (!Array.isArray(entryIds) || entryIds.length === 0) return;
  const data = await chrome.storage.local.get(ENTRY_TOMBSTONES_KEY);
  const existing =
  data[ENTRY_TOMBSTONES_KEY] &&
  typeof data[ENTRY_TOMBSTONES_KEY] === "object" ?
  data[ENTRY_TOMBSTONES_KEY] :
  {};
  const updated = { ...existing };
  for (const id of entryIds) {
    if (id) updated[id] = now;
  }
  await chrome.storage.local.set({ [ENTRY_TOMBSTONES_KEY]: updated });
}




export async function getEntryTombstones() {
  const data = await chrome.storage.local.get(ENTRY_TOMBSTONES_KEY);
  const ts = data[ENTRY_TOMBSTONES_KEY];
  return ts && typeof ts === "object" ? ts : {};
}










const VAULT_BACKUP_ALARM = "vk-vault-backup";




const VAULT_BACKUP_DELAY_MIN = 0.5;







export async function saveLocalBackup(entries, password, argon2Opts, checkSession) {




  const save = () => _saveLocalBackupInner(entries, password, argon2Opts, checkSession);
  const run = _backupMutex.then(save, save);
  _backupMutex = run.then(() => undefined, () => undefined);
  return run;
}

async function _saveLocalBackupInner(entries, password, argon2Opts, checkSession) {
  logger.debug("[VK-bg-backup] saveLocalBackup start", {
    entriesLen: Array.isArray(entries) ? entries.length : "not-array",
    hasPassword: !!password,
    pwdLen: typeof password === "string" ? password.length : 0
  });
  if (!Array.isArray(entries) || !password) {
    logger.warn("[VK-bg-backup] saveLocalBackup skipped — invalid input");
    return;
  }
  try {
    if (checkSession) await checkSession();
    const vault = parseVault(await buildVaultJson(entries));




    const optsParams = [
    argon2Opts?.t ?? 3,
    argon2Opts?.m ?? 65536,
    argon2Opts?.p ?? 4,
    argon2Opts?.dkLen ?? 32].
    join("|");





    const fp = bytesToHex(sha256(new TextEncoder().encode(password)));
    const cached = getBackupKeyCache();
    let precomputed;
    if (cached && cached.params === optsParams && cached.fp === fp) {
      precomputed = { key: cached.key, salt: cached.salt };
    } else {
      const salt = generateSaltArgon2();
      const key = deriveKeyFromPasswordArgon2(password, salt, argon2Opts);
      precomputed = { key, salt };
      setBackupKeyCache({ key, salt, params: optsParams, fp });
    }
    const storedSecretKey = await getStoredSecretKey();
    const encrypted = await exportEncryptedVault(
      vault,
      password,
      storedSecretKey || undefined,
      argon2Opts,
      precomputed
    );




    await setLocalBackupBlob(encrypted, checkSession);
    logger.debug(
      "[VK-bg-backup] saveLocalBackup OK, blob bytes:",
      encrypted.length
    );
  } catch (e) {





    logger.warn("[VK-bg] saveLocalBackup failed:", e);
    throw e;
  }
}



















export function scheduleBackupFromSession(argon2Opts) {
  try {
    chrome.alarms.create(VAULT_BACKUP_ALARM, {
      delayInMinutes: VAULT_BACKUP_DELAY_MIN
    });
  } catch (e) {



    logger.warn("[VK-bg] chrome.alarms.create failed, falling back to setTimeout:", e);
    if (backupDebounceTimer) clearTimeout(backupDebounceTimer);
    backupDebounceTimer = setTimeout(() => {
      backupDebounceTimer = null;
      void runVaultBackupFromSession(argon2Opts);
    }, 5000);
  }
  if (backupDebounceTimer) clearTimeout(backupDebounceTimer);
  backupDebounceTimer = setTimeout(() => {
    backupDebounceTimer = null;
    void runVaultBackupFromSession(argon2Opts);
  }, 1500);
}






export async function runVaultBackupFromSession(argon2Opts) {
  try {
    const session = await chrome.storage.session.get(["vaultEntries"]);
    const entries = session.vaultEntries;

    const pwd = await getCachedPasswordAsync();
    if (Array.isArray(entries) && entries.length > 0 && pwd) {
      await saveLocalBackup(entries, pwd, argon2Opts);
    }
  } catch (e) {
    logger.warn("[VK-bg] runVaultBackupFromSession failed:", e);
  }
}





















export async function tryAutoRestoreFromBackup() {




  try {
    const session = await chrome.storage.session.get([
    "vaultEntries",
    "vaultLocked",
    "vkAutoRestoreAttempted"]
    );
    const local = await chrome.storage.local.get(EXTENSION_BACKUP_KEY);
    const localBytes = (local?.[EXTENSION_BACKUP_KEY] ?? "").length;

    const cachedPwd = await getCachedPasswordAsync();
    logger.debug("[VK-bg-restore] tryAutoRestoreFromBackup", {
      sessionEntriesCount: Array.isArray(session?.vaultEntries) ?
      session.vaultEntries.length :
      "no-entries",
      hasCachedPwd:
      typeof cachedPwd === "string" && cachedPwd.length > 0,
      pwdLen:
      typeof cachedPwd === "string" ? cachedPwd.length : 0,
      vaultLocked: session?.vaultLocked === true,
      alreadyAttempted: !!session?.vkAutoRestoreAttempted,
      localBackupBytes: localBytes
    });
    if (session?.vkAutoRestoreAttempted) {
      logger.debug("[VK-bg-restore] bailing — already attempted this session");
      return false;
    }
    if (session?.vaultLocked === true) {
      logger.debug("[VK-bg-restore] bailing — vault is locked");
      return false;
    }
    const existing = session?.vaultEntries;
    if (Array.isArray(existing) && existing.length > 0) {



      await chrome.storage.session.set({ vkAutoRestoreAttempted: true });
      logger.debug("[VK-bg-restore] bailing — session already populated");
      return false;
    }
    const pwd = cachedPwd;
    if (typeof pwd !== "string" || pwd.length === 0) {
      logger.debug(
        "[VK-bg-restore] bailing — no cached password to decrypt the backup"
      );
      return false;
    }
    const encrypted = await getLocalBackupBlob();
    if (typeof encrypted !== "string" || encrypted.length === 0) {
      logger.debug(
        "[VK-bg-restore] bailing — no local backup blob to decrypt (BUG: the save handler should have written one)"
      );
      await chrome.storage.session.set({ vkAutoRestoreAttempted: true });
      return false;
    }
    if (!isEncryptedExport(encrypted)) {
      logger.warn("[VK-bg] tryAutoRestoreFromBackup: backup is not a valid encrypted export");
      await chrome.storage.session.set({ vkAutoRestoreAttempted: true });
      return false;
    }
    let result;
    try {
      result = await importEncryptedVault(encrypted, pwd);
    } catch (e) {
      logger.warn("[VK-bg] tryAutoRestoreFromBackup: decrypt failed (wrong password?)", e);
      await chrome.storage.session.set({ vkAutoRestoreAttempted: true });
      return false;
    }
    const entries = result?.vault?.entries ?? [];
    if (!Array.isArray(entries) || entries.length === 0) {
      await chrome.storage.session.set({ vkAutoRestoreAttempted: true });
      return false;
    }



    await withVaultWriteLock(async () => {
      await chrome.storage.session.set({
        vaultEntries: entries,
        vkAutoRestoreAttempted: true
      });
    });
    logger.debug(
      "[VK-bg] tryAutoRestoreFromBackup: restored",
      entries.length,
      "entries from local backup"
    );
    return true;
  } catch (e) {
    logger.warn("[VK-bg] tryAutoRestoreFromBackup: unexpected error", e);
    try {
      await chrome.storage.session.set({ vkAutoRestoreAttempted: true });
    } catch {}
    return false;
  }
}











export const UPLOAD_TIMEOUT_MS = 30_000;

async function fetchWithTimeout(url, init = {}, timeoutMs = UPLOAD_TIMEOUT_MS) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      const err = new Error("Délai d'envoi dépassé (timeout)");
      err.name = "TimeoutError";
      reject(err);
    }, timeoutMs);
  });
  try {
    return await Promise.race([fetch(url, { ...init, signal: controller.signal }), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function uploadToIpfsViaApi(payloadStr, address, proofFor, checkSession) {
  try {
    const origin = await getApiOrigin();
    await ensureKeyedPointerMigrated(address.toLowerCase(), origin);
    const body = {
      encryptedPayload: payloadStr,
      walletAddress: await resolvePointerAddress(address),
      // The pointer is written by POST /api/vault-cid, with a signature over the CID (see below).
      pointerWrite: false
    };
    // A key-less device may upload only while its passage state allows it (passage-guard.js).
    const writeDecision = await checkPassageWrite(address);
    if (!writeDecision.allowed) throw new Error(PASSAGE_READ_ONLY_ERROR);
    // The proof is signed now, just before the request, never earlier.
    const proof = proofFor ? await proofFor() : null;
    if (proof?.signature && proof?.message) {
      body.signature = proof.signature;
      body.message = proof.message;
    }
    const url = `${origin}/api/ipfs/upload`;
    logger.debug("[VK-bg] uploadToIpfsViaApi:", url);
    if (checkSession) await checkSession();
    const res = await fetchWithTimeout(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      logger.warn(
        "[VK-bg] uploadToIpfsViaApi failed:",
        res.status,
        data?.error
      );
      return { ok: false, error: data?.error || `Erreur ${res.status}` };
    }
    if (!data?.cid) return { ok: false, error: "CID manquant" };
    return { ok: true, cid: data.cid };
  } catch (e) {
    const msg = e?.message || String(e);
    if (msg.includes("Failed to fetch") || msg.includes("NetworkError")) {
      return {
        ok: false,
        error:
        "L'app web n'est pas accessible. Lancez-la (npm run dev) ou vérifiez config.json (vaultAppUrl)."
      };
    }
    return { ok: false, error: msg || "Upload IPFS échoué" };
  }
}









/** Personal-node sync: record the CID for the armed legacy only (never the managed pointer), best effort. */
async function notifyLegacyLatestFromPersonal(hw, cid, checkSession) {
  try {
    const origin = await getApiOrigin();
    if (!origin || !hw) return false;
    const proof = await signOwnerProof(hw, "legacy-latest");
    await checkSession();
    const res = await fetch(`${origin}/api/legacy/latest/update`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        walletAddress: hw.address,
        cid,
        signature: proof.signature,
        message: proof.message
      })
    });
    if (!res.ok) logger.warn("[VK-bg] legacy latest update refused:", res.status);
    return res.ok;
  } catch (e) {
    logger.warn("[VK-bg] legacy latest update failed:", e?.message);
    return false;
  }
}

export async function publishVaultCidFromExtension(address, cid, signature, message, checkSession) {
  if (!(await checkPassageWrite(address)).allowed) return false;
  // A personal signature authenticates the owner EOA only: it can never write a Smart Account pointer.
  if ((await resolvePointerAddress(address)) !== address.toLowerCase()) return false;
  const origin = await getApiOrigin();
  const apiUrl = origin + "/api/vault-cid";
  if (checkSession) await checkSession();
  const res = await fetchWithTimeout(apiUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      walletAddress: address.toLowerCase(),
      cid,
      signature,
      message
    })
  });
  return res.ok;
}















async function getCachedSignature() {
  try {
    const data = await chrome.storage.session.get(SIG_CACHE_KEY);
    return data[SIG_CACHE_KEY] || null;
  } catch {
    return null;
  }
}






async function cacheSignature(address, signature) {
  await chrome.storage.session.set({
    [SIG_CACHE_KEY]: { address, signature, ts: Date.now() }
  });
}












/**
 * Key that encrypts the IPFS sync file. Same rule as the identity (getSyncHiddenWallet, secret key
 * first) and as the iOS and Android apps: a stored secret key is the key, otherwise the password.
 * Mixing the two rules (password first for the payload, secret key first for the address) makes
 * the same vault unreadable from one device to the other.
 */
export function deriveSyncPayloadKey(secretKey, password, salt) {
  return secretKey ?
  deriveKeyFromPasswordArgon2(secretKey, salt) :
  deriveKeyFromPasswordArgon2(password, salt);
}

// The owner proof for one action, signed now with the account key. Null when the key is not in the session
// (locked): nothing can be proved then, and nothing is stored to prove it later.
export async function ownerProofOrNull(address, action) {
  const secretKey = await getStoredSecretKey();
  if (!secretKey) return null;
  const hw = await getHiddenWalletFromSecretKey(secretKey);
  if (hw.address.toLowerCase() !== String(address).toLowerCase()) return null;
  return signOwnerProof(hw, action);
}

/**
 * Dev-only override used by the "PQ migration (dev)" panel.
 *
 * The panel prepares a hybrid payload and stores it with an explicit enable
 * marker; when the marker is on and the build is a dev build, the sync publishes
 * those exact bytes instead of sealing a fresh password-key payload (which would
 * silently downgrade the vault). In a release build `__DEV__` is undefined, the
 * marker is never read, and the seal path below runs unchanged.
 */
export function devPqMigrationPayload(devBuild, stored) {
  if (!devBuild) return null;
  if (!stored || stored.vaultKeeperPqMigrationEnabled !== true) return null;
  const payload = stored.vaultKeeperPqMigrationPayload;
  return typeof payload === "string" && payload.length > 0 ? payload : null;
}

async function readDevPqMigrationSlot() {
  try {
    return await chrome.storage.local.get([
      "vaultKeeperPqMigrationEnabled",
      "vaultKeeperPqMigrationPayload"
    ]);
  } catch {
    return null;
  }
}

const SYNC_SESSION_KEYS = ["vaultEntries", "vaultLocked", STORAGE_KEYS.SECRET_KEY_SESSION];
const SYNC_SESSION_CHANGED = "La session du coffre a changé. Déverrouillez le coffre et réessayez.";

function hasSyncSnapshot(session) {
  return session.vaultLocked !== true && Array.isArray(session.vaultEntries);
}

async function assertSyncSession(secretKey) {
  const session = await chrome.storage.session.get(SYNC_SESSION_KEYS);
  if (!secretKey || !hasSyncSnapshot(session) || session[STORAGE_KEYS.SECRET_KEY_SESSION] !== secretKey) {
    throw new Error(SYNC_SESSION_CHANGED);
  }
  return session;
}

async function uploadToIpfsFromExtensionInner(password, opts = {}) {
  const noOpenTab = !!opts.noOpenTab;
  const forceOverwrite = !!opts.forceOverwrite;
  logger.debug("[VK-bg] uploadToIpfsFromExtension: start");


  const sessionData = await chrome.storage.session.get([
    ...SYNC_SESSION_KEYS, SIG_CACHE_KEY
  ]);
  if (!hasSyncSnapshot(sessionData)) return { ok: false, error: SYNC_SESSION_CHANGED };

  const secretKey = await getStoredSecretKey();
  const checkSession = () => assertSyncSession(secretKey);
  const initialKey = sessionData[STORAGE_KEYS.SECRET_KEY_SESSION];
  if (!secretKey || (initialKey && initialKey !== secretKey) ||
      (opts.expectedSecretKey && opts.expectedSecretKey !== secretKey)) {
    return { ok: false, error: SYNC_SESSION_CHANGED };
  }
  const { vaultEntries: entries } = await checkSession();
  const ops = await getPendingOps();
  const finalEntries = applyPendingOpsLocal(entries, ops);
  const vaultJson = await buildVaultJson(finalEntries);
  logger.debug(
    "[VK-bg] vault entries:",
    finalEntries.length,
    "pending ops:",
    ops.length
  );

  const cachedSig = sessionData.vaultKeeperCachedSignature;


  const cachedPwd = await getCachedPasswordAsync();
  let pwd = password || cachedPwd;

  const hw = await getHiddenWalletFromSecretKey(secretKey);
  const effectiveAddress = hw.address;
  const writeDecision = await checkPassageWrite(effectiveAddress, !!secretKey);
  if (!writeDecision.allowed) return { ok: false, error: PASSAGE_READ_ONLY_ERROR };
  logger.debug(
    "[VK-bg] sync identity:",
    effectiveAddress?.slice(0, 10) + "...",
    secretKey ? "sk-only (passwordless)" : "password-derived"
  );


  let payloadStr = null;
  if (effectiveAddress) {
    try {
      const addrMatch =
      cachedSig?.address?.toLowerCase() === effectiveAddress.toLowerCase();

      let signature =
      cachedPwd === pwd && cachedSig?.signature && addrMatch ?
      cachedSig.signature :
      null;
      let sigSource = signature ? "session-cache" : null;
      if (!signature) {
        signature = await getStoredUnlockDelegation(effectiveAddress);
        if (signature) sigSource = "stored-delegation";
      }
      if (!signature) {
        const unlockMsg = "VaultKeepR:" + getChecksumAddress(effectiveAddress);
        signature = await hw.signMessage({ message: unlockMsg });
        sigSource = "hidden-wallet";
        await setStoredUnlockDelegation(effectiveAddress, signature, checkSession);
      }
      logger.debug("[VK-bg] upload sig source:", sigSource);
      await checkSession();
      await chrome.storage.session.set({
        vaultKeeperCachedSignature: {
          address: effectiveAddress,
          signature,
          ts: Date.now()
        }
      });

      if (pwd) {
        await checkSession();
        setCachedPassword(pwd);
      }
      // Dev-only: republish the payload the PQ migration panel prepared, as-is.
      const devPayload = devPqMigrationPayload(
        typeof __DEV__ !== "undefined" && !!__DEV__,
        await readDevPqMigrationSlot()
      );
      if (devPayload) {
        payloadStr = devPayload;
      } else {
        const salt = generateSaltArgon2();
        const key = await deriveSyncPayloadKey(secretKey, pwd, salt);


        const plaintext = serializeVault(parseVault(vaultJson));
        const encrypted = encryptVault(plaintext, key);
        payloadStr = JSON.stringify({
          ciphertext: encrypted.ciphertext,
          nonce: encrypted.nonce,
          salt: bytesToHex(salt),
          commitment: encrypted.commitment,
          version: PAYLOAD_VERSION_CURRENT,
          updatedAt: Date.now()
        });
      }
    } catch (e) {
      const errMsg = (e?.message || String(e)).toLowerCase();
      logger.warn("[VK-bg] prep payload failed:", errMsg);
      if (errMsg.includes("mot de passe requis")) {
        return {
          ok: false,
          error: "Mot de passe requis. Déverrouillez l'extension."
        };
      }
      return {
        ok: false,
        error: "Préparation échouée : " + (e?.message || "Erreur inconnue")
      };
    }
  }


  if (payloadStr && effectiveAddress) {
    const addr = effectiveAddress;
    let personal;
    try {
      personal = await readPersonalNode(true);
      const cid = personal
        ? personal.ipnsName && await resolveIpnsOnNode(personal.rpcUrl, personal.token, personal.ipnsName)
        : (await readPointer(addr)).cid;
      logger.debug("[VK-bg] Current CID:", redactCid(cid));
      if (cid) {
        const checkRemote = async () => {
          logger.debug("[VK-bg] Checking remote version...");
          const raw = await fetchFromIpfs(cid);
          const remote = JSON.parse(raw);
          // Refuse to replace a v5 envelope with a v4 payload, whichever side is newer.
          if (readPublishedPayloadVersion(remote) >= PAYLOAD_VERSION_V5) {
            logger.warn(
              "[VK-bg] remote payload is v5: refusing to re-seal it as v4"
            );
            return { skip: true, reason: "remoteVaultV5OrLater" };
          }
          readPublishedPayload(remote);
          const remoteUpdatedAt = remote.updatedAt ?? 0;
          if (!Number.isFinite(remoteUpdatedAt) || remoteUpdatedAt < 0) {
            throw new Error("Date de publication distante illisible.");
          }
          const sync = (await chrome.storage.local.get(STORACHA_SYNC_KEY))[
          STORACHA_SYNC_KEY];

          const lastKnown = sync?.address === addr.toLowerCase() ? (sync.lastKnownUpdatedAt ?? 0) : 0;
          logger.debug("[VK-bg] Remote updatedAt:", remoteUpdatedAt, "Last known:", lastKnown);
          if (
          remoteUpdatedAt > 0 &&
          remoteUpdatedAt > lastKnown &&
          !forceOverwrite)
          {



            return {
              skip: true,
              reason: "remoteNewer",
              remoteUpdatedAt,
              lastKnown,
              localCid: sync?.cid || null
            };
          }
          return { skip: false };
        };
        const raceTimeout = (ms) =>
        new Promise((_, rej) =>
        setTimeout(
          () =>
          rej(
            new Error(
              "Timeout de vérification du CID distant, upload annulé par sécurité."
            )
          ),
          ms
        )
        );
        const result = await Promise.race([checkRemote(), raceTimeout(12000)]);
        if (result?.skip && result.reason === "remoteVaultV5OrLater") {
          return { ok: false, error: V5_READ_ONLY_ERROR, remoteVaultV5OrLater: true };
        }
        if (result?.skip && result.reason === "remoteNewer") {
          logger.warn("[VK-bg] remote plus récent, skip upload");




          try {
            const conflictAddr = (effectiveAddress || "").toLowerCase();
            const conflictCid = cid;
            const conflictLocalCid = result.localCid;
            await checkSession();
            await setSyncConflict(conflictAddr, {
              detectedAt: Date.now(),
              remoteUpdatedAt: result.remoteUpdatedAt,
              localUpdatedAt: result.lastKnown,
              remoteCid: conflictCid,
              localCid: conflictLocalCid
            });
            logger.debug(
              "[VK-bg] sync conflict written for",
              conflictAddr.slice(0, 10) + "..."
            );
          } catch (writeErr) {
            logger.warn(
              "[VK-bg] failed to persist sync conflict descriptor:",
              writeErr
            );
          }
          return {
            ok: false,
            error: "Une version plus récente existe sur un autre appareil.",
            remoteNewer: true
          };
        }
      }
    } catch (e) {
      logger.warn("[VK-bg] Remote vault check failed:", e?.message);
      return {
        ok: false,
        error: "Impossible de vérifier le coffre distant. La publication a été annulée."
      };
    }

    // Upload the encrypted blob before updating the pointer.
    let cid;
    if (personal) {
      try {
        if (!personal.ipnsName) {
          await checkSession();
          const name = await createPersonalIpnsName(personal);
          await writePersonalIpnsName(personal, name, checkSession);
        }
        await checkSession();
        cid = await publishToNode(personal.rpcUrl, personal.token, payloadStr);
        await checkSession();
        await publishIpnsName(personal.rpcUrl, personal.token, PERSONAL_VAULT_KEY, cid);
        await notifyLegacyLatestFromPersonal(hw, cid, checkSession);
      } catch (e) {
        logger.warn("[VK-bg] personal publish failed:", e?.message);
        return { ok: false, error: personalPublishError(e) };
      }
      logger.debug("[VK-bg] personal publish OK, IPNS updated");
    } else {
      const direct = await uploadToIpfsViaApi(payloadStr, addr, () => signOwnerProof(hw, "upload"), checkSession);
      if (!direct?.ok) {
        logger.warn("[VK-bg] uploadToIpfsViaApi failed:", direct?.error);
        return { ok: false, error: direct?.error || "Upload IPFS échoué." };
      }
      cid = direct.cid;
      // Dated: the pointer endpoint accepts this update only inside its five-minute window, and only for this CID.
      const cidMessage = `${CID_SIGN_PREFIX}${cid}:${Date.now()}`;
      const cidSignature = await hw.signMessage({ message: cidMessage });
      const pointerPublished = await publishVaultCidFromExtension(addr, cid, cidSignature, cidMessage, checkSession);
      if (!pointerPublished) {
        logger.warn("[VK-bg] pointer publish refused after upload");
        return { ok: false, error: "Upload IPFS échoué." };
      }
    }

    logger.debug("[VK-bg] upload IPFS OK (sans tab)");


    const payload = JSON.parse(payloadStr);
    const sync =
    (await chrome.storage.local.get(STORACHA_SYNC_KEY))[STORACHA_SYNC_KEY] ||
    {};
    const applied = await withVaultWriteLock(async () => {
      const currentOps = await getPendingOps();
      const session = await checkSession();
      if (JSON.stringify(session.vaultEntries) !== JSON.stringify(entries) ||
          JSON.stringify(currentOps) !== JSON.stringify(ops)) return false;
      await clearPendingOps();
      await checkSession();
      await chrome.storage.session.set({ vaultEntries: finalEntries });

      await checkSession();
      await chrome.storage.local.set({
        [STORACHA_SYNC_KEY]: {
          ...sync,
          vaultCid: cid,
          address: effectiveAddress.toLowerCase(),
          syncedAt: Date.now(),
          lastKnownUpdatedAt: payload?.updatedAt ?? Date.now()
        },
        ["vaultKeeperMergeBase_" + effectiveAddress.toLowerCase()]: parseVault(vaultJson)
      });
      if (pwd) await saveLocalBackup(finalEntries, pwd, undefined, checkSession);
      return true;
    }).catch((error) => {
      if (error?.message === SYNC_SESSION_CHANGED) return false;
      throw error;
    });
    if (!applied) return { ok: false, error: SYNC_SESSION_CHANGED, cid };

    const result = { ok: true, cid };


    try {
      await checkSession();
      await chrome.storage.session.set({ vaultKeeperPendingOnChainCid: cid });
      await chrome.alarms.create("vk-onchain-cid-sync", { delayInMinutes: 5 });
      logger.debug(
        "[VK-bg] on-chain sync alarm planifié (5 min) pour CID:",
        cid.slice(0, 20)
      );
    } catch (e) {
      logger.warn(
        "[VK-bg] on-chain sync alarm failed (non-blocking):",
        e?.message
      );
    }


    try {
      const lastHb =
      (await chrome.storage.local.get("vkLegacyLastHeartbeat")).
      vkLegacyLastHeartbeat || 0;
      const HEARTBEAT_DEBOUNCE = 24 * 60 * 60 * 1000;
      if (Date.now() - lastHb > HEARTBEAT_DEBOUNCE) {
        await chrome.alarms.create("vk-legacy-heartbeat", {
          delayInMinutes: 1
        });
        logger.debug("[VK-bg] legacy heartbeat alarm planifié (1 min)");
      }
    } catch (e) {
      logger.warn(
        "[VK-bg] legacy heartbeat alarm failed (non-blocking):",
        e?.message
      );
    }
    return result;
  }

  if (!effectiveAddress) {
    return {
      ok: false,
      error:
      "Connectez le wallet (Paramètres > Wallet) pour enregistrer sur IPFS."
    };
  }
  if (!payloadStr) {
    return {
      ok: false,
      error: "Impossible de préparer le vault. Vérifiez le mot de passe."
    };
  }
  return { ok: false, error: "Impossible d'enregistrer sur IPFS." };
}


export async function uploadToIpfsFromExtension(password, opts = {}) {
  let res;
  try {
    res = await uploadToIpfsFromExtensionInner(password, opts);
  } catch (e) {
    const errRes = { ok: false, error: e?.message || String(e) };
    notifyUploadResult({ ...errRes, state: "failed" });
    if (e?.message === SYNC_SESSION_CHANGED) return errRes;
    throw e;
  }
  if (res?.ok) {
    notifyUploadResult({ ...res, state: "saved" });
  } else {
    notifyUploadResult({ ...res, state: "failed" });
  }
  return res;
}

const SYNC_VOLATILE_FIELDS = new Set(["useCount", "lastUsedAt"]);

function stripSyncVolatileFields(obj) {
  const out = {};
  if (!obj) return out;
  for (const k of Object.keys(obj)) {
    if (!SYNC_VOLATILE_FIELDS.has(k)) out[k] = obj[k];
  }
  return out;
}

function bySyncId(a, b) {
  return String(a.id).localeCompare(String(b.id));
}

function computeSyncSnapshot(entries, documents, cloudFiles, prfCredentials, prfCredentialTombstones) {
  return JSON.stringify({
    e: (entries || []).map(stripSyncVolatileFields).sort(bySyncId),
    d: (documents || []).map(stripSyncVolatileFields).sort(bySyncId),
    c: (cloudFiles || []).map(stripSyncVolatileFields).sort(bySyncId),
    prfCredentials: prfCredentials || [],
    prfCredentialTombstones: Object.entries(prfCredentialTombstones || {}).sort(([a], [b]) => a.localeCompare(b))
  });
}

export async function performExtensionIpfsAutosave(opts = {}) {
  // A join code must point to a fresh payload sealed under the account key, even when the last
  // autosave snapshot matches the remote vault (for example a legacy password-sealed payload).
  const skipUnchanged = !opts.forcePublish;
  await initAutomergeAsync();

  try {
    await Promise.race([
    pollCidAndSyncFromTab(),
    new Promise((_, rej) =>
    setTimeout(() => rej(new Error("poll-timeout")), 5000)
    )]
    );
  } catch (e) {
    logger.debug("[VK-bg] poll before upload:", e?.message || "skipped");
  }

  await logSyncDiagnostics("pre-upload");
  const session = await chrome.storage.session.get(SYNC_SESSION_KEYS);
  if (!hasSyncSnapshot(session)) {
    logger.warn("[VK-bg] IPFS upload: no initialized vault, skipping");
    return { ok: false, error: "no-entries" };
  }
  const entries = session.vaultEntries;
  const secretKey = await getStoredSecretKey();
  const initialKey = session[STORAGE_KEYS.SECRET_KEY_SESSION];
  if (!secretKey || (initialKey && initialKey !== secretKey)) {
    return { ok: false, error: SYNC_SESSION_CHANGED };
  }

  const extra = await chrome.storage.local.get([
  "vaultKeeperSecureDocuments",
  "vaultKeeperCloudFiles",
  "vaultKeeperPrfCredentials",
  PRF_CREDENTIAL_TOMBSTONES_KEY]
  );
  const documents = Array.isArray(extra.vaultKeeperSecureDocuments) ?
  extra.vaultKeeperSecureDocuments :
  [];
  const cloudFiles = Array.isArray(extra.vaultKeeperCloudFiles) ?
  extra.vaultKeeperCloudFiles :
  [];
  const prfCredentials = Array.isArray(extra.vaultKeeperPrfCredentials) ?
  extra.vaultKeeperPrfCredentials :
  [];
  const prfCredentialTombstones =
  extra[PRF_CREDENTIAL_TOMBSTONES_KEY] &&
  typeof extra[PRF_CREDENTIAL_TOMBSTONES_KEY] === "object" &&
  !Array.isArray(extra[PRF_CREDENTIAL_TOMBSTONES_KEY]) ?
  extra[PRF_CREDENTIAL_TOMBSTONES_KEY] :
  {};

  let pwd = await getCachedPasswordAsync();

  if (!pwd) {
    try {
      const local = await chrome.storage.local.get("vaultKeeperLocalBackup");
      if (local.vaultKeeperLocalBackup?.password) {
        pwd = local.vaultKeeperLocalBackup.password;

        logger.debug("[VK-bg] vault-sync: récupéré mot de passe depuis backup local");
      }
    } catch (_) {}
  }
  if (!pwd) {
    logger.warn("[VK-bg] vault-sync IPFS: ignoré — mot de passe maître absent");
    return { ok: false, error: "no-master-password" };
  }


  const snapshot = computeSyncSnapshot(entries, documents, cloudFiles, prfCredentials, prfCredentialTombstones);
  if (skipUnchanged && snapshot === lastIpfsUploadSnapshot) {
    logger.debug("[VK-bg] IPFS upload: snapshot unchanged, skipping");
    notifyUploadResult({ ok: true, state: "saved", cid: null, error: null });
    setGlobalSyncState("idle");
    return { ok: true, skipped: true };
  }
  setGlobalSyncState("syncing");
  try {
    logger.debug("[VK-bg] IPFS upload: starting with", entries.length, "entries");
    const res = await uploadToIpfsFromExtension(pwd, { expectedSecretKey: secretKey });
    if (res?.ok) {
      lastIpfsUploadSnapshot = snapshot;
      logger.debug("[VK-bg] vault-sync IPFS OK, CID:", redactCid(res.cid));
      setGlobalSyncState("success");
      return res;
    } else if (res?.remoteNewer) {
      logger.warn("[VK-bg] vault-sync: remote plus récent, pull puis retry...");
      try {
        await Promise.race([
        pollCidAndSyncFromTab(),
        new Promise((_, rej) =>
        setTimeout(() => rej(new Error("pull-timeout")), 10000)
        )]
        );


        const retryRes = await uploadToIpfsFromExtension(pwd, { expectedSecretKey: secretKey });
        if (retryRes?.ok) {
          lastIpfsUploadSnapshot = snapshot;
          logger.debug("[VK-bg] vault-sync IPFS retry OK after pull");
          setGlobalSyncState("success");
          return retryRes;
        } else {
          logger.warn("[VK-bg] vault-sync IPFS retry failed after pull:", retryRes?.error);
          return retryRes || res;
        }
      } catch (pullErr) {
        logger.warn(
          "[VK-bg] vault-sync pull failed/timeout:",
          pullErr?.message
        );
      }
      return res;
    } else {
      logger.warn("[VK-bg] vault-sync IPFS échec:", res?.error);
      const errRes = res || { ok: false, error: "Upload échoué" };
      setGlobalSyncState("error", errRes.error);
      notifyUploadResult({ ...errRes, state: "failed" });
      return errRes;
    }
  } catch (e) {
    logger.warn("[VK-bg] vault-sync IPFS erreur:", e?.message || e);
    const errRes = { ok: false, error: e?.message || String(e) };
    setGlobalSyncState("error", errRes.error);
    notifyUploadResult({ ...errRes, state: "failed" });
    return errRes;
  }
}











export function scheduleIpfsUpload() {
  notifyUploadResult({ state: "pending", ok: false, cid: null, error: null });
  if (ipfsUploadDebounceTimer) clearTimeout(ipfsUploadDebounceTimer);
  ipfsUploadDebounceTimer = setTimeout(async () => {
    ipfsUploadDebounceTimer = null;
    await performExtensionIpfsAutosave();
  }, 5000);





  try {
    chrome.alarms.create("vk-ipfs-upload", { delayInMinutes: 0.5 });
  } catch (err) {
    // Without this alarm the deferred IPFS upload never runs: say so instead of failing silently.
    logger.warn("[VK-bg] vk-ipfs-upload alarm not created:", err && err.message);
  }
}








export async function ensureVaultTab() {
  let tab = (await chrome.tabs.query({})).find((t) => isVaultKeeperTab(t.url));
  if (tab?.id) return tab;
  const origin = await getApiOrigin();
  tab = await chrome.tabs.create({ url: origin, active: false });
  await waitForTabLoad(tab.id);
  await new Promise((r) => setTimeout(r, 2000));
  return tab;
}







export async function autoSyncFromVaultTab() {
  try {
    await pollCidAndSyncFromTab();
  } catch (e) {
    logger.warn("[VK-bg] autoSync error:", e?.message || e);
  }
}









export async function startAutoSyncAlarm() {
  let minutes = AUTO_SYNC_INTERVAL_MIN;
  try {
    const r = await chrome.storage.local.get(SYNC_FREQUENCY_KEY);
    const v = r?.[SYNC_FREQUENCY_KEY];
    if (v === "off" || v === "manual") {

      await chrome.alarms.clear("vaultKeeperAutoSync").catch(() => {});
      await chrome.alarms.clear("vaultKeeperCidPoll").catch(() => {});
      logger.debug("[VK-bg] auto-sync disabled by user setting:", v);
      return;
    }
    const parsed = parseInt(v, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      minutes = parsed;
    }
  } catch (_) {}
  chrome.alarms.create("vaultKeeperAutoSync", {
    periodInMinutes: minutes
  });
  chrome.alarms.create("vaultKeeperCidPoll", {
    periodInMinutes: minutes
  });
  logger.debug("[VK-bg] auto-sync alarm period (min):", minutes);
}










export async function pollCidAndSyncFromTab(opts = {}) {






  await initAutomergeAsync();
  const manual = opts.manual === true;
  try {

    const session = await chrome.storage.session.get(SYNC_SESSION_KEYS);
    if (!hasSyncSnapshot(session)) {
      if (manual) return { ok: false, error: "no-entries" };
      return;
    }
    const sessionPwd = await getCachedPasswordAsync();


    const passwordCandidates = new Set();
    if (sessionPwd) passwordCandidates.add(sessionPwd);




    const secretKey = await getStoredSecretKey();
    const initialKey = session[STORAGE_KEYS.SECRET_KEY_SESSION];
    if (!secretKey || (initialKey && initialKey !== secretKey)) {
      if (manual) return { ok: false, error: "no-wallet" };
      return;
    }
    const checkSession = () => assertSyncSession(secretKey);
    await checkSession();
    const hw = await getHiddenWalletFromSecretKey(secretKey);
    const addr = hw.address;
    const apiCid = await fetchCidFromApi(addr);
    if (!apiCid) {
      if (manual) return { ok: false, error: "no-remote-vault" };
      return;
    }
    const r = await chrome.storage.local.get(STORACHA_SYNC_KEY);
    const sync = r[STORACHA_SYNC_KEY];
    const storedCid = sync?.vaultCid;
    if (apiCid === storedCid && !manual) {

      const docCheck = await chrome.storage.local.get(
        "vaultKeeperSecureDocuments"
      );
      if (
      Array.isArray(docCheck.vaultKeeperSecureDocuments) &&
      docCheck.vaultKeeperSecureDocuments.length > 0)
      {
        return;
      }
      logger.debug(
        "[VK-bg] CID unchanged but no local documents — forcing re-sync"
      );
    }




    let delegationSig = await getStoredUnlockDelegation(addr);
    if (!delegationSig) {
      const sigCache = await chrome.storage.session.get(SIG_CACHE_KEY);
      if (
      sigCache?.[SIG_CACHE_KEY]?.signature &&
      sigCache[SIG_CACHE_KEY].address?.toLowerCase() === addr.toLowerCase())
      {
        delegationSig = sigCache[SIG_CACHE_KEY].signature;
      }
    }
    if (!delegationSig && manual) {
      delegationSig = await hw.signMessage({ message: "VaultKeepR:" + getChecksumAddress(addr) });
      await setStoredUnlockDelegation(addr, delegationSig, checkSession);
    }
    if (!delegationSig) {
      if (manual) return { ok: false, error: "no-signature" };
      return;
    }
    let syncStage = "fetch-failed";
    try {
      const raw = await fetchFromIpfs(apiCid);
      const payload = JSON.parse(raw);
      const remoteUpdatedAt = payload?.updatedAt ?? 0;
      const lastKnown = sync?.lastKnownUpdatedAt ?? 0;
      if (!manual && remoteUpdatedAt > 0 && remoteUpdatedAt <= lastKnown)
      return;


      let dec = null;
      let workingPwd = null;
      syncStage = "decrypt-failed";
      for (const candidatePwd of passwordCandidates) {
        try {
          dec = await decryptVaultPayload(raw, candidatePwd, delegationSig);
          if (Array.isArray(dec?.entries)) {
            workingPwd = candidatePwd;
            break;
          }
        } catch (decErr) {
          logger.debug(
            "[VK-bg] decrypt attempt failed with candidate:",
            decErr?.message?.slice(0, 60)
          );
        }
      }
      if (!dec || !Array.isArray(dec?.entries)) {
        if (manual) return { ok: false, error: "decrypt-failed" };
        return;
      }
      syncStage = "merge-failed";

      if (workingPwd && workingPwd !== sessionPwd) {
        logger.debug(
          "[VK-bg] sync: real master password recovered from PRF cache — updating session"
        );

        await checkSession();
        setCachedPassword(workingPwd);
      }
      const writeLocal = async (data) => {
        await checkSession();
        await chrome.storage.local.set(data);
      };





      return await withVaultWriteLock(async () => {
        const { vaultEntries: localEntries } = await checkSession();
        await restoreIpfsMetadata(dec, addr, writeLocal);
        const localPrfData = await chrome.storage.local.get([
        "vaultKeeperPrfCredentials",
        PRF_CREDENTIAL_TOMBSTONES_KEY]
        );
        const localPrfTombstones =
        localPrfData[PRF_CREDENTIAL_TOMBSTONES_KEY] &&
        typeof localPrfData[PRF_CREDENTIAL_TOMBSTONES_KEY] === "object" &&
        !Array.isArray(localPrfData[PRF_CREDENTIAL_TOMBSTONES_KEY]) ?
        localPrfData[PRF_CREDENTIAL_TOMBSTONES_KEY] :
        {};


        const localFolders =
        (await chrome.storage.local.get(CUSTOM_FOLDERS_KEY))[
        CUSTOM_FOLDERS_KEY] ||
        [];
        const localCloudData = await chrome.storage.local.get([
        "vaultKeeperCloudFiles",
        "vaultKeeperCloudFolders"]
        );
        const localCloudFiles = Array.isArray(
          localCloudData.vaultKeeperCloudFiles
        ) ?
        localCloudData.vaultKeeperCloudFiles :
        [];
        const localCloudFolders = Array.isArray(
          localCloudData.vaultKeeperCloudFolders
        ) ?
        localCloudData.vaultKeeperCloudFolders :
        [];
        const localVault = {
          version: 1,
          createdAt: new Date().toISOString(),
          entries: localEntries,
          folders: Array.isArray(localFolders) ? localFolders : [],
          documents: [],
          cloudFiles: localCloudFiles,
          cloudFolders: localCloudFolders,

          entryTombstones: await getEntryTombstones(),
          prfCredentials: Array.isArray(localPrfData.vaultKeeperPrfCredentials) ?
          localPrfData.vaultKeeperPrfCredentials :
          [],
          prfCredentialTombstones: localPrfTombstones
        };
        const remoteVault = {
          version: dec.version || 1,
          createdAt: dec.createdAt || new Date().toISOString(),
          entries: dec.entries || [],
          folders: dec.folders || [],
          documents: dec.documents || [],
          cloudFiles: dec.cloudFiles || [],
          cloudFolders: dec.cloudFolders || [],
          entryTombstones: dec.entryTombstones || {},
          prfCredentials: dec.prfCredentials || [],
          prfCredentialTombstones: dec.prfCredentialTombstones || {}
        };

        const mergeBaseData = await chrome.storage.local.get(
          "vaultKeeperMergeBase_" + addr.toLowerCase()
        );
        const mergeBase =
        mergeBaseData["vaultKeeperMergeBase_" + addr.toLowerCase()] || null;







        const mergedVault = threeWayMerge(mergeBase, localVault, remoteVault);
        // Keep pending edits available for publication and out of the merge base.
        const pendingUpdates = (await getPendingOps()).filter((op) => op.type === "update");
        const merged = pendingUpdates.length
          ? applyPendingOpsLocal(mergedVault.entries, pendingUpdates)
          : mergedVault.entries;
        const mergedFolders = mergedVault.folders;
        await checkSession();
        await chrome.storage.session.set({ vaultEntries: merged });
        await writeLocal({ [CUSTOM_FOLDERS_KEY]: mergedFolders });

        if (mergedVault.cloudFiles && mergedVault.cloudFiles.length > 0) {
          await writeLocal({
            vaultKeeperCloudFiles: mergedVault.cloudFiles
          });
        }
        if (mergedVault.cloudFolders && mergedVault.cloudFolders.length > 0) {
          await writeLocal({
            vaultKeeperCloudFolders: mergedVault.cloudFolders
          });
        }
        if (mergedVault.cloudQuotaUsed) {
          await writeLocal({
            vaultKeeperCloudQuotaUsed: mergedVault.cloudQuotaUsed
          });
        }


        if (mergedVault.entryTombstones && Object.keys(mergedVault.entryTombstones).length > 0) {
          await writeLocal({
            [ENTRY_TOMBSTONES_KEY]: mergedVault.entryTombstones
          });
        }
        const mergedPrfCredentials = Array.isArray(mergedVault.prfCredentials) ?
        mergedVault.prfCredentials :
        [];
        const mergedPrfTombstones =
        mergedVault.prfCredentialTombstones &&
        typeof mergedVault.prfCredentialTombstones === "object" ?
        mergedVault.prfCredentialTombstones :
        {};
        const prfLocalUpdates = {};
        if (
        mergedPrfCredentials.length > 0 ||
        Array.isArray(localPrfData.vaultKeeperPrfCredentials))
        {
          prfLocalUpdates.vaultKeeperPrfCredentials = mergedPrfCredentials;
        }
        if (
        Object.keys(mergedPrfTombstones).length > 0 ||
        Object.keys(localPrfTombstones).length > 0)
        {
          prfLocalUpdates[PRF_CREDENTIAL_TOMBSTONES_KEY] = mergedPrfTombstones;
        }
        if (Object.keys(prfLocalUpdates).length > 0) {
          await writeLocal(prfLocalUpdates);
        }
        const syncData = {
          vaultCid: apiCid,
          address: addr.toLowerCase(),
          syncedAt: Date.now(),
          lastKnownUpdatedAt: remoteUpdatedAt
        };
        await writeLocal({ [STORACHA_SYNC_KEY]: syncData });

        await writeLocal({
          ["vaultKeeperMergeBase_" + addr.toLowerCase()]: mergedVault
        });







        try {
          const prfCred = await chrome.storage.local.get(
            "vaultKeeperPrfCredentials"
          );
          if (Array.isArray(prfCred?.vaultKeeperPrfCredentials) &&
          prfCred.vaultKeeperPrfCredentials.length > 0) {
            await writeLocal({
              vaultKeeperPrfCachedEntries: merged
            });
            logger.debug(
              "[VK-bg] pull: seeded PRF cache entries",
              merged.length
            );
          }
        } catch (e) {
          logger.warn("[VK-bg] pull: PRF cache seed failed (non-fatal):", e?.message);
        }


        await checkSession();
        const sortedMerged = [...merged].sort((a, b) =>
        String(a.id).localeCompare(String(b.id))
        );
        lastIpfsUploadSnapshot = JSON.stringify(sortedMerged);
        logger.debug(
          "[VK-bg] pull complete, snapshot locked — re-upload suppressed"
        );
        if (manual) return { ok: true, applied: true };
      });
    } catch (pullErr) {
      logger.error(
        "[VK-bg] pollCidAndSyncFromTab inner error:",
        pullErr?.message || pullErr
      );
      if (manual) {
        return { ok: false, error: pullErr?.message === SYNC_SESSION_CHANGED ? "session-changed" : syncStage };
      }
    }
  } catch (_) {
    if (manual) return { ok: false, error: "error" };
  }
}










function setGlobalSyncState(state, error = null) {
  globalSyncState = state;
  globalSyncError = error;
  if (state === "success") {
    lastSyncSuccessTime = Date.now();
    if (successBadgeTimer) clearTimeout(successBadgeTimer);
    successBadgeTimer = setTimeout(() => {
      globalSyncState = "idle";
      void updateUI();
    }, 5000);
  } else if (state !== "idle") {
    if (successBadgeTimer) clearTimeout(successBadgeTimer);
  }
  void updateUI();
}











function applyPendingOpsLocal(entries, ops) {
  let list = Array.isArray(entries) ? [...entries] : [];
  for (const op of ops) {
    const d = op.data || {};
    if (op.type === "delete" && d.id) list = list.filter((e) => e.id !== d.id);else
    if (op.type === "update" && d.id) {
      const idx = list.findIndex((e) => e.id === d.id);
      if (idx >= 0) list[idx] = applyEntryUpdatePatch(list[idx], d);
    } else if (op.type === "add" || op.type === "save") {
      const entry = {
        id:
        d.id ||


        stableEntryId(d),
        folder: d.folder || "identifiants",
        url: d.url || "",
        username: d.username || "",
        password: d.password || "",
        notes: d.notes || undefined,
        totpSecret: d.totpSecret || undefined,
        notesMasked: d.notesMasked || undefined,
        modifiedAt: Date.now()
      };
      const isNoteOnly =
      entry.folder === "notes" && (entry.notes || entry.username);
      if (!isNoteOnly && !entry.url && !entry.username && !entry.password)
      continue;
      const existing = list.find((e) => urlMatchesEntryLocal(e.url, entry.url));
      if (existing && op.type === "save") {
        list = list.map((e) =>
        e.id === existing.id ?
        {
          ...e,
          folder: entry.folder,
          username: entry.username,
          password: entry.password,
          notes: entry.notes || undefined,
          totpSecret: entry.totpSecret || undefined,
          notesMasked: entry.notesMasked || undefined,
          modifiedAt: Date.now()
        } :
        e
        );
      } else {
        list.push(entry);
      }
    }
  }
  return list;
}








function urlMatchesEntryLocal(entryUrl, pageUrl) {
  if (!entryUrl || !pageUrl) return false;
  try {
    const ah = new URL(
      entryUrl.startsWith("http") ? entryUrl : "https://" + entryUrl
    ).hostname.replace(/^www\./, "");
    const bh = new URL(
      pageUrl.startsWith("http") ? pageUrl : "https://" + pageUrl
    ).hostname.replace(/^www\./, "");
    return ah === bh;
  } catch {
    return false;
  }
}











export function initializeVaultSync(callbacks = {}) {
  if (callbacks.updateUI) updateUI = callbacks.updateUI;
  if (callbacks.notifyUploadResult)
  notifyUploadResult = callbacks.notifyUploadResult;


  void startAutoSyncAlarm();


  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "vaultKeeperAutoSync") {
      autoSyncFromVaultTab();
    } else if (alarm.name === "vaultKeeperCidPoll") {
      pollCidAndSyncFromTab();
    } else if (alarm.name === VAULT_BACKUP_ALARM) {



      void runVaultBackupFromSession();
    } else if (alarm.name === "vk-ipfs-upload") {



      void performExtensionIpfsAutosave();
    } else if (
    alarm.name === "vk-onchain-cid-sync" ||
    alarm.name === "vk-legacy-heartbeat")
    {




      try {
        void chrome.alarms.clear(alarm.name);
      } catch {}
    }
  });


  loadIpfsGateways();




  void tryAutoRestoreFromBackup();

  logger.debug("[VK-bg] Vault sync initialized");
}
