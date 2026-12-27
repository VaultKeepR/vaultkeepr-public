import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders } from "@/lib/cors";
import { consumePairSession, getPairSession } from "../../store";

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
  const ip = getClientIp(request.headers);

  const rl = await checkRateLimit(`pair-poll:${ip}`, { max: 120, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const session = getPairSession(id);
  if (!session) {
    return NextResponse.json(
      { error: "Session not found or expired" },
      { status: 404, headers: corsHeaders(request) }
    );
  }

  if (session.consumed) {
    return NextResponse.json(
      { error: "Already consumed" },
      { status: 410, headers: corsHeaders(request) }
    );
  }

  if (!session.completed) {
    return NextResponse.json(
      {
        completed: false,
        expiresAt: session.expiresAt,
        mode: session.mode,
        receiverPublicKeyHex: session.receiverPublicKeyHex ?? null
      },
      { headers: corsHeaders(request) }
    );
  }


  const consumed = consumePairSession(id);
  if (!consumed) {
    return NextResponse.json(
      { error: "Session already consumed" },
      { status: 410, headers: corsHeaders(request) }
    );
  }

  return NextResponse.json(
    {
      completed: true,
      sourcePublicKeyHex: consumed.sourcePublicKeyHex,
      encryptedPayload: consumed.encryptedPayload
    },
    { headers: corsHeaders(request) }
  );
}