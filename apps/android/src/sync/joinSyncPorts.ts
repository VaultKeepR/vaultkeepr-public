import {getChecksumAddress} from "@vaultkeepr/core";
import {fetchFromStorage} from "@vaultkeepr/ipfs";
import {encryptVaultPayload, loadFromIpfs, uploadVaultWithOwnerProof} from "./ipfsSync";
import {remoteOpensWith} from "./remoteGuard";
import {fetchVaultCidStrict, publishVaultCid, signCidUpdate} from "./cidPointer";
import * as syncStorage from "../storage/syncStorage";
import type {JoinSyncPorts} from "./joinSync";
import {ownerProofOrNull} from "./ownerProof";

type Vault = Parameters<typeof encryptVaultPayload>[0];
type Derive = Parameters<typeof encryptVaultPayload>[3];

/** The real ports, bound to the vault and password the screen holds. Same calls as the autosave. */
export function joinSyncPorts(args: {
  vault: Vault;
  password: string;
  signature: string;
  deriveKeyFn: Derive;
}): JoinSyncPorts {
  const updatedAtOf = (payload: string): number =>
    (JSON.parse(payload) as {updatedAt?: number}).updatedAt ?? 0;
  return {
    canProve: async (address) => (await ownerProofOrNull(address, "upload")) !== null,
    remoteCid: (address) => fetchVaultCidStrict(address),
    remoteUpdatedAt: async (cid) => updatedAtOf(await fetchFromStorage(cid)),
    remoteDecrypts: (cid) => remoteOpensWith(loadFromIpfs, cid, args.password, args.signature, args.deriveKeyFn),
    lastKnownUpdatedAt: (address) => syncStorage.getStoredLastUpdatedAt(address),
    encryptVault: () => encryptVaultPayload(args.vault, args.password, args.signature, args.deriveKeyFn),
    payloadUpdatedAt: (payload) => updatedAtOf(payload) || Date.now(),
    upload: async (payload, address) => {
      const {cid} = await uploadVaultWithOwnerProof(payload, address);
      return cid;
    },
    publish: async (address, cid) => publishVaultCid(address, cid, await signCidUpdate(cid)),
    storeCid: (address, cid) => syncStorage.setStoredCid(address, cid),
    storeUpdatedAt: (address, updatedAt) => syncStorage.setStoredLastUpdatedAt(address, updatedAt),
  };
}
