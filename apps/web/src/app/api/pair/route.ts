import { NextRequest, NextResponse } from "next/server";
import { parseAgentMandateRequest, type AgentMandateRequest } from "@vaultkeepr/core";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders } from "@/lib/cors";
import { createPairSession } from "./store";

export const dynamic = "force-dynamic";

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}







export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`pair-create:${ip}`, { max: 5, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {publicKeyHex: string;deviceName?: string;mode?: "receive" | "send";request?: unknown;};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON" },
      { status: 400, headers: corsHeaders(request) }
    );
  }

  const { publicKeyHex, deviceName, mode, request: mandateRequest } = body;


  if (
  !publicKeyHex ||
  typeof publicKeyHex !== "string" ||
  publicKeyHex.length !== 130 ||
  !/^[0-9a-f]+$/i.test(publicKeyHex))
  {
    return NextResponse.json(
      { error: "Invalid publicKeyHex: must be 130 hex characters" },
      { status: 400, headers: corsHeaders(request) }
    );
  }


  // Optional mandate request (additive field): the phone pre-fills its
  // emission screen from it. Validated here so the relay never stores a
  // malformed payload an old phone would choke on; absent means the manual
  // flow, unchanged.
  let mandateRequestValue: AgentMandateRequest | undefined;
  if (mandateRequest !== undefined) {
    if (mode === "send") {
      return NextResponse.json(
        { error: "A mandate request requires a receive session" },
        { status: 400, headers: corsHeaders(request) }
      );
    }
    mandateRequestValue = parseAgentMandateRequest(mandateRequest) ?? undefined;
    if (mandateRequestValue === undefined) {
      return NextResponse.json(
        { error: "Invalid mandate request" },
        { status: 400, headers: corsHeaders(request) }
      );
    }
  }

  const sessionId = crypto.randomUUID();

  const session = createPairSession(
    sessionId,
    publicKeyHex,
    typeof deviceName === "string" ? deviceName.slice(0, 100) : "Unknown",
    mode === "send" ? "send" : "receive",
    mandateRequestValue
  );

  return NextResponse.json(
    {
      sessionId: session.sessionId,
      expiresAt: session.expiresAt
    },
    { headers: corsHeaders(request) }
  );
}