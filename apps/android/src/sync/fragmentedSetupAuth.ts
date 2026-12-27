import { getChecksumAddress, getHiddenWalletFromSecretKey } from "@vaultkeepr/core";
import {
  computeSmartAccountAddress,
  getIdentitySmartAccount,
  getIdentitySnapshot,
  signMessageWithIdentity
} from "@vaultkeepr/smart-account";
import { getStoredSecretKey } from "../storage/secretKeyStorage";
import type { KeyIdentity } from "./keyIdentity";

export type FragmentedSetupAuth = {
  walletAddress: string;
  ownerAddress?: string;
  signature: string;
};

export function formatFragmentedSetupMessage(walletAddress: string): string {
  return `VaultKeepR Fragmented Setup:${walletAddress.toLowerCase()}`;
}

export async function buildFragmentedSetupAuth(
  identity: KeyIdentity,
  aaAddress: string | null
): Promise<FragmentedSetupAuth> {
  const walletAddress = (aaAddress || identity.address).toLowerCase();
  const signature = await identity.signMessage({
    message: formatFragmentedSetupMessage(walletAddress)
  });
  if (!aaAddress) return { walletAddress, signature };
  return {
    walletAddress,
    ownerAddress: getChecksumAddress(identity.address),
    signature
  };
}

export async function currentFragmentedSetupAuth(): Promise<FragmentedSetupAuth | null> {
  const snap = getIdentitySnapshot();
  let identity: KeyIdentity | null = null;
  let aaAddress: string | null = null;
  if (snap.owner) {
    identity = {
      address: snap.owner.address,
      signMessage: ({ message }) => signMessageWithIdentity(message)
    };
    aaAddress = getIdentitySmartAccount()?.address ?? null;
    if (!aaAddress) {
      try {
        aaAddress = await computeSmartAccountAddress(snap.owner);
      } catch {}
    }
  } else {
    try {
      const secretKey = await getStoredSecretKey();
      if (secretKey) {
        const signer = await getHiddenWalletFromSecretKey(secretKey);
        identity = signer;
        aaAddress = getIdentitySmartAccount()?.address ?? null;
        if (!aaAddress) {
          try {
            aaAddress = await computeSmartAccountAddress(signer);
          } catch {}
        }
      }
    } catch {}
  }
  if (!identity) return null;
  return buildFragmentedSetupAuth(identity, aaAddress);
}
