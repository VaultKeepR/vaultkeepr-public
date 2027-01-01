import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders } from "@/lib/cors";
import { isWalletPremium } from "@/app/api/premium/checkPremium";
import { checkClaimSponsorship, extractUserOperation } from "@/lib/legacyClaimSponsorship";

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
  "eth_chainId",
]);

const PAID_METHODS = new Set([
  "eth_sendUserOperation",
  "eth_estimateUserOperationGas",
  "pm_getPaymasterData",
  "pm_getPaymasterStubData",
]);

const CLAIM_SPONSOR_WINDOW_MS = 10 * 60_000;
const CLAIM_SPONSOR_MAX_PER_WINDOW = 8;
const CLAIM_SPONSOR_DAY_MS = 24 * 60 * 60_000;
const CLAIM_SPONSOR_MAX_PER_DAY = 24;

function extractSender(params: unknown[] | undefined): string | null {
  if (!Array.isArray(params)) return null;
  const first = params[0] as Record<string, unknown> | null | undefined;
  const sender =
    first && typeof first === "object" && typeof first.sender === "string"
      ? first.sender.toLowerCase()
      : "";
  return /^0x[0-9a-f]{40}$/.test(sender) ? sender : null;
}

function corsHeaders(request: NextRequest): Record<string, string> {
  const origin = request.headers.get("origin") ?? null;
  return getCorsHeaders(origin);
}

function rpcError(
  status: number,
  code: number,
  message: string,
  id: number | string | null,
  headers: Record<string, string>
) {
  return NextResponse.json(
    { jsonrpc: "2.0", error: { code, message }, id: id ?? null },
    { status, headers }
  );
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
    return rpcError(400, -32600, "Invalid method", id ?? null, headers);
  }

  if (!ALLOWED_METHODS.has(method)) {
    return rpcError(403, -32601, `Method not allowed: ${method}`, id ?? null, headers);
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
      return rpcError(400, -32602, "A valid sender account is required", id ?? null, headers);
    }

    const senderRl = await checkRateLimit(`bundler-sender:${sender}`, {
      max: 10,
      windowMs: 60_000,
    });
    if (!senderRl.allowed) {
      return rpcError(429, -32005, "Rate limited per account address", id ?? null, headers);
    }

    const premium = isWalletPremium(sender);
    if (!premium) {
      const userOp = extractUserOperation(params);
      const sponsorship = userOp
        ? await checkClaimSponsorship(userOp)
        : { allowed: false as const };
      if (!sponsorship.allowed) {
        return rpcError(
          403,
          -32001,
          "Paid account or claimable legacy beneficiary required",
          id ?? null,
          headers
        );
      }

      const claimWindow = await checkRateLimit(`bundler-claim-window:${sender}`, {
        max: CLAIM_SPONSOR_MAX_PER_WINDOW,
        windowMs: CLAIM_SPONSOR_WINDOW_MS,
      });
      if (!claimWindow.allowed) {
        return rpcError(429, -32005, "Claim sponsorship quota exceeded", id ?? null, headers);
      }
      const claimDay = await checkRateLimit(`bundler-claim-day:${sender}`, {
        max: CLAIM_SPONSOR_MAX_PER_DAY,
        windowMs: CLAIM_SPONSOR_DAY_MS,
      });
      if (!claimDay.allowed) {
        return rpcError(429, -32005, "Claim sponsorship quota exceeded", id ?? null, headers);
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
        id: id ?? 1,
      }),
    });

    const responseBody = await upstream.text();

    return new NextResponse(responseBody, {
      status: upstream.status,
      headers: {
        ...headers,
        "Content-Type": "application/json",
      },
    });
  } catch (err) {
    console.error("[relay/bundler] upstream error:", err instanceof Error ? err.message : err);
    return rpcError(502, -32000, "Upstream bundler error", id ?? null, headers);
  }
}
