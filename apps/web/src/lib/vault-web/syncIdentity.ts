import { getHiddenWalletFromPassword, getHiddenWalletFromSecretKey } from "@vaultkeepr/core";
import { computeLookupIdHash } from "@vaultkeepr/recovery";
import { getAddress } from "viem";
import { privateKeyToAccount, type LocalAccount } from "viem/accounts";
import { computeSmartAccountAddress } from "../../../../../packages/smart-account/src/kernel";

export type SyncIdentitySource = "local" | "paired-secretkey" | "paired-argon2id" | "paired-legacy";

export interface SyncIdentity {
  account: LocalAccount;
  address: string;
  source: SyncIdentitySource;
}

export interface SyncIdentityPair {
  ownerAddress: string;
  aaAddress: string | null;
}

const UNSIGNABLE = "address-only-account-cannot-sign";

const PRIVATE_KEY_HEX_RE = /^(0x)?[0-9a-fA-F]{64}$/;

export function resolveLocalIdentity(privateKeyHex: string): SyncIdentity {
  const normalized = privateKeyHex.startsWith("0x") ? privateKeyHex : `0x${privateKeyHex}`;
  const account = privateKeyToAccount(normalized as `0x${string}`);
  return { account, address: account.address, source: "local" };
}

export async function resolvePairedIdentity(
  secret: string,
  pairSecretKey: string | null,
  pairWalletAddress: string | null
): Promise<SyncIdentity> {
  const target = pairWalletAddress?.toLowerCase() ?? null;

  if (pairSecretKey && target) {
    const skOnly = await getHiddenWalletFromSecretKey(pairSecretKey);
    if (skOnly.address.toLowerCase() === target) {
      return { account: skOnly, address: skOnly.address, source: "paired-secretkey" };
    }
    const argon = await getHiddenWalletFromPassword(secret, pairSecretKey);
    if (argon.address.toLowerCase() === target) {
      return { account: argon, address: argon.address, source: "paired-argon2id" };
    }
  }

  if (target) {
    const legacy = await getHiddenWalletFromPassword(secret);
    if (legacy.address.toLowerCase() === target) {
      return { account: legacy, address: legacy.address, source: "paired-legacy" };
    }
  }

  if (PRIVATE_KEY_HEX_RE.test(secret)) {
    const normalized = secret.startsWith("0x") ? secret : `0x${secret}`;
    const account = privateKeyToAccount(normalized as `0x${string}`);
    return { account, address: account.address, source: "local" };
  }

  throw new Error("sync-identity-invalid");
}

export async function signSyncMessage(
  identity: SyncIdentity
): Promise<{ signature: string; message: string }> {
  const message = `VaultKeepR:${getAddress(identity.address)}`;
  const signature = await identity.account.signMessage({ message });
  return { signature, message };
}

export function addressOnlyAccount(address: string): LocalAccount {
  return {
    address: getAddress(address),
    type: "local",
    publicKey: "0x",
    source: "custom",
    signMessage: async () => {
      throw new Error(UNSIGNABLE);
    },
    signTypedData: async () => {
      throw new Error(UNSIGNABLE);
    },
    signTransaction: async () => {
      throw new Error(UNSIGNABLE);
    }
  };
}

export async function resolveIdentityPair(account: LocalAccount): Promise<SyncIdentityPair> {
  const ownerAddress = getAddress(account.address);
  try {
    const aaAddress = await computeSmartAccountAddress(account);
    return { ownerAddress, aaAddress };
  } catch {
    return { ownerAddress, aaAddress: null };
  }
}

export async function buildFragmentedSetupAuth(
  identity: SyncIdentity,
  aaAddress: string | null
): Promise<{ walletAddress: string; ownerAddress?: string; signature: string }> {
  const target = (aaAddress ?? getAddress(identity.address)).toLowerCase();
  const message = `VaultKeepR Fragmented Setup:${target}`;
  const signature = await identity.account.signMessage({ message });
  if (!aaAddress) return { walletAddress: target, signature };
  return { walletAddress: target, ownerAddress: getAddress(identity.address), signature };
}

export function computeAaLookupIdHash(recoveryId: string, aaAddress: string): string {
  return computeLookupIdHash(`${recoveryId}:${aaAddress.toLowerCase()}`);
}

export function fragmentedLookupCandidates(recoveryId: string, aaAddress: string | null): string[] {
  const legacy = computeLookupIdHash(recoveryId);
  if (!aaAddress) return [legacy];
  return [computeAaLookupIdHash(recoveryId, aaAddress), legacy];
}
