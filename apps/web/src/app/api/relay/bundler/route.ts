











import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";
import { createPublicClient, http, isAddress, type Address } from "viem";
import { base } from "viem/chains";
import { isWalletPremium } from "@/app/api/premium/checkPremium";

export const dynamic = "force-dynamic";
export const revalidate = 0;


const TARGET_CHAIN_ID = 8453;



const ALLOWED_METHODS = new Set([

"eth_sendUserOperation",
"eth_estimateUserOperationGas",
"eth_getUserOperationByHash",
"eth_getUserOperationReceipt",
"eth_supportedEntryPoints",

"pm_getPaymasterData",
"pm_getPaymasterStubData",

"pimlico_getUserOperationGasPrice",

"eth_chainId"]
);

const PAID_METHODS = new Set([
  "eth_sendUserOperation",
  "eth_estimateUserOperationGas",
  "pm_getPaymasterData",
  "pm_getPaymasterStubData",
]);

const legacyActiveCache = new Map<string, { active: boolean; checkedAt: number }>();
const LEGACY_ABI = [{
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
    { name: "beneficiaryCount", type: "uint256" }
  ]
}] as const;

async function hasActiveLegacy(wallet: string): Promise<boolean> {
  const contractAddress = process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS;
  if (!contractAddress || !isAddress(contractAddress)) return false;
  const key = wallet.toLowerCase();
  const cached = legacyActiveCache.get(key);
  if (cached && Date.now() - cached.checkedAt < 60_000) return cached.active;
  try {
    const result = await createPublicClient({ chain: base, transport: http() }).readContract({
      address: contractAddress as Address,
      abi: LEGACY_ABI,
      functionName: "getLegacy",
      args: [wallet as Address]
    });
    const active = Boolean(result[5]);
    legacyActiveCache.set(key, { active, checkedAt: Date.now() });
    return active;
  } catch {
    return false;
  }
}

function extractSender(params: unknown[] | undefined): string | null {
  if (!Array.isArray(params)) return null;
  const first = params[0] as Record<string, unknown> | null | undefined;
  const sender = first && typeof first === "object" && typeof first.sender === "string"
    ? first.sender.toLowerCase()
    : "";
  return /^0x[0-9a-f]{40}$/.test(sender) ? sender : null;
}

function corsHeaders(request: NextRequest): Record<string, string> {
  const origin = request.headers.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: NextRequest) {
  const headers = corsHeaders(request);


  const apiKey = process.env.PIMLICO_API_KEY || "";
  if (!apiKey) {
    console.error("[relay/bundler] PIMLICO_API_KEY not configured");
    return NextResponse.json(
      { jsonrpc: "2.0", error: { code: -32000, message: "Bundler proxy not configured" }, id: null },
      { status: 503, headers }
    );
  }


  let body: {
    jsonrpc?: string;
    method?: string;
    params?: unknown[];
    id?: number | string | null;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { jsonrpc: "2.0", error: { code: -32700, message: "Parse error" }, id: null },
      { status: 400, headers }
    );
  }

  const { method, params, id } = body;
  if (!method || typeof method !== "string") {
    return NextResponse.json(
      { jsonrpc: "2.0", error: { code: -32600, message: "Invalid method" }, id: id ?? null },
      { status: 400, headers }
    );
  }


  if (!ALLOWED_METHODS.has(method)) {
    return NextResponse.json(
      { jsonrpc: "2.0", error: { code: -32601, message: `Method not allowed: ${method}` }, id: id ?? null },
      { status: 403, headers }
    );
  }


  const ip = getClientIp(request.headers);
  const isWrite = method === "eth_sendUserOperation";
  const rateLimitKey = isWrite ? `bundler-write:${ip}` : `bundler-read:${ip}`;
  const maxRequests = isWrite ? 10 : 30;
  const rl = await checkRateLimit(rateLimitKey, { max: maxRequests, windowMs: 60_000 });
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterMs);
  }

  if (PAID_METHODS.has(method)) {
    const sender = extractSender(params);
    if (!sender) {
      return NextResponse.json(
        { jsonrpc: "2.0", error: { code: -32602, message: "A valid sender account is required" }, id: id ?? null },
        { status: 400, headers }
      );
    }
    if (!isWalletPremium(sender) && !(await hasActiveLegacy(sender))) {
      return NextResponse.json(
        { jsonrpc: "2.0", error: { code: -32001, message: "Paid account or active legacy required" }, id: id ?? null },
        { status: 403, headers }
      );
    }
    const senderRl = await checkRateLimit(`bundler-sender:${sender}`, { max: 10, windowMs: 60_000 });
    if (!senderRl.allowed) {
      return NextResponse.json(
        { jsonrpc: "2.0", error: { code: -32005, message: "Rate limited per account address" }, id: id ?? null },
        { status: 429, headers }
      );
    }
  }


  const pimlicoUrl = `https://api.pimlico.io/v2/${TARGET_CHAIN_ID}/rpc?apikey=${apiKey}`;

  try {
    const upstream = await fetch(pimlicoUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method,
        params: params ?? [],
        id: id ?? 1
      })
    });

    const responseBody = await upstream.text();


    return new NextResponse(responseBody, {
      status: upstream.status,
      headers: {
        ...headers,
        "Content-Type": "application/json"
      }
    });
  } catch (err) {
    console.error("[relay/bundler] upstream error:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { jsonrpc: "2.0", error: { code: -32000, message: "Upstream bundler error" }, id: id ?? null },
      { status: 502, headers }
    );
  }
}