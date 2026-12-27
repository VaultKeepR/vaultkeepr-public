import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders } from "@/lib/cors";
import { JOIN_MAX_BLOB_BYTES, putJoin, takeJoin } from "./store";

const ID_RE = /^[0-9a-f]{64}$/;

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  return { ...getCorsHeaders(request?.headers?.get("origin") ?? null), "Cache-Control": "no-store" };
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

/**
 * Stores a key blob under an ID derived from a 100-bit code. Public by design: the ID is the only handle,
 * it cannot be guessed, and the blob is sealed under a key only the code can derive. No account, no address.
 */
export async function POST(request: NextRequest) {
  const headers = corsHeaders(request);
  const rl = await checkRateLimit(`key-join-post:${getClientIp(request.headers)}`, { max: 20, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "body invalide" }, { status: 400, headers });
  const id = typeof body.id === "string" ? body.id : "";
  if (!ID_RE.test(id)) return NextResponse.json({ error: "id invalide" }, { status: 400, headers });
  const blob = body.blob;
  if (!blob || typeof blob !== "object" || Array.isArray(blob)) {
    return NextResponse.json({ error: "blob invalide" }, { status: 400, headers });
  }
  if (JSON.stringify(blob).length > JOIN_MAX_BLOB_BYTES) {
    return NextResponse.json({ error: "blob trop grand" }, { status: 413, headers });
  }

  const result = putJoin(id, blob);
  if (result === "exists") return NextResponse.json({ error: "id déjà utilisé" }, { status: 409, headers });
  if (result === "full") return NextResponse.json({ error: "capacité atteinte" }, { status: 503, headers });
  return NextResponse.json({ ok: true }, { status: 201, headers });
}

/** Returns the blob once, then forgets it: a second read, or an expired blob, gives 404. */
export async function GET(request: NextRequest) {
  const headers = corsHeaders(request);
  const rl = await checkRateLimit(`key-join-get:${getClientIp(request.headers)}`, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!ID_RE.test(id)) return NextResponse.json({ error: "id invalide" }, { status: 400, headers });
  const blob = takeJoin(id);
  if (!blob) return NextResponse.json({ error: "not_found" }, { status: 404, headers });
  return NextResponse.json({ blob }, { headers });
}
