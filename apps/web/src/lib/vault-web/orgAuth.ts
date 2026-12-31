import type { LocalAccount } from "viem/accounts";
import { bytesToHex, deriveKeyFromPasswordArgon2, getHiddenWalletFromSecretKey, getHiddenWalletPrivateKeyFromSecretKey, hexToBytes } from "@vaultkeepr/core";
import { resolveLocalIdentity, resolvePairedIdentity, type SyncIdentity } from "./syncIdentity";
import { isValidVaultSecretKey } from "./webLocalIdentity";
import type { StoredVaultBlob } from "./store";
import "./argon2Setup";

export function myVaultsMessage(eoa: string, ts: number): string {
  return `vaultkeepr-my-vaults:${eoa.trim().toLowerCase()}:${ts}`;
}

export function vaultAccessMessage(vaultId: string, ts: number): string {
  return `vaultkeepr-vault-access:${vaultId}:${ts}`;
}

export function joinMessage(aa: string, email: string, ts: number): string {
  return `vaultkeepr-join:${aa.trim().toLowerCase()}:${email.trim().toLowerCase()}:${ts}`;
}

export function tasksMessage(eoa: string, ts: number): string {
  return `vaultkeepr-enterprise-tasks:${eoa.trim().toLowerCase()}:${ts}`;
}

export function assertMessageFormat(msg: string, prefix: string): boolean {
  return msg.startsWith(`${prefix}:`);
}

export async function signForOrg(account: LocalAccount, message: string): Promise<string> {
  return account.signMessage({ message });
}

export interface OrgSigner {
  identity: SyncIdentity;
  ownerPrivateKeyHex: string;
}

export async function resolveOrgSigner(
  secret: string,
  blob: StoredVaultBlob | null,
  vaultSecretKey: string | null = null
): Promise<OrgSigner | null> {
  try {
    if (!blob || !secret) return null;
    if (blob.pairWalletAddress) {
      const identity = await resolvePairedIdentity(secret, blob.pairSecretKey, blob.pairWalletAddress);
      if (identity.source === "local") return null;
      const account = identity.account as unknown as { privateKey: `0x${string}` };
      return { identity, ownerPrivateKeyHex: account.privateKey };
    }
    if (vaultSecretKey && isValidVaultSecretKey(vaultSecretKey)) {
      const account = await getHiddenWalletFromSecretKey(vaultSecretKey);
      return {
        identity: { account, address: account.address, source: "local" },
        ownerPrivateKeyHex: await getHiddenWalletPrivateKeyFromSecretKey(vaultSecretKey)
      };
    }
    if (!blob.kdfSaltHex) return null;
    const ownerKeyHex = bytesToHex(deriveKeyFromPasswordArgon2(secret, hexToBytes(blob.kdfSaltHex)));
    const identity = resolveLocalIdentity(ownerKeyHex);
    const expected = blob.syncWalletAddress;
    if (expected && identity.address.toLowerCase() !== expected.toLowerCase()) return null;
    return { identity, ownerPrivateKeyHex: `0x${ownerKeyHex}` };
  } catch {
    return null;
  }
}
