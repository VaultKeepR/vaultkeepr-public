import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders } from "@/lib/cors";
import { acceptPairSession } from "../../store";

export const dynamic = "force-dynamic";

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}







export async function POST(
request: NextRequest,
{ params }: {params: Promise<{id: string;}>;})
{
  const { id } = await params;
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`pair-accept:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {receiverPublicKeyHex: string;};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON" },
      { status: 400, headers: corsHeaders(request) }
    );
  }

  const { receiverPublicKeyHex } = body;

  if (
  !receiverPublicKeyHex ||
  typeof receiverPublicKeyHex !== "string" ||
  receiverPublicKeyHex.length !== 130 ||
  !/^[0-9a-f]+$/i.test(receiverPublicKeyHex))
  {
    return NextResponse.json(
      { error: "Invalid receiverPublicKeyHex" },
      { status: 400, headers: corsHeaders(request) }
    );
  }

  const success = acceptPairSession(id, receiverPublicKeyHex);
  if (!success) {
    return NextResponse.json(
      { error: "Session not found, not in send mode, or already accepted" },
      { status: 404, headers: corsHeaders(request) }
    );
  }

  return NextResponse.json({ ok: true }, { headers: corsHeaders(request) });
}