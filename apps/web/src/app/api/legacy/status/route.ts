









import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { isAddress } from "viem";

export async function GET(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`legacy-status:${ip}`, {
    max: 30,
    windowMs: 60_000
  });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);


  const { searchParams } = new URL(request.url);
  const owner = searchParams.get("owner");

  if (!owner || !isAddress(owner)) {
    return NextResponse.json(
      { error: "Invalid or missing owner address" },
      { status: 400 }
    );
  }

  try {
    const { createPublicClient, http } = await import("viem");
    const { base } = await import("viem/chains");
    const contractAddress = process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS;
    if (!contractAddress) {
      return NextResponse.json({ active: false, configured: false });
    }

    const LEGACY_ABI = [
    {
      name: "getLegacy", type: "function", stateMutability: "view",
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
      { name: "beneficiaryCount", type: "uint256" }]

    },
    {
      name: "getBeneficiaries", type: "function", stateMutability: "view",
      inputs: [{ name: "legacyOwner", type: "address" }],
      outputs: [{ name: "", type: "address[]" }]
    }] as
    const;

    const client = createPublicClient({ chain: base, transport: http() });
    const addr = contractAddress as `0x${string}`;

    const blockNumber = await client.getBlockNumber({ cacheTime: 0 });
    const result = await client.readContract({
      address: addr, abi: LEGACY_ABI, functionName: "getLegacy",
      args: [owner as `0x${string}`], blockNumber
    });

    const [envelopeCid, delaySeconds, gracePeriodSeconds, lastHeartbeat, registeredAt, active, claimed] = result;
    const cid = typeof envelopeCid === "string" ? envelopeCid : "";

    const observation = { blockNumber: Number(blockNumber), registeredAt: Number(registeredAt) };

    if (!active) {
      return NextResponse.json({ active: false, configured: true, envelopeCid: cid, ...observation });
    }

    const beneficiaries = await client.readContract({
      address: addr, abi: LEGACY_ABI, functionName: "getBeneficiaries",
      args: [owner as `0x${string}`], blockNumber
    });

    const now = Math.floor(Date.now() / 1000);
    const lastHb = Number(lastHeartbeat);
    const delay = Number(delaySeconds);
    const grace = Number(gracePeriodSeconds);
    const deadline = lastHb + delay + grace;
    const delayEnd = lastHb + delay;
    const daysRemaining = Math.ceil((deadline - now) / 86400);

    return NextResponse.json({
      active: true,
      configured: true,
      envelopeCid: cid,
      ...observation,
      claimed: !!claimed,
      beneficiaryCount: (beneficiaries as any[]).length,
      beneficiaryAddresses: (beneficiaries as any[]).map((b: string) => b),
      daysRemaining,
      isExpired: now > delayEnd,
      isInGracePeriod: now > delayEnd && now <= deadline,
      isClaimable: now > deadline,
      lastHeartbeat: lastHb,
      delayDays: Math.floor(delay / 86400),
      gracePeriodDays: Math.floor(grace / 86400)
    });
  } catch {
    console.error("[legacy/status] Erreur de lecture");
    return NextResponse.json(
      { error: "Failed to read legacy status" },
      { status: 500 }
    );
  }
}