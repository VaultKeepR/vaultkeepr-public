
import { normalizeCid, resolveIpns, resolveIpnsOnNode } from "@vaultkeepr/ipfs";
import { assertPointerWriteAllowed } from "./passageWriteGuard";
import { ensureKeyedPointerMigrated, resolvePointerAddress } from "./pointerAddress";
import { identityFromKey } from "./keyIdentity";
import { signOwnerProof } from "./ownerProof";
import { getPersonalNode, applyPersonalReadGateways } from "../storage/personalNode";

import { logger } from "@vaultkeepr/logger";
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL?.trim() || "https://app.vaultkeepr.xyz";
const API_VAULT_CID = `${API_BASE_URL}/api/vault-cid`;



if (typeof __DEV__ !== "undefined" && __DEV__) {
  logger.debug("[VK-cidPointer] API_BASE_URL:", API_BASE_URL);
}
const CID_SIGN_PREFIX = "VaultKeepR CID Update:";

export function getCidSignMessage(cid: string): string {
  return `${CID_SIGN_PREFIX}${cid}`;
}

export interface DelegationAuth {
  signature: string;
  sessionId: string;
  expiryTimestamp: number;
}

export interface WalletSignatureAuth {
  signature: string;
  message: string;
}

export interface PasskeyAuthHint {
  signature: string;
  authMode?: "passkey-ecdsa";
  expectedCid?: string;
}






export type VaultCidFetchResult =
{ok: true;cid: string | null;} |
{ok: false;reason: "auth" | "network" | "corrupted";status?: number;};

export async function fetchVaultCidResult(
walletAddress: string,
delegation?: DelegationAuth | null,
walletSig?: WalletSignatureAuth | null,
passkeyAuth?: PasskeyAuthHint | null)
: Promise<VaultCidFetchResult> {
  // Personal mode: the pointer is the IPNS name published by the user's node, never /api/vault-cid.
  const personal = await getPersonalNode();
  if (personal) {
    if (!personal.ipnsName) return { ok: true, cid: null };
    try {
      await applyPersonalReadGateways();
      // Authoritative RPC nocache read first (local gateway would serve a stale record
      // after a republish); falls back to gateways (public incl.) when the node is down.
      let cid: string;
      try {
        cid = await resolveIpnsOnNode(personal.rpcUrl, personal.token, personal.ipnsName);
      } catch {
        cid = await resolveIpns(personal.ipnsName);
      }
      return { ok: true, cid: normalizeCid(cid) };
    } catch (e) {
      logger.warn("[cidPointer] personal IPNS resolve failed:", e);
      return { ok: false, reason: "network" };
    }
  }
  if (!API_BASE_URL) return { ok: false, reason: "network" };
  const pointer = await resolvePointerAddress(walletAddress);
  let url = `${API_VAULT_CID}?wallet=${encodeURIComponent(pointer)}`;
  if (delegation?.signature && delegation?.sessionId && delegation?.expiryTimestamp) {
    url += `&delegationSignature=${encodeURIComponent(delegation.signature)}`;
    url += `&sessionId=${encodeURIComponent(delegation.sessionId)}`;
    url += `&expiryTimestamp=${delegation.expiryTimestamp}`;
  } else if (walletSig?.signature && walletSig?.message) {
    url += `&signature=${encodeURIComponent(walletSig.signature)}`;
    url += `&message=${encodeURIComponent(walletSig.message)}`;
  }
  if (passkeyAuth?.authMode === "passkey-ecdsa") {
    url += `&authType=passkey-ecdsa`;
    if (passkeyAuth.expectedCid) url += `&expectedCid=${encodeURIComponent(passkeyAuth.expectedCid)}`;
  }
  if (__DEV__) logger.debug("[cidPointer] fetchVaultCid:", url.split("&delegationSignature")[0].split("&signature")[0]);

  let res: Response;
  try {
    res = await fetch(url);
  } catch (e) {
    logger.warn("[cidPointer] fetchVaultCid network error:", e);
    return { ok: false, reason: "network" };
  }

  if (!res.ok) {
    logger.warn("[cidPointer] fetchVaultCid HTTP", res.status, "for", walletAddress.slice(0, 10));



    if (res.status === 401 || res.status === 403) {
      return { ok: false, reason: "auth", status: res.status };
    }
    return { ok: false, reason: "network", status: res.status };
  }

  let data: {cid?: string | null;};
  try {
    data = await res.json();
  } catch {
    return { ok: false, reason: "corrupted" };
  }
  const raw = data.cid || null;
  if (!raw) return { ok: true, cid: null };
  try {
    return { ok: true, cid: normalizeCid(raw) };
  } catch {
    logger.warn("[cidPointer] CID corrompu ignoré:", raw.slice(0, 30) + "…");
    return { ok: false, reason: "corrupted" };
  }
}






export async function fetchVaultCid(
walletAddress: string,
delegation?: DelegationAuth | null,
walletSig?: WalletSignatureAuth | null,
passkeyAuth?: PasskeyAuthHint | null)
: Promise<string | null> {
  const r = await fetchVaultCidResult(walletAddress, delegation, walletSig, passkeyAuth);
  return r.ok ? r.cid : null;
}







/** The owner proof for one read, signed now with the account key. Null when no key is readable, or the key is not this account. */
async function readOwnerProof(walletAddress: string): Promise<WalletSignatureAuth | null> {
  try {
    const {getStoredSecretKey} = await import("../storage/secretKeyStorage");
    const identity = await identityFromKey(await getStoredSecretKey());
    if (identity.address.toLowerCase() !== walletAddress.toLowerCase()) return null;
    return await signOwnerProof(identity, "read");
  } catch (e) {
    if (__DEV__) logger.warn("[cidPointer] no owner proof for the read:", e);
    return null;
  }
}

/**
 * Strict read of the remote pointer. Throws when it cannot be read (no key, network, refused request, unreadable
 * answer). A valid answer with no pointer is null. Use it before any write: a failed read must refuse the write.
 */
export async function fetchVaultCidStrict(walletAddress: string, passkeyAuth?: PasskeyAuthHint | null): Promise<string | null> {
  await ensureKeyedPointerMigrated(walletAddress.toLowerCase(), API_BASE_URL);
  const proof = await readOwnerProof(walletAddress);
  if (!proof) throw new Error("pointer-read: no readable key");
  const result = await fetchVaultCidResult(walletAddress, null, proof, passkeyAuth);
  if (!result.ok) throw new Error(`pointer-read: ${result.reason}`);
  return result.cid;
}

/** Lenient read for display and polling: any failure reads as null. */
export async function fetchVaultCidAuthenticated(walletAddress: string, passkeyAuth?: PasskeyAuthHint | null): Promise<string | null> {
  try {
    return await fetchVaultCidStrict(walletAddress, passkeyAuth);
  } catch (e) {
    if (__DEV__) logger.warn("[cidPointer] pointer read failed (read as no pointer):", e);
    return null;
  }
}

export type CidUpdateProof = { signature: string; message: string };

export async function publishVaultCid(
walletAddress: string,
cid: string,
proof: CidUpdateProof)
: Promise<boolean> {
  // Personal mode: the IPNS name was published by saveToIpfs; the managed pointer is never written.
  if (await getPersonalNode()) return true;
  if (!API_BASE_URL) {
    logger.debug("[VK-cidPointer] publishVaultCid: API_BASE_URL vide, skip");
    return false;
  }
  try {
    // Pointer write guard (keyPassage.ts rule): a refused write reports failure, like a failed POST.
    const { getStoredSecretKey } = await import("../storage/secretKeyStorage");
    assertPointerWriteAllowed(!!(await getStoredSecretKey()));
    const owner = walletAddress.toLowerCase();
    await ensureKeyedPointerMigrated(owner, API_BASE_URL);
    const pointer = await resolvePointerAddress(owner);
    let payload: Record<string, unknown>;
    if (pointer === owner) {
      payload = { walletAddress: owner, cid, signature: proof.signature, message: proof.message };
    } else {
      // A Smart Account pointer is written with the owner delegation only: a personal signature cannot.
      const { getStoredAutosaveDelegation } = await import("./autosaveDelegation");
      const delegation = await getStoredAutosaveDelegation(owner);
      if (!delegation?.signature || !delegation?.sessionId || !delegation?.expiryTimestamp) return false;
      payload = {
        walletAddress: pointer,
        cid,
        delegationSignature: delegation.signature,
        sessionId: delegation.sessionId,
        expiryTimestamp: delegation.expiryTimestamp
      };
    }
    if (__DEV__) logger.debug("[VK-cidPointer] publishVaultCid POST →", API_VAULT_CID);
    const res = await fetch(API_VAULT_CID, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (__DEV__) logger.debug("[VK-cidPointer] publishVaultCid:", res.ok ? "OK" : `HTTP ${res.status}`);
    if (!res.ok) {
      const text = await res.text();
      if (__DEV__) logger.debug("[VK-cidPointer] publishVaultCid body:", text.slice(0, 200));
    }
    return res.ok;
  } catch (e) {
    if (__DEV__) logger.debug("[VK-cidPointer] publishVaultCid erreur:", e);
    return false;
  }
}
/**
 * The owner's signature over this CID update, the form the pointer endpoint verifies for an account address. It is
 * signed with the identity derived from the secret key, the only identity allowed to write the pointer. Throws
 * when no key is readable: there is no fallback to the connected wallet or to a password-derived identity.
 */
export async function signCidUpdate(cid: string): Promise<CidUpdateProof> {
  // Personal mode: no managed pointer to sign for; callers pass this to the no-op publish.
  if (await getPersonalNode()) return { signature: "personal-node", message: "personal-node" };
  const { getStoredSecretKey } = await import("../storage/secretKeyStorage");
  const { identityFromKey } = await import("./keyIdentity");
  const identity = await identityFromKey(await getStoredSecretKey());
  // The message carries the time: the pointer endpoint accepts it only inside its five-minute window.
  const message = `${CID_SIGN_PREFIX}${cid}:${Date.now()}`;
  const signature = await identity.signMessage({ message });
  return { signature, message };
}
