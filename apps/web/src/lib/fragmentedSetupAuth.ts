import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import { verifyAAAuth } from "../../../../packages/smart-account/src/deriveIdentity";

const AA_CACHE_CAP = 500;
const aaOwnerCache = new Map<string, string>();

export function isAAAuthRequired(): boolean {
  return process.env.VK_REQUIRE_AA_AUTH === "1";
}

export const AA_GATE_EXEMPT_PATHS = ["delegation"] as const;

export type FragmentedAuthPath = (typeof AA_GATE_EXEMPT_PATHS)[number] | "signature" | "none";

export interface FragmentedSetupAuthBody {
  delegationSignature?: string;
  sessionId?: string;
  expiryTimestamp?: number;
  signature?: string;
}

export function resolveFragmentedAuthPath(body: FragmentedSetupAuthBody): FragmentedAuthPath {
  if (
    (body.delegationSignature || "").trim() &&
    (body.sessionId || "").trim() &&
    Number(body.expiryTimestamp) > 0
  ) {
    return "delegation";
  }
  return (body.signature || "").trim() ? "signature" : "none";
}

export function isAAGateApplicable(body: FragmentedSetupAuthBody): boolean {
  return !(AA_GATE_EXEMPT_PATHS as readonly string[]).includes(resolveFragmentedAuthPath(body));
}

export async function verifyAAOwnerSignature(params: {
  message: string;
  signature: string;
  ownerAddress: string;
  claimedAA: string;
}): Promise<boolean> {
  const owner = params.ownerAddress.toLowerCase();
  const claimed = params.claimedAA.toLowerCase();
  const cached = aaOwnerCache.get(owner);
  if (cached) {
    if (cached !== claimed) return false;
    try {
      const pubClient = createPublicClient({ chain: base, transport: http() });
      return await pubClient.verifyMessage({
        address: params.ownerAddress as `0x${string}`,
        message: params.message,
        signature: params.signature as `0x${string}`
      });
    } catch { return false; }
  }
  try {
    const result = await verifyAAAuth({
      signature: params.signature,
      message: params.message,
      claimedOwner: params.ownerAddress as `0x${string}`,
      claimedAA: params.claimedAA as `0x${string}`,
      timestamp: Date.now()
    });
    if (!result.ok) return false;
    if (!aaOwnerCache.has(owner) && aaOwnerCache.size >= AA_CACHE_CAP) {
      const oldest = aaOwnerCache.keys().next().value;
      if (oldest !== undefined) aaOwnerCache.delete(oldest);
    }
    aaOwnerCache.set(owner, result.aaAddress.toLowerCase());
    return true;
  } catch { return false; }
}
