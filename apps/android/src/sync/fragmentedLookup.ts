import { getHiddenWalletFromSecretKey } from "@vaultkeepr/core";
import { computeSmartAccountAddress, getIdentitySnapshot } from "@vaultkeepr/smart-account";
import {
  findFragmentedManifest,
  fragmentedLookupCandidatesForAddresses,
  type FragmentedManifestLookupResult
} from "@vaultkeepr/recovery";
import { getStoredSecretKey } from "../storage/secretKeyStorage";
import { getStoredWalletAddress } from "../storage/syncStorage";

export interface FragmentedRecoveryLookupDeps {
  getLocalSmartAccountAddress: () => string | null;
  getLocalOwnerAddress: () => string | null;
  getStoredSecretKey: () => Promise<string | null>;
  ownerAddressFromSecretKey: (secretKey: string) => Promise<string>;
  getStoredWalletAddress: () => Promise<string | null>;
  computeAaAddress: (ownerAddress: string) => Promise<string | null>;
}

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

function normalizeAddress(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed && ADDRESS_RE.test(trimmed) ? trimmed.toLowerCase() : null;
}

function addressOnlyAccount(address: `0x${string}`): Parameters<typeof computeSmartAccountAddress>[0] {
  return {
    address,
    type: "local",
    publicKey: "0x",
    source: "custom",
    signMessage: async () => { throw new Error("address-only-account"); },
    signTypedData: async () => { throw new Error("address-only-account"); },
    signTransaction: async () => { throw new Error("address-only-account"); }
  } as unknown as Parameters<typeof computeSmartAccountAddress>[0];
}

const defaultDeps: FragmentedRecoveryLookupDeps = {
  getLocalSmartAccountAddress: () => getIdentitySnapshot().smartAccount?.address ?? null,
  getLocalOwnerAddress: () => getIdentitySnapshot().owner?.address ?? null,
  getStoredSecretKey,
  ownerAddressFromSecretKey: async (secretKey) => (await getHiddenWalletFromSecretKey(secretKey)).address,
  getStoredWalletAddress,
  computeAaAddress: async (ownerAddress) => {
    try {
      return await computeSmartAccountAddress(addressOnlyAccount(ownerAddress as `0x${string}`));
    } catch {
      return null;
    }
  }
};

export async function resolveFragmentedRecoveryCandidates(
recoveryId: string,
explicitAccountAddress: string | null | undefined,
deps: FragmentedRecoveryLookupDeps = defaultDeps)
: Promise<string[]> {
  const aaAddresses: string[] = [];
  const computed = new Map<string, string | null>();
  const deriveFromOwner = async (owner: string | null | undefined): Promise<void> => {
    const normalized = normalizeAddress(owner);
    if (!normalized) return;
    if (!computed.has(normalized)) {
      let aa: string | null = null;
      try {
        aa = normalizeAddress(await deps.computeAaAddress(normalized));
      } catch {
        aa = null;
      }
      computed.set(normalized, aa);
    }
    const aa = computed.get(normalized);
    if (aa) aaAddresses.push(aa);
  };

  const localAa = normalizeAddress(deps.getLocalSmartAccountAddress());
  if (localAa) aaAddresses.push(localAa);
  await deriveFromOwner(deps.getLocalOwnerAddress());

  try {
    const secretKey = await deps.getStoredSecretKey();
    if (secretKey) await deriveFromOwner(await deps.ownerAddressFromSecretKey(secretKey));
  } catch {}

  try {
    await deriveFromOwner(await deps.getStoredWalletAddress());
  } catch {}

  const explicit = normalizeAddress(explicitAccountAddress);
  if (explicit) {
    aaAddresses.push(explicit);
    await deriveFromOwner(explicit);
  }

  return fragmentedLookupCandidatesForAddresses(recoveryId, aaAddresses);
}

export async function resolveFragmentedRecoveryManifest(
recoveryId: string,
explicitAccountAddress: string | null | undefined,
fetchManifest: (lookupIdHash: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>,
deps: FragmentedRecoveryLookupDeps = defaultDeps)
: Promise<FragmentedManifestLookupResult> {
  const candidates = await resolveFragmentedRecoveryCandidates(recoveryId, explicitAccountAddress, deps);
  return findFragmentedManifest(candidates, fetchManifest);
}
