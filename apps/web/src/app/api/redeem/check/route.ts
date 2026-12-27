import { NextRequest, NextResponse } from "next/server";
import { verifyLicenseKey } from "@/lib/licenseKey";
import { findLicenseByKey } from "@/app/api/premium/store";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`redeem:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: { key?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Requête invalide." }, { status: 400 });
  }

  const key = (typeof body.key === "string" ? body.key : "").trim().toUpperCase();
  if (!key) {
    return NextResponse.json({ ok: false, error: "Code requis." }, { status: 400 });
  }
  if (!verifyLicenseKey(key)) {
    return NextResponse.json({ ok: false, error: "Code invalide." }, { status: 400 });
  }

  const found = findLicenseByKey(key);
  if (!found) {
    return NextResponse.json({ ok: false, error: "Code non trouvé. Contactez le support." }, { status: 404 });
  }

  try {
    if (new Date(found.record.premiumUntil) < new Date()) {
      return NextResponse.json({ ok: false, error: "Code expiré." }, { status: 410 });
    }
  } catch {
    return NextResponse.json({ ok: false, error: "Date de licence invalide." }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    tier: found.record.tier ?? "premium",
    premiumUntil: found.record.premiumUntil
  });
}
