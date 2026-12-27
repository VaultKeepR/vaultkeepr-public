import { logger } from "@vaultkeepr/logger";
import { hasLegacyPremium } from "@/lib/legacyPremium";
import { getLatestEnvelopeForWallet } from "../envelope/store";
import { putLegacyLatest } from "./store";

/**
 * Records one pointer move for the legacy currently armed by this account, for every heir lookup key of the
 * newest envelope. Called after a managed pointer write (POST /api/vault-cid, POST /api/ipfs/upload) and by the
 * personal-node update route. The vault stays encrypted: only its CID and time are stored, under opaque hashes.
 * Never throws: a failure must not fail the pointer write itself.
 */
export function recordLegacyLatestForWallet(walletAddress: string, cid: string, updatedAt: number): boolean {
  try {
    const latest = getLatestEnvelopeForWallet(walletAddress);
    const hashes = latest?.entry.lookupKeyHashes;
    if (!latest || !hashes || hashes.length === 0) return false;
    if (!hasLegacyPremium(walletAddress, latest.entry.owner)) return false;
    for (const hash of hashes) {
      putLegacyLatest(hash, { cid, updatedAt, envelopeCid: latest.envelopeCid });
    }
    return true;
  } catch (e) {
    logger.warn("[web] legacy latest relay failed:", (e as Error)?.message);
    return false;
  }
}

/** A published CID: non-empty, opaque, no whitespace, bounded. */
export function isStoredVaultCid(cid: string): boolean {
  return typeof cid === "string" && /^[A-Za-z0-9]{8,128}$/.test(cid.trim());
}
