











import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";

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
"pimlico_getTokenQuotes",

"eth_chainId"]
);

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
  const rl = checkRateLimit(rateLimitKey, { max: maxRequests, windowMs: 60_000 });
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterMs);
  }


  if (method === "eth_sendUserOperation" && Array.isArray(params) && params[0]) {
    const userOp = params[0] as Record<string, unknown>;
    const sender = typeof userOp.sender === "string" ? userOp.sender.toLowerCase() : "";
    if (sender) {
      const senderRl = checkRateLimit(`bundler-sender:${sender}`, { max: 10, windowMs: 60_000 });
      if (!senderRl.allowed) {
        return NextResponse.json(
          { jsonrpc: "2.0", error: { code: -32005, message: "Rate limited per account address" }, id: id ?? null },
          { status: 429, headers }
        );
      }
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