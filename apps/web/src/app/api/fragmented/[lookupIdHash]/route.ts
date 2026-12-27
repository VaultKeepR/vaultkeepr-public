import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getFragmentedStore } from "../store";
import { getCorsHeaders } from "@/lib/cors";


function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function GET(
_request: NextRequest,
{ params }: {params: Promise<{lookupIdHash: string;}>;})
{

  const ip = getClientIp(_request.headers);
  const rl = await checkRateLimit(`fragmented-get:${ip}`, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);
  const { lookupIdHash } = await params;
  const hash = (lookupIdHash || "").trim();

  if (!hash || hash.length !== 64 || !/^[a-f0-9]+$/.test(hash)) {
    return NextResponse.json({ error: "lookupIdHash invalide" }, { status: 400, headers: corsHeaders(_request) });
  }

  const manifest = getFragmentedStore().get(hash);
  if (!manifest) {
    return NextResponse.json({ error: "Manifest introuvable" }, { status: 404, headers: corsHeaders(_request) });
  }

  return NextResponse.json(manifest, { headers: corsHeaders(_request) });
}
