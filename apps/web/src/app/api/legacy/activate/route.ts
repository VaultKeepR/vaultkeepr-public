

















import { NextResponse } from "next/server";
import { isAddress } from "viem";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";

export async function POST(req: Request) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(ip, { max: 5, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs, "legacy/activate");

  try {
    const body = await req.json();
    const {
      ownerAddress,
      delayDays = 90,
      graceDays = 7,
      beneficiaryAddresses = [],
      envelopeCid = ""
    } = body;

    if (!ownerAddress || !isAddress(ownerAddress)) {
      return NextResponse.json({ error: "Invalid owner address" }, { status: 400 });
    }


    if (delayDays < 30 || delayDays > 730) {
      return NextResponse.json({ error: "Delay must be 30-730 days" }, { status: 400 });
    }
    if (graceDays < 3 || graceDays > 30) {
      return NextResponse.json({ error: "Grace period must be 3-30 days" }, { status: 400 });
    }


    for (const addr of beneficiaryAddresses) {
      if (!isAddress(addr)) {
        return NextResponse.json({ error: `Invalid beneficiary address: ${addr}` }, { status: 400 });
      }
    }

    const delaySeconds = delayDays * 86400;
    const gracePeriodSeconds = graceDays * 86400;





    return NextResponse.json({
      ok: true,
      calldata: {
        functionName: "registerLegacy",
        args: {
          envelopeCid: envelopeCid || "",
          delaySeconds,
          gracePeriodSeconds,
          beneficiaries: beneficiaryAddresses
        }
      },
      contractAddress: process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS || "",
      message: "Use this calldata with your Smart Account to register on-chain."
    });
  } catch (error: any) {
    console.error("[legacy/activate] Error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}