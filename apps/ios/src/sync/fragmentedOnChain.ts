import { getFragmentDomain, signStoreFragmentMetaWithSigner } from "@vaultkeepr/core";
import {
  getFragmentNonceFromChain,
  isContractConfigured,
  waitForFragmentOwnership,
  type FragmentContractConfig
} from "@vaultkeepr/recovery";

type FragmentedStoreSigner = Parameters<typeof signStoreFragmentMetaWithSigner>[0];

export type FragmentedStoreErrorCode =
  | "not-configured"
  | "missing-signer"
  | "nonce-unavailable"
  | "premium-required"
  | "relay-failed"
  | "verify-failed";

export class FragmentedStoreError extends Error {
  readonly code: FragmentedStoreErrorCode;
  constructor(code: FragmentedStoreErrorCode, message?: string) {
    super(message ?? code);
    this.name = "FragmentedStoreError";
    this.code = code;
  }
}

export interface FragmentedOnChainDeps {
  getSigner: () => Promise<FragmentedStoreSigner | null>;
  getNonce: typeof getFragmentNonceFromChain;
  signMeta: typeof signStoreFragmentMetaWithSigner;
  waitForOwnership: typeof waitForFragmentOwnership;
  fetch: typeof fetch;
}

export interface StoreFragmentedOnChainParams {
  lookupIdHash: string;
  smartcontractPayload: string;
  contractAddress: string;
  apiBase: string;
  chainId?: number;
}

async function defaultGetSigner(): Promise<FragmentedStoreSigner | null> {
  try {
    const { getIdentityOwner } = await import("@vaultkeepr/smart-account");
    const owner = getIdentityOwner();
    if (owner) return owner as unknown as FragmentedStoreSigner;
  } catch {}
  try {
    const { getStoredSecretKey } = await import("../storage/secretKeyStorage");
    const secretKey = await getStoredSecretKey();
    if (!secretKey) return null;
    const { identityFromKey } = await import("./keyIdentity");
    return (await identityFromKey(secretKey)) as unknown as FragmentedStoreSigner;
  } catch {
    return null;
  }
}

function defaultDeps(): FragmentedOnChainDeps {
  return {
    getSigner: defaultGetSigner,
    getNonce: getFragmentNonceFromChain,
    signMeta: signStoreFragmentMetaWithSigner,
    waitForOwnership: waitForFragmentOwnership,
    fetch: (input, init) => fetch(input, init)
  };
}

function encryptedPayloadHex(payload: string): `0x${string}` {
  if (payload.startsWith("0x")) return payload as `0x${string}`;
  const bytes = new TextEncoder().encode(payload);
  let hex = "0x";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex as `0x${string}`;
}

export async function storeFragmentedMetaOnChain(
params: StoreFragmentedOnChainParams,
overrides: Partial<FragmentedOnChainDeps> = {})
: Promise<{ txHash: string | null; owner: string }> {
  const deps = { ...defaultDeps(), ...overrides };
  const contractConfig: FragmentContractConfig = { contractAddress: params.contractAddress };
  if (!isContractConfigured(contractConfig)) throw new FragmentedStoreError("not-configured");

  const signer = await deps.getSigner();
  if (!signer) throw new FragmentedStoreError("missing-signer");

  const chainId = params.chainId ?? 8453;
  const nonce = await deps.getNonce(params.lookupIdHash, contractConfig);
  if (nonce === null) throw new FragmentedStoreError("nonce-unavailable");

  const encryptedPrefix = encryptedPayloadHex(params.smartcontractPayload);
  const domain = getFragmentDomain({ chainId, verifyingContract: params.contractAddress });
  const { signature, owner } = await deps.signMeta(
    signer,
    params.lookupIdHash,
    encryptedPrefix,
    nonce,
    domain
  );

  const res = await deps.fetch(`${params.apiBase}/api/fragmented/relay`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      lookupIdHash: params.lookupIdHash,
      encryptedPayload: encryptedPrefix,
      owner,
      nonce: nonce.toString(),
      signature,
      chainId
    })
  });
  const data = await res.json().catch(() => ({})) as { error?: unknown; txHash?: unknown };
  const serverError = typeof data?.error === "string" ? data.error : "";
  if (!res.ok) {
    if (res.status === 403 && /premium/i.test(serverError)) {
      throw new FragmentedStoreError("premium-required", serverError);
    }
    throw new FragmentedStoreError("relay-failed", serverError || `Relayer HTTP ${res.status}`);
  }

  const ownerOk = await deps.waitForOwnership(params.lookupIdHash, owner, contractConfig);
  if (!ownerOk) throw new FragmentedStoreError("verify-failed");
  return {
    txHash: typeof data?.txHash === "string" ? data.txHash : null,
    owner
  };
}
