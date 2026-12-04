import type {KeyIdentity} from "./keyIdentity";

// Owner proofs for the server (format pinned in apps/web/src/lib/proofMessage.ts and proof.js of the extension).
// A proof is signed now, with the account key, right before a request. Nothing is stored or reused.
export const PROOF_PREFIX = "VaultKeepR";

export type OwnerProof = {signature: string; message: string};

export function formatProofMessage(address: string, action: string, timestampMs: number): string {
  return `${PROOF_PREFIX}:${address}:${action}:${timestampMs}`;
}

export async function signOwnerProof(identity: KeyIdentity, action: string, nowMs: number = Date.now()): Promise<OwnerProof> {
  const message = formatProofMessage(identity.address, action, nowMs);
  const signature = await identity.signMessage({message});
  return {signature, message};
}

/** The owner proof for one action, signed now with the account key. Null when no key is readable, or the key is not this account. */
export async function ownerProofOrNull(address: string, action: string): Promise<OwnerProof | null> {
  try {
    const {getStoredSecretKey} = await import("../storage/secretKeyStorage");
    const {identityFromKey} = await import("./keyIdentity");
    const identity = await identityFromKey(await getStoredSecretKey());
    if (identity.address.toLowerCase() !== address.toLowerCase()) return null;
    return await signOwnerProof(identity, action);
  } catch {
    return null;
  }
}
