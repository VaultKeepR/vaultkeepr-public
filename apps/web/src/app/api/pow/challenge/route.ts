import { NextRequest, NextResponse } from "next/server";
import { createHmac, randomBytes } from "crypto";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders } from "@/lib/cors";
import type { ServerPowChallenge } from "@/lib/pow";
















const POW_CHALLENGE_TTL_MS = 10 * 60 * 1000;
const POW_DIFFICULTY = 5;
function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

function getPowSecret(): string {
  const secret = process.env.POW_HMAC_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error("POW_HMAC_SECRET not configured or too short (min 32 chars)");
  }
  return secret;
}



function signChallenge(token: string, timestamp: number): string {
  const secret = getPowSecret();
  return createHmac("sha256", secret).
  update(`${token}:${timestamp}`).
  digest("hex");
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function GET(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`pow-challenge:${ip}`, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  try {
    const token = randomBytes(16).toString("hex");
    const timestamp = Date.now();
    const hmac = signChallenge(token, timestamp);

    const challenge: ServerPowChallenge = {
      token,
      timestamp,
      difficulty: POW_DIFFICULTY,
      hmac
    };

    return NextResponse.json(challenge, {
      headers: {
        ...corsHeaders(request),
        "Cache-Control": "no-store"
      }
    });
  } catch (e) {
    return NextResponse.json(
      { error: "PoW challenge unavailable" },
      { status: 503, headers: corsHeaders(request) }
    );
  }
}