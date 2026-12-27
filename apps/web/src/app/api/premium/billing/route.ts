import { getDeviceLimitForTier } from "@vaultkeepr/premium";
import { NextRequest, NextResponse } from "next/server";
import { verifyMessage } from "viem";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders } from "@/lib/cors";
import { getStripeServer } from "@/lib/stripeServer";
import { findLicenseByWallet, getLicenseKeysStore, type LicenseRecord } from "../store";
import { normalizeAndValidateAddress } from "@/lib/cors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function corsHeaders(request: NextRequest): Record<string, string> {
  return getCorsHeaders(request.headers.get("origin") ?? null);
}

async function authenticateWallet(
  wallet: string,
  signature: string,
  message: string
): Promise<string | null> {
  const normalized = normalizeAndValidateAddress(wallet);
  if (!normalized || !signature || !message) return null;
  try {
    const ok = await verifyMessage({
      address: normalized as `0x${string}`,
      message,
      signature: signature as `0x${string}`
    });
    return ok ? normalized : null;
  } catch {
    return null;
  }
}

function licensesForWallet(normalized: string): Array<{ key: string; record: LicenseRecord }> {
  const store = getLicenseKeysStore();
  const results: Array<{ key: string; record: LicenseRecord }> = [];
  for (const [key, record] of store.entries()) {
    if ((record.walletAddress || "").toLowerCase() === normalized) {
      results.push({ key, record });
    }
  }
  return results;
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`billing-status:${ip}`, { max: 20, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);
  const headers = corsHeaders(request);

  const wallet = request.nextUrl.searchParams.get("wallet")?.trim() ?? "";
  const signature = request.nextUrl.searchParams.get("signature")?.trim() ?? "";
  const message = request.nextUrl.searchParams.get("message")?.trim() ?? "";
  const normalized = await authenticateWallet(wallet, signature, message);
  if (!normalized) {
    return NextResponse.json({ error: "Signature invalide" }, { status: 401, headers });
  }

  const licenses = licensesForWallet(normalized).map(({ key, record }) => ({
    licenseKey: key,
    tier: record.tier ?? "premium",
    billing: record.billing ?? null,
    premiumUntil: record.premiumUntil,
    createdAt: record.createdAt,
    hasSubscription: Boolean(record.stripeSubscriptionId),
    devices: record.devices?.length ?? 0,
    maxDevices: getDeviceLimitForTier(record.tier)
  }));

  return NextResponse.json({ licenses }, { headers });
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`billing-portal:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);
  const headers = corsHeaders(request);

  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json({ error: "Billing non configuré sur ce serveur" }, { status: 503, headers });
  }

  let body: { walletAddress?: string; signature?: string; message?: string; licenseKey?: string; returnUrl?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body JSON invalide" }, { status: 400, headers });
  }

  const normalized = await authenticateWallet(
    typeof body.walletAddress === "string" ? body.walletAddress : "",
    typeof body.signature === "string" ? body.signature : "",
    typeof body.message === "string" ? body.message : ""
  );
  if (!normalized) {
    return NextResponse.json({ error: "Signature invalide" }, { status: 401, headers });
  }

  const licenses = licensesForWallet(normalized);
  const requested = typeof body.licenseKey === "string" ? body.licenseKey.trim().toUpperCase() : "";
  const target =
  (requested ? licenses.find((l) => l.key === requested) : null) ??
  licenses.find((l) => l.record.stripeCustomerId) ??
  licenses[0];

  if (!target?.record.stripeCustomerId) {
    return NextResponse.json(
      { error: "Aucun client Stripe lié à cette licence — activez d'abord un abonnement" },
      { status: 409, headers }
    );
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://vault.vaultkeepr.xyz";
  const returnUrl = typeof body.returnUrl === "string" && body.returnUrl.startsWith("/")
    ? `${appUrl}${body.returnUrl}`
    : `${appUrl}/vault?panel=settings`;

  try {
    const stripe = getStripeServer();
    const session = await stripe.billingPortal.sessions.create({
      customer: target.record.stripeCustomerId,
      return_url: returnUrl
    });
    return NextResponse.json({ url: session.url }, { headers });
  } catch (e) {
    console.error("[billing-portal]", e);
    return NextResponse.json({ error: "Erreur Stripe" }, { status: 500, headers });
  }
}
