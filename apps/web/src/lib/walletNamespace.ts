/**
 * Smart Account (SA) namespace for vault pointers.
 *
 * A pointer lives in the "legacy" namespace (EOA address, historical key) or in the "sa"
 * namespace (Smart Account address, keyed with VAULT_CID_LOOKUP_KEY).
 *
 * A request for a Smart Account is authenticated by its owner EOA: the delegation must be
 * signed by the EOA, and the requested wallet must be the SA computed on the server from
 * that EOA. The SA is never taken from the request. Every failure is closed: without the
 * server secret, the "sa" namespace is refused.
 */
import { recoverMessageAddress } from "viem";
// Server-safe entry: the package root also exports React hooks (useIdentity), which the Next server build refuses.
import { computeSmartAccountAddress } from "@vaultkeepr/smart-account/kernel";
import { autosaveDelegationVerifyMessages } from "./walletDelegationMessages";
import { isPasskeyFormatSignature } from "./passkeyAuth";

type OwnerAccount = Parameters<typeof computeSmartAccountAddress>[0];

const SA_CACHE_MAX = 10_000;
const saCache = new Map<string, string>();

/** Carries only an address: enough to compute the counterfactual account. Every signing method throws. */
function addressOnlyOwner(address: string): OwnerAccount {
  const refuse = () => {
    throw new Error("address-only owner cannot sign");
  };
  return {
    address,
    type: "local",
    publicKey: "0x",
    source: "address-only",
    signMessage: refuse,
    signTypedData: refuse,
    signTransaction: refuse,
  } as unknown as OwnerAccount;
}

/** Smart Account of an EOA. The mapping is deterministic, so it is cached. */
export async function smartAccountOf(ownerEoa: string): Promise<string> {
  const key = ownerEoa.trim().toLowerCase();
  const hit = saCache.get(key);
  if (hit) return hit;
  const sa = (await computeSmartAccountAddress(addressOnlyOwner(key))).toLowerCase();
  if (saCache.size >= SA_CACHE_MAX) saCache.clear();
  saCache.set(key, sa);
  return sa;
}

function saSecretConfigured(): boolean {
  return (process.env.VAULT_CID_LOOKUP_KEY || "").length >= 32;
}

/**
 * True when the delegation is signed by the EOA that owns `wallet`, and `wallet` is that
 * owner's Smart Account. Passkey-based delegations are not Smart Account proofs.
 */
export async function isOwnedSmartAccount(opts: {
  wallet: string;
  delegationSignature: string;
  sessionId: string;
  expiryTimestamp: number;
  authType?: string;
}): Promise<boolean> {
  if (!saSecretConfigured()) return false;
  if (opts.authType === "passkey-ecdsa") return false;
  if (Date.now() >= opts.expiryTimestamp * 1000) return false;
  const signature = opts.delegationSignature.trim();
  if (!signature || isPasskeyFormatSignature(signature)) return false;
  const wanted = opts.wallet.trim().toLowerCase();
  for (const message of autosaveDelegationVerifyMessages(opts.sessionId, opts.expiryTimestamp)) {
    let signer: string;
    try {
      signer = (await recoverMessageAddress({ message, signature: signature as `0x${string}` })).toLowerCase();
    } catch {
      continue;
    }
    if (signer === wanted) return false; // a plain EOA belongs to the legacy path
    try {
      if ((await smartAccountOf(signer)) === wanted) return true;
    } catch {
      return false; // RPC unavailable: fail closed
    }
  }
  return false;
}
