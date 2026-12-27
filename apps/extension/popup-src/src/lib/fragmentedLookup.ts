import { computeSmartAccountAddress } from "@vaultkeepr/smart-account";
import {
  findFragmentedManifest,
  fragmentedLookupCandidatesForAddresses,
  type FragmentedManifestLookupResult
} from "@vaultkeepr/recovery";
import { sendMessage } from "./chromeMessaging";

export interface ExtensionFragmentedLookupDeps {
  getStoredAaAddress: () => Promise<string | null>;
  computeAaFromOwner: (ownerAddress: string) => Promise<string | null>;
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

const defaultDeps: ExtensionFragmentedLookupDeps = {
  getStoredAaAddress: async () => {
    try {
      const r = await sendMessage<{ ok?: boolean; aaAddress?: string | null }>({ type: "FRAGMENTED_RECOVERY_ADDRESS" });
      return r?.ok && typeof r.aaAddress === "string" ? r.aaAddress : null;
    } catch {
      return null;
    }
  },
  computeAaFromOwner: async (ownerAddress) => {
    try {
      return await computeSmartAccountAddress(addressOnlyAccount(ownerAddress as `0x${string}`));
    } catch {
      return null;
    }
  }
};

export async function resolveExtensionFragmentedRecoveryCandidates(
recoveryId: string,
explicitAccountAddress: string | null | undefined,
deps: ExtensionFragmentedLookupDeps = defaultDeps)
: Promise<string[]> {
  const aaAddresses: string[] = [];
  try {
    const stored = normalizeAddress(await deps.getStoredAaAddress());
    if (stored) aaAddresses.push(stored);
  } catch {}
  const explicit = normalizeAddress(explicitAccountAddress);
  if (explicit) {
    aaAddresses.push(explicit);
    try {
      const derived = normalizeAddress(await deps.computeAaFromOwner(explicit));
      if (derived) aaAddresses.push(derived);
    } catch {}
  }
  return fragmentedLookupCandidatesForAddresses(recoveryId, aaAddresses);
}

export async function resolveExtensionFragmentedManifest(
recoveryId: string,
explicitAccountAddress: string | null | undefined,
fetchManifest: (lookupIdHash: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>,
deps: ExtensionFragmentedLookupDeps = defaultDeps)
: Promise<FragmentedManifestLookupResult> {
  const candidates = await resolveExtensionFragmentedRecoveryCandidates(recoveryId, explicitAccountAddress, deps);
  return findFragmentedManifest(candidates, fetchManifest);
}
