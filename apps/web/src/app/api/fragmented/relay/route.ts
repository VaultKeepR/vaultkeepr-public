import { NextRequest, NextResponse } from "next/server";
import { createWalletClient, createPublicClient, http, Address, Hash } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base, baseSepolia } from "viem/chains";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

const ABI = [
{
  type: "function",
  name: "storeFragmentMeta",
  inputs: [
  { name: "lookupIdHash", type: "bytes32" },
  { name: "encryptedPayload", type: "bytes" },
  { name: "owner", type: "address" },
  { name: "signature", type: "bytes" }],

  outputs: []
}] as
const;

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`fragmented-relay:${ip}`, { max: 5, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {
    lookupIdHash?: string;
    encryptedPayload?: string;
    owner?: string;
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

  if (!lookupIdHash || !encryptedPayload || !owner || !signature) {
    return NextResponse.json({ error: "Missing required parameters" }, { status: 400, headers: corsHeaders(request) });
  }

  const relayerKey = process.env.RELAYER_PRIVATE_KEY;
  if (!relayerKey) {

    return NextResponse.json({ error: "Relayer explicitly disabled on this environment." }, { status: 501, headers: corsHeaders(request) });
  }

  const chain = chainId === 84532 ? baseSepolia : base;

  const CONTRACT_ADDRESS_BASE = process.env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_BASE || "0x5A8E021F38DC302ba727ED9B9355E69C114972e3";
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
      abi: ABI,
      functionName: "storeFragmentMeta",
      args: [
      lookupIdHash as Hash,
      encryptedPayload as Hash,
      owner as Address,
      signature as Hash],

      account: account as any
    });

    const txHash = await client.writeContract(txReq as any);

    return NextResponse.json({ success: true, txHash }, { headers: corsHeaders(request) });
  } catch (error: any) {
    console.error("Relayer transaction error:", error);
    return NextResponse.json(
      { error: "Relayer transaction failed: " + (error.shortMessage || error.message || String(error)) },
      { status: 500, headers: corsHeaders(request) }
    );
  }
}