import { createPublicClient, http, isAddress, type Address } from "viem";
import { base } from "viem/chains";

// Read-only gate for the pre-claim legacy vault reads. The source of truth is the Legacy contract on chain:
// a legacy is released only once claimed, and only to the beneficiary the contract recorded as claimedBy.
// The server never sees a vault key or content here; it only checks public on-chain state.
const LEGACY_CLAIM_GATE_ABI = [
  {
    name: "getLegacy",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "legacyOwner", type: "address" }],
    outputs: [
      { name: "envelopeCid", type: "string" },
      { name: "delaySeconds", type: "uint256" },
      { name: "gracePeriodSeconds", type: "uint256" },
      { name: "lastHeartbeat", type: "uint256" },
      { name: "registeredAt", type: "uint256" },
      { name: "active", type: "bool" },
      { name: "claimed", type: "bool" },
      { name: "claimedBy", type: "address" },
      { name: "beneficiaryCount", type: "uint256" },
    ],
  },
] as const;

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

export interface LegacyClaimState {
  active: boolean;
  claimed: boolean;
  claimedBy: string;
}

function rpcUrl(): string | undefined {
  const url = process.env.CRYPTO_RPC_BASE || process.env.NEXT_PUBLIC_CRYPTO_RPC_BASE || "";
  return url || undefined;
}

function contractAddress(): Address | null {
  const candidate = process.env.LEGACY_CONTRACT_ADDRESS || process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS || "";
  return isAddress(candidate) ? (candidate as Address) : null;
}

/**
 * Reads the on-chain legacy state. Returns null when no contract is configured or the chain could not be read,
 * so callers fail closed instead of serving the vault on an unverifiable claim.
 */
export async function readLegacyClaimState(owner: string): Promise<LegacyClaimState | null> {
  if (!isAddress(owner)) return null;
  const address = contractAddress();
  if (!address) return null;
  try {
    const client = createPublicClient({ chain: base, transport: http(rpcUrl()) });
    const result = (await client.readContract({
      address,
      abi: LEGACY_CLAIM_GATE_ABI,
      functionName: "getLegacy",
      args: [owner as Address],
    })) as readonly [string, bigint, bigint, bigint, bigint, boolean, boolean, string, bigint];
    return {
      active: Boolean(result[5]),
      claimed: Boolean(result[6]),
      claimedBy: String(result[7] ?? ""),
    };
  } catch {
    return null;
  }
}

/** True only when the contract recorded a real claim by this beneficiary (not the zero address). */
export function isClaimedBy(state: LegacyClaimState, beneficiary: string | null): boolean {
  if (!state.active || !state.claimed) return false;
  if (!isAddress(state.claimedBy) || state.claimedBy.toLowerCase() === ZERO_ADDRESS) return false;
  if (beneficiary === null) return true;
  return state.claimedBy.toLowerCase() === beneficiary.toLowerCase();
}
