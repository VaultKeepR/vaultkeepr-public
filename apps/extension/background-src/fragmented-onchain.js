import { getFragmentDomain, signStoreFragmentMetaWithSigner } from "@vaultkeepr/core";
import {
  getFragmentNonceFromChain,
  isContractConfigured,
  waitForFragmentOwnership
} from "@vaultkeepr/recovery";

export class FragmentedStoreError extends Error {
  constructor(code, message) {
    super(message ?? code);
    this.name = "FragmentedStoreError";
    this.code = code;
  }
}

const LOOKUP_ID_RE = /^[0-9a-f]{64}$/;
const MAX_PAYLOAD_CHARS = 65536;
const FRAGMENT_CHAIN_ID = 8453;

function encryptedPayloadHex(payload) {
  if (payload.startsWith("0x")) return payload;
  const bytes = new TextEncoder().encode(payload);
  let hex = "0x";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex;
}

export async function storeFragmentedMetaOnChain(params, overrides = {}) {
  const lookupIdHash = String(params.lookupIdHash || "").trim().toLowerCase();
  const smartcontractPayload = typeof params.smartcontractPayload === "string" ? params.smartcontractPayload : "";
  if (
    !LOOKUP_ID_RE.test(lookupIdHash) ||
    !smartcontractPayload ||
    smartcontractPayload.length > MAX_PAYLOAD_CHARS
  ) {
    throw new FragmentedStoreError("invalid-request");
  }
  const deps = {
    getSigner: overrides.getSigner ?? (async () => null),
    getNonce: overrides.getNonce ?? getFragmentNonceFromChain,
    signMeta: overrides.signMeta ?? signStoreFragmentMetaWithSigner,
    waitForOwnership: overrides.waitForOwnership ?? waitForFragmentOwnership,
    fetch: overrides.fetch ?? ((input, init) => fetch(input, init))
  };
  const contractConfig = { contractAddress: String(params.contractAddress || "").trim() };
  if (!isContractConfigured(contractConfig)) throw new FragmentedStoreError("not-configured");

  const signer = await deps.getSigner();
  if (!signer || typeof signer !== "object" || !signer.address || typeof signer.signTypedData !== "function") {
    throw new FragmentedStoreError("missing-signer");
  }

  const chainId = params.chainId ?? FRAGMENT_CHAIN_ID;
  const nonce = await deps.getNonce(lookupIdHash, contractConfig);
  if (nonce === null || nonce === undefined) throw new FragmentedStoreError("nonce-unavailable");

  const encryptedPrefix = encryptedPayloadHex(smartcontractPayload);
  const domain = getFragmentDomain({ chainId, verifyingContract: contractConfig.contractAddress });
  const { signature, owner } = await deps.signMeta(
    signer,
    lookupIdHash,
    encryptedPrefix,
    nonce,
    domain
  );

  const apiBase = String(params.apiBase || "").replace(/\/+$/, "");
  if (!apiBase) throw new FragmentedStoreError("relay-failed");
  const res = await deps.fetch(`${apiBase}/api/fragmented/relay`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      lookupIdHash,
      encryptedPayload: encryptedPrefix,
      owner,
      nonce: nonce.toString(),
      signature,
      chainId
    })
  });
  const data = await res.json().catch(() => ({}));
  const serverError = typeof data?.error === "string" ? data.error : "";
  if (!res.ok) {
    if (res.status === 403 && /premium/i.test(serverError)) {
      throw new FragmentedStoreError("premium-required", serverError);
    }
    throw new FragmentedStoreError("relay-failed", serverError || `Relayer HTTP ${res.status}`);
  }

  const ownerOk = await deps.waitForOwnership(lookupIdHash, owner, contractConfig);
  if (!ownerOk) throw new FragmentedStoreError("verify-failed");
  return {
    txHash: typeof data?.txHash === "string" ? data.txHash : null,
    owner
  };
}

export async function fragmentedStoreOnChain(message, deps) {
  const lookupIdHash = typeof message?.lookupIdHash === "string"
    ? message.lookupIdHash.trim().toLowerCase()
    : "";
  const smartcontractPayload = typeof message?.smartcontractPayload === "string"
    ? message.smartcontractPayload
    : "";
  if (
    !LOOKUP_ID_RE.test(lookupIdHash) ||
    !smartcontractPayload ||
    smartcontractPayload.length > MAX_PAYLOAD_CHARS
  ) {
    return { ok: false, error: "invalid-request" };
  }
  try {
    const secretKey = await deps.getSecretKey();
    if (!secretKey) throw new FragmentedStoreError("missing-signer");
    const signer = await deps.signerFromKey(secretKey);
    if (!signer || typeof signer !== "object" || typeof signer.signTypedData !== "function") {
      throw new FragmentedStoreError("missing-signer");
    }
    const rawContract = await deps.getContractAddress();
    const contractAddress = typeof rawContract === "string" ? rawContract.trim() : "";
    if (!isContractConfigured({ contractAddress })) throw new FragmentedStoreError("not-configured");
    const rawApiBase = await deps.getApiBase();
    const apiBase = typeof rawApiBase === "string" ? rawApiBase.replace(/\/+$/, "") : "";
    if (!apiBase) throw new FragmentedStoreError("relay-failed");

    const { txHash } = await storeFragmentedMetaOnChain({
      lookupIdHash,
      smartcontractPayload,
      contractAddress,
      apiBase
    }, {
      getSigner: async () => signer,
      getNonce: deps.getNonce ?? getFragmentNonceFromChain,
      signMeta: deps.signMeta ?? signStoreFragmentMetaWithSigner,
      waitForOwnership: deps.waitForOwnership ?? waitForFragmentOwnership,
      fetch: deps.fetch ?? ((input, init) => fetch(input, init))
    });
    return { ok: true, txHash: typeof txHash === "string" ? txHash : null };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof FragmentedStoreError ? e.code : "failed"
    };
  }
}
