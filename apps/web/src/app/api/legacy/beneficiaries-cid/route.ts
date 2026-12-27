













import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";
import { verifyWalletAuth, extractWalletCredentials } from "@/lib/walletAuth";
import { OWNER_ACTIONS } from "@/lib/ownerProof";
import { hasLegacyPremium, LEGACY_PREMIUM_REQUIRED_ERROR } from "@/lib/legacyPremium";
import { getBeneCidStore, persistBeneCidStore } from "./store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`bene-cid-get:${ip}`, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const owner = normalizeAndValidateAddress(
    request.nextUrl.searchParams.get("owner") || ""
  );
  if (!owner) {
    return NextResponse.json(
      { error: "owner requis" },
      { status: 400, headers: corsHeaders(request) }
    );
  }

  const entry = getBeneCidStore().get(owner);
  return NextResponse.json(
    { cid: entry?.cid ?? null, updatedAt: entry?.updatedAt ?? null },
    { headers: corsHeaders(request) }
  );
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`bene-cid-post:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {
    owner?: string;
    cid?: string;
    delegationSignature?: string;
    sessionId?: string;
    expiryTimestamp?: number;
    signature?: string;
    message?: string;
    authType?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON invalide" },
      { status: 400, headers: corsHeaders(request) }
    );
  }

  const owner = normalizeAndValidateAddress(body.owner || "");
  const cid = (body.cid || "").trim();

  if (!owner) {
    return NextResponse.json(
      { error: "owner requis" },
      { status: 400, headers: corsHeaders(request) }
    );
  }
  if (!cid) {
    return NextResponse.json(
      { error: "cid requis" },
      { status: 400, headers: corsHeaders(request) }
    );
  }
  if (cid.length > 512) {
    return NextResponse.json(
      { error: "cid trop long" },
      { status: 400, headers: corsHeaders(request) }
    );
  }

  const authInput = extractWalletCredentials(body);
  if (authInput.walletAddress !== owner) {
    return NextResponse.json(
      { error: "owner doit correspondre au compte authentifié" },
      { status: 400, headers: corsHeaders(request) }
    );
  }
  const authenticated = await verifyWalletAuth(authInput, OWNER_ACTIONS.legacyBeneficiaries);
  if (!authenticated) {
    return NextResponse.json(
      { error: "Authentification requise (delegation ou signature)" },
      { status: 403, headers: corsHeaders(request) }
    );
  }
  if (!hasLegacyPremium(owner, authInput.walletAddress)) {
    return NextResponse.json(
      { error: LEGACY_PREMIUM_REQUIRED_ERROR },
      { status: 403, headers: corsHeaders(request) }
    );
  }

  const store = getBeneCidStore();
  const updatedAt = Date.now();
  store.set(owner, { cid, updatedAt });
  persistBeneCidStore();

  return NextResponse.json({ cid, updatedAt }, { headers: corsHeaders(request) });
}