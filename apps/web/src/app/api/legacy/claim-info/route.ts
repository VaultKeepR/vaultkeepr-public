import { NextRequest, NextResponse } from "next/server";
import { isAddress } from "viem";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const LEGACY_ABI = [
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
  {
    name: "isClaimable",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "legacyOwner", type: "address" }],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    name: "isBeneficiary",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "legacyOwner", type: "address" },
      { name: "candidate", type: "address" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

/**
 * What an heir's page needs to know before it offers to claim: whether this account is a beneficiary of that legacy,
 * whether the delay has elapsed, and which envelope to open. Read-only: nothing is signed or sent from here.
 */
export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`legacy-claim-info:${ip}`, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const owner = (request.nextUrl.searchParams.get("owner") || "").trim();
  const candidate = (request.nextUrl.searchParams.get("address") || "").trim();
  if (!isAddress(owner) || !isAddress(candidate)) {
    return NextResponse.json({ error: "owner et address requis" }, { status: 400 });
  }

  const contractAddress = process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS;
  if (!contractAddress || !isAddress(contractAddress)) {
    return NextResponse.json({ configured: false, active: false }, { status: 200 });
  }

  try {
    const { createPublicClient, http } = await import("viem");
    const { base } = await import("viem/chains");
    const client = createPublicClient({ chain: base, transport: http() });

    const legacy = (await client.readContract({
      address: contractAddress as `0x${string}`,
      abi: LEGACY_ABI,
      functionName: "getLegacy",
      args: [owner as `0x${string}`],
    })) as readonly [string, bigint, bigint, bigint, bigint, boolean, boolean, string, bigint];

    const [envelopeCid, delaySeconds, gracePeriodSeconds, lastHeartbeat, , active, claimed, claimedBy] = legacy;

    if (!active) {
      return NextResponse.json({ configured: true, active: false, claimed, isBeneficiary: false });
    }

    const [isBeneficiary, isClaimable] = await Promise.all([
      client.readContract({
        address: contractAddress as `0x${string}`,
        abi: LEGACY_ABI,
        functionName: "isBeneficiary",
        args: [owner as `0x${string}`, candidate as `0x${string}`],
      }),
      claimed
        ? Promise.resolve(false)
        : client.readContract({
            address: contractAddress as `0x${string}`,
            abi: LEGACY_ABI,
            functionName: "isClaimable",
            args: [owner as `0x${string}`],
          }),
    ]);

    const now = Math.floor(Date.now() / 1000);
    const deadlineEnd = Number(lastHeartbeat) + Number(delaySeconds) + Number(gracePeriodSeconds);

    return NextResponse.json({
      configured: true,
      active: true,
      claimed: Boolean(claimed),
      claimedBy,
      isBeneficiary: Boolean(isBeneficiary),
      isClaimable: Boolean(isClaimable),
      envelopeCid,
      daysRemaining: Math.max(0, Math.ceil((deadlineEnd - now) / 86400)),
    });
  } catch {
    return NextResponse.json({ error: "lecture impossible" }, { status: 502 });
  }
}
