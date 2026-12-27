













import { NextResponse } from "next/server";
import { encodeFunctionData, isAddress } from "viem";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { OWNER_ACTIONS, checkDatedOwnerProof } from "@/lib/ownerProof";
import { hasLegacyPremium, LEGACY_PREMIUM_REQUIRED_ERROR } from "@/lib/legacyPremium";

const LEGACY_ABI = [
{
  name: "registerLegacy",
  type: "function",
  stateMutability: "nonpayable",
  inputs: [
  { name: "envelopeCid", type: "string" },
  { name: "delaySeconds", type: "uint256" },
  { name: "gracePeriodSeconds", type: "uint256" },
  { name: "beneficiaries", type: "address[]" }],

  outputs: []
},
{
  name: "updateBeneficiaries",
  type: "function",
  stateMutability: "nonpayable",
  inputs: [{ name: "newBeneficiaries", type: "address[]" }],
  outputs: []
},
{
  name: "updateDelay",
  type: "function",
  stateMutability: "nonpayable",
  inputs: [
  { name: "newDelaySeconds", type: "uint256" },
  { name: "newGracePeriodSeconds", type: "uint256" }],

  outputs: []
},
{
  name: "updateEnvelopeCid",
  type: "function",
  stateMutability: "nonpayable",
  inputs: [{ name: "newCid", type: "string" }],
  outputs: []
}] as
const;

const ALLOWED_FUNCTIONS = new Set(LEGACY_ABI.map((f) => f.name));

export async function POST(req: Request) {
  const ip = getClientIp(req.headers);
  const rl = await checkRateLimit(ip, { max: 20, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs, "legacy/encode-call");

  try {
    const body = await req.json();
    const {
      functionName,
      args,
      walletAddress,
      ownerAddress,
      signature = "",
      message = "",
    } = body;

    if (!walletAddress || !isAddress(walletAddress)) {
      return NextResponse.json({ error: "Invalid wallet address" }, { status: 400 });
    }
    if (ownerAddress !== undefined && (typeof ownerAddress !== "string" || !isAddress(ownerAddress))) {
      return NextResponse.json({ error: "Invalid owner address" }, { status: 400 });
    }
    if (!signature || !message) {
      return NextResponse.json({ error: "preuve requise" }, { status: 403 });
    }
    const proof = await checkDatedOwnerProof({
      owner: walletAddress,
      signature,
      message,
      allowed: OWNER_ACTIONS.legacyEncode,
    });
    if (!proof.ok) {
      return NextResponse.json({ error: "preuve invalide" }, { status: 403 });
    }
    if (!hasLegacyPremium(walletAddress, ownerAddress)) {
      return NextResponse.json({ error: LEGACY_PREMIUM_REQUIRED_ERROR }, { status: 403 });
    }

    if (!functionName || !ALLOWED_FUNCTIONS.has(functionName)) {
      return NextResponse.json(
        { error: `Invalid function: ${functionName}. Allowed: ${[...ALLOWED_FUNCTIONS].join(", ")}` },
        { status: 400 }
      );
    }

    if (!Array.isArray(args)) {
      return NextResponse.json({ error: "args must be an array" }, { status: 400 });
    }


    const processedArgs = args.map((arg) => {
      if (typeof arg === "number") return BigInt(arg);
      if (typeof arg === "string" && /^\d+$/.test(arg)) return BigInt(arg);
      return arg;
    });

    const calldata = encodeFunctionData({
      abi: LEGACY_ABI,
      functionName: functionName as any,
      args: processedArgs as any
    });

    return NextResponse.json({ calldata });
  } catch (error: any) {
    console.error("[legacy/encode-call] Error:", error);
    return NextResponse.json(
      { error: error.message || "Encoding failed" },
      { status: 400 }
    );
  }
}