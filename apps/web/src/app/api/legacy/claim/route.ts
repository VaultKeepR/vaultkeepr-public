














import { NextResponse } from "next/server";
import { isAddress, encodeFunctionData } from "viem";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";

const LEGACY_ABI = [
{
  name: "claimLegacy",
  type: "function",
  stateMutability: "nonpayable",
  inputs: [{ name: "legacyOwner", type: "address" }],
  outputs: []
},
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
  { name: "beneficiaryCount", type: "uint256" }]

},
{
  name: "isClaimable",
  type: "function",
  stateMutability: "view",
  inputs: [{ name: "legacyOwner", type: "address" }],
  outputs: [{ name: "", type: "bool" }]
},
{
  name: "isBeneficiary",
  type: "function",
  stateMutability: "view",
  inputs: [
  { name: "legacyOwner", type: "address" },
  { name: "candidate", type: "address" }],

  outputs: [{ name: "", type: "bool" }]
}] as
const;

export async function POST(req: Request) {
  const ip = getClientIp(req.headers);
  const rl = await checkRateLimit(ip, { max: 5, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs, "legacy/claim");

  try {
    const body = await req.json();
    const { beneficiaryAddress, ownerAddress, locale = "en" } = body;
    const isFr = locale === "fr";

    if (!beneficiaryAddress || !isAddress(beneficiaryAddress)) {
      return NextResponse.json({ error: "Invalid beneficiary address" }, { status: 400 });
    }
    if (!ownerAddress || !isAddress(ownerAddress)) {
      return NextResponse.json({ error: "Invalid owner address" }, { status: 400 });
    }

    const contractAddress = process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS;
    if (!contractAddress) {
      return NextResponse.json({ error: "Contract not configured" }, { status: 500 });
    }


    const { createPublicClient, http } = await import("viem");
    const { base } = await import("viem/chains");
    const client = createPublicClient({ chain: base, transport: http() });


    const claimable = await client.readContract({
      address: contractAddress as `0x${string}`,
      abi: LEGACY_ABI,
      functionName: "isClaimable",
      args: [ownerAddress as `0x${string}`]
    });

    if (!claimable) {
      return NextResponse.json({
        error: isFr ?
        "Cet héritage n'est pas encore claimable. Le délai d'inactivité n'est pas écoulé." :
        "This legacy is not yet claimable. The inactivity delay has not elapsed."
      }, { status: 403 });
    }


    const isBenef = await client.readContract({
      address: contractAddress as `0x${string}`,
      abi: LEGACY_ABI,
      functionName: "isBeneficiary",
      args: [ownerAddress as `0x${string}`, beneficiaryAddress as `0x${string}`]
    });

    if (!isBenef) {
      return NextResponse.json({
        error: isFr ?
        "Vous n'êtes pas enregistré(e) comme bénéficiaire de cet héritage." :
        "You are not registered as a beneficiary of this legacy."
      }, { status: 403 });
    }


    const legacy = await client.readContract({
      address: contractAddress as `0x${string}`,
      abi: LEGACY_ABI,
      functionName: "getLegacy",
      args: [ownerAddress as `0x${string}`]
    });

    const [envelopeCid,,,,,, claimed] = legacy;

    if (claimed) {
      return NextResponse.json({
        error: isFr ?
        "Cet héritage a déjà été réclamé." :
        "This legacy has already been claimed."
      }, { status: 409 });
    }


    const calldata = encodeFunctionData({
      abi: LEGACY_ABI,
      functionName: "claimLegacy",
      args: [ownerAddress as `0x${string}`]
    });

    return NextResponse.json({
      ok: true,
      envelopeCid,
      calldata,
      contractAddress,
      message: isFr ?
      "Héritage prêt à être réclamé. Envoyez la transaction depuis votre propre adresse." :
      "Legacy ready to be claimed. Send the transaction from your own address."
    });
  } catch {
    console.error("[legacy/claim] Error");
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}