import { NextRequest, NextResponse } from "next/server";
import { createWalletClient, createPublicClient, http, Address, Hash } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base, baseSepolia } from "viem/chains";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";
import { FRAGMENT_RELAY_ABI } from "@/lib/fragmentContractAbi";
import { isInvalidNonceRevert } from "@/lib/fragmentRelayError";
import { isAnyWalletPremium } from "@/app/api/premium/checkPremium";

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

const MAX_UINT256 = (BigInt(1) << BigInt(256)) - BigInt(1);

// Decimal digits only, uint256 bounds. Rejects empty, whitespace-padded, hex,
// signed, float, exponential, non-string and overflowing values; the caller
// maps null to a 400 before any relayer or chain interaction.
function parseFragmentNonce(raw: unknown): bigint | null {
  if (typeof raw !== "string") return null;
  if (!/^(0|[1-9][0-9]*)$/.test(raw)) return null;
  if (raw.length > 78) return null;
  const value = BigInt(raw);
  return value <= MAX_UINT256 ? value : null;
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`fragmented-relay:${ip}`, { max: 5, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {
    lookupIdHash?: string;
    encryptedPayload?: string;
    owner?: string;
    nonce?: string;
    signature?: string;
    chainId?: number;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400, headers: corsHeaders(request) });
  }

  const lookupIdHash = body.lookupIdHash;
  const encryptedPayload = body.encryptedPayload;
  const owner = normalizeAndValidateAddress(body.owner || "");
  const signature = body.signature;
  const chainId = body.chainId || 8453;

  if (!lookupIdHash || !encryptedPayload || !owner || !signature || body.nonce === undefined) {
    return NextResponse.json({ error: "Missing required parameters" }, { status: 400, headers: corsHeaders(request) });
  }

  const nonce = parseFragmentNonce(body.nonce);
  if (nonce === null) {
    return NextResponse.json({ error: "Invalid nonce" }, { status: 400, headers: corsHeaders(request) });
  }
  if (!isAnyWalletPremium(owner)) {
    return NextResponse.json({ error: "Premium requis pour le Shamir." }, { status: 403, headers: corsHeaders(request) });
  }

  // Clients send lookupIdHash unprefixed (64 hex chars, app convention);
  // viem needs the 0x prefix to encode the bytes32 argument.
  const lookupIdHashHex = lookupIdHash.startsWith("0x") ? lookupIdHash : `0x${lookupIdHash}`;

  const relayerKey = process.env.RELAYER_PRIVATE_KEY;
  if (!relayerKey) {

    return NextResponse.json({ error: "Relayer explicitly disabled on this environment." }, { status: 501, headers: corsHeaders(request) });
  }

  const chain = chainId === 84532 ? baseSepolia : base;

  const CONTRACT_ADDRESS_BASE = process.env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_BASE || "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E";
  const CONTRACT_ADDRESS_SEPOLIA = process.env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_SEPOLIA || "0x98A99B7a12C597D9B42c67bc2B262df3e226065e";

  let targetAddress = chainId === 84532 ? CONTRACT_ADDRESS_SEPOLIA : CONTRACT_ADDRESS_BASE;
  if (process.env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS) {
    targetAddress = process.env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS;
  }

  try {
    const account = privateKeyToAccount(relayerKey.startsWith("0x") ? relayerKey as Hash : `0x${relayerKey}`);
    const client = createWalletClient({
      account: account as any,
      chain,
      transport: http()
    });

    if ((encryptedPayload.length - 2) / 2 > 1024) {
      throw new Error("Payload exceeds size limit of 1024 bytes");
    }

    const { request: txReq } = await createPublicClient({ chain, transport: http() }).simulateContract({
      address: targetAddress as Address,
      abi: FRAGMENT_RELAY_ABI,
      functionName: "storeFragmentMeta",
      args: [
      lookupIdHashHex as Hash,
      encryptedPayload as Hash,
      owner as Address,
      nonce,
      signature as Hash],

      account: account as any
    });

    const txHash = await client.writeContract(txReq as any);

    return NextResponse.json({ success: true, txHash }, { headers: corsHeaders(request) });
  } catch (error: any) {
    if (isInvalidNonceRevert(error)) {
      // Stale signed nonce: client must re-read fragmentNonce and re-sign.
      // Fixed message, no error details leaked.
      return NextResponse.json({ error: "Stale fragment nonce" }, { status: 409, headers: corsHeaders(request) });
    }
    console.error("Relayer transaction error:", error);
    return NextResponse.json(
      { error: "Relayer transaction failed: " + (error.shortMessage || error.message || String(error)) },
      { status: 500, headers: corsHeaders(request) }
    );
  }
}