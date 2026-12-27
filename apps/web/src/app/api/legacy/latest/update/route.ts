import { NextRequest, NextResponse } from "next/server";
import { checkDatedOwnerProof, OWNER_ACTIONS } from "@/lib/ownerProof";
import { hasLegacyPremium, LEGACY_PREMIUM_REQUIRED_ERROR } from "@/lib/legacyPremium";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { recordLegacyLatestForWallet, isStoredVaultCid } from "../relay";
import { getLatestEnvelopeForWallet } from "../../envelope/store";

export const dynamic = "force-dynamic";

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

/**
 * Personal-node syncs publish the vault to the owner's own node and IPNS; this route only records the resulting
 * CID for the armed legacy, with a dated proof of the owner key. It never writes the managed pointer and stores
 * no vault content. A missing or unreachable server leaves the previous CID in place.
 */
export async function POST(request: NextRequest) {
  const headers = corsHeaders(request);
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`legacy-latest-update:${ip}`, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {
    walletAddress?: unknown;
    cid?: unknown;
    signature?: unknown;
    message?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body JSON invalide" }, { status: 400, headers });
  }
  const walletAddress = normalizeAndValidateAddress(typeof body.walletAddress === "string" ? body.walletAddress : "");
  const cid = typeof body.cid === "string" ? body.cid.trim() : "";
  const signature = typeof body.signature === "string" ? body.signature.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!walletAddress) {
    return NextResponse.json({ error: "adresse de compte requise" }, { status: 400, headers });
  }
  if (!isStoredVaultCid(cid)) {
    return NextResponse.json({ error: "cid invalide" }, { status: 400, headers });
  }
  if (!signature || !message) {
    return NextResponse.json({ error: "preuve requise" }, { status: 403, headers });
  }
  const proof = await checkDatedOwnerProof({
    owner: walletAddress,
    signature,
    message,
    allowed: OWNER_ACTIONS.legacyLatest,
  });
  if (!proof.ok) {
    return NextResponse.json({ error: "preuve invalide" }, { status: 403, headers });
  }
  const current = getLatestEnvelopeForWallet(walletAddress);
  if (!hasLegacyPremium(walletAddress, current?.entry.owner)) {
    return NextResponse.json({ error: LEGACY_PREMIUM_REQUIRED_ERROR }, { status: 403, headers });
  }
  const updated = recordLegacyLatestForWallet(walletAddress, cid, Date.now());
  if (!updated) {
    return NextResponse.json({ error: "aucun heritage actif" }, { status: 404, headers });
  }
  return NextResponse.json({ updated: true, cid }, { headers });
}
