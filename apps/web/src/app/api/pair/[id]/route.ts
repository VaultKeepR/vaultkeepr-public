import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders } from "@/lib/cors";
import { getPairSession, completePairSession, deletePairSession } from "../store";

export const dynamic = "force-dynamic";

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}






export async function GET(
request: NextRequest,
{ params }: {params: Promise<{id: string;}>;})
{
  const { id } = await params;
  const session = getPairSession(id);
  if (!session) {
    return NextResponse.json(
      { error: "Session not found or expired" },
      { status: 404, headers: corsHeaders(request) }
    );
  }

  return NextResponse.json(
    {
      targetPublicKeyHex: session.targetPublicKeyHex,
      targetDeviceName: session.targetDeviceName,
      mode: session.mode,
      receiverPublicKeyHex: session.receiverPublicKeyHex ?? null,
      expiresAt: session.expiresAt,
      completed: session.completed,
      // Additive: absent/null for every existing session shape. Old clients
      // ignore the field, new ones pre-fill the mandate screen from it.
      request: session.request ?? null
    },
    { headers: corsHeaders(request) }
  );
}







export async function POST(
request: NextRequest,
{ params }: {params: Promise<{id: string;}>;})
{
  const { id } = await params;
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`pair-complete:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {sourcePublicKeyHex: string;encryptedPayload: string;};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON" },
      { status: 400, headers: corsHeaders(request) }
    );
  }

  const { sourcePublicKeyHex, encryptedPayload } = body;


  if (
  !sourcePublicKeyHex ||
  typeof sourcePublicKeyHex !== "string" ||
  sourcePublicKeyHex.length !== 130 ||
  !/^[0-9a-f]+$/i.test(sourcePublicKeyHex))
  {
    return NextResponse.json(
      { error: "Invalid sourcePublicKeyHex" },
      { status: 400, headers: corsHeaders(request) }
    );
  }

  if (!encryptedPayload || typeof encryptedPayload !== "string") {
    return NextResponse.json(
      { error: "Missing encryptedPayload" },
      { status: 400, headers: corsHeaders(request) }
    );
  }

  const success = completePairSession(id, sourcePublicKeyHex, encryptedPayload);
  if (!success) {
    return NextResponse.json(
      { error: "Session not found, expired, or already completed" },
      { status: 404, headers: corsHeaders(request) }
    );
  }

  return NextResponse.json({ ok: true }, { headers: corsHeaders(request) });
}




export async function DELETE(
request: NextRequest,
{ params }: {params: Promise<{id: string;}>;})
{
  const { id } = await params;
  deletePairSession(id);
  return NextResponse.json({ ok: true }, { headers: corsHeaders(request) });
}