import { NextRequest, NextResponse } from "next/server";
import { hashLegacyLatestKey, isLegacyLatestKey } from "@vaultkeepr/legacy";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders } from "@/lib/cors";
import { beneficiaryForLookupKeyHash, getEnvelope } from "../envelope/store";
import { isClaimedBy, readLegacyClaimState } from "@/lib/legacyClaimGate";
import { getLegacyLatest } from "./store";

export const dynamic = "force-dynamic";

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

/**
 * Resolves the latest synced vault CID for one heir. The lookup key is derived one-way from the claim secret by
 * the heir's own device; a caller without the link cannot compute it. Nothing about the vault content is read or
 * returned here, and the key itself is never logged. The CID is released only when the Legacy contract records
 * a claim by the beneficiary that key belongs to, so no link holder can locate the vault before the claim.
 */
export async function POST(request: NextRequest) {
  const headers = corsHeaders(request);
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`legacy-latest-read:${ip}`, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: { key?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body JSON invalide" }, { status: 400, headers });
  }
  const key = typeof body.key === "string" ? body.key.trim().toLowerCase() : "";
  if (!isLegacyLatestKey(key)) {
    return NextResponse.json({ error: "cle invalide" }, { status: 400, headers });
  }
  const keyHash = hashLegacyLatestKey(key);
  const entry = getLegacyLatest(keyHash);
  if (!entry) {
    return NextResponse.json({ error: "introuvable" }, { status: 404, headers });
  }

  const envelope = getEnvelope(entry.envelopeCid);
  if (!envelope) {
    return NextResponse.json({ error: "introuvable" }, { status: 404, headers });
  }
  const beneficiary = beneficiaryForLookupKeyHash(envelope, keyHash);
  if (!beneficiary) {
    return NextResponse.json({ error: "reclamation requise" }, { status: 403, headers });
  }

  const claimState = await readLegacyClaimState(envelope.owner);
  if (!claimState) {
    return NextResponse.json({ error: "verification on-chain impossible" }, { status: 503, headers });
  }
  if (!isClaimedBy(claimState, beneficiary)) {
    return NextResponse.json({ error: "reclamation requise" }, { status: 403, headers });
  }

  return NextResponse.json(
    { cid: entry.cid, updatedAt: entry.updatedAt },
    { headers: { ...headers, "Cache-Control": "no-store" } },
  );
}
