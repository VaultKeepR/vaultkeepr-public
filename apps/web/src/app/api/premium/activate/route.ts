import { NextRequest, NextResponse } from "next/server";
import {
  findLicenseByKey,
  addDeviceToLicense,
  getPremiumStore,
  mergePremiumUntil,
  persistPremiumStore } from
"../store";
import { verifyLicenseKey } from "@/lib/licenseKey";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getDeviceLimitForTier } from "@vaultkeepr/premium";







export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`activate:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {key?: string;deviceId?: string;platform?: string;label?: string;walletAddress?: string;};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Body JSON invalide" },
      { status: 400 }
    );
  }

  const key = (typeof body.key === "string" ? body.key : "").trim().toUpperCase();
  const deviceId = (typeof body.deviceId === "string" ? body.deviceId : "").trim();
  const platform = body.platform as "web" | "extension" | "ios" | "android" | undefined;
  const label = typeof body.label === "string" ? body.label.trim() : undefined;
  const walletAddress = typeof body.walletAddress === "string" ? body.walletAddress.trim().toLowerCase() : undefined;

  if (!key) {
    return NextResponse.json({ ok: false, error: "Clé requise." }, { status: 400 });
  }
  if (!deviceId) {
    return NextResponse.json({ ok: false, error: "deviceId requis." }, { status: 400 });
  }
  if (!platform || !["web", "extension", "ios", "android"].includes(platform)) {
    return NextResponse.json({ ok: false, error: "platform invalide." }, { status: 400 });
  }


  if (!verifyLicenseKey(key)) {
    return NextResponse.json({ ok: false, error: "Clé invalide." }, { status: 400 });
  }


  const found = findLicenseByKey(key);
  if (!found) {
    return NextResponse.json(
      { ok: false, error: "Clé non trouvée. Contactez le support." },
      { status: 400 }
    );
  }


  const premiumUntil = found.record.premiumUntil;
  try {
    if (new Date(premiumUntil) < new Date()) {
      return NextResponse.json(
        { ok: false, error: "Licence expirée." },
        { status: 400 }
      );
    }
  } catch {
    return NextResponse.json(
      { ok: false, error: "Date de licence invalide." },
      { status: 400 }
    );
  }


  const result = addDeviceToLicense(key, deviceId, platform, label);
  if (!result.ok) {
    if (result.error === "max_devices") {
      return NextResponse.json(
        {
          ok: false,
          error: "Limite de devices atteinte. Supprimez un appareil dans les paramètres.",
          code: "max_devices",
          devices: found.record.devices ?? []
        },
        { status: 403 }
      );
    }
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }


  if (walletAddress && !found.record.walletAddress) {
    found.record.walletAddress = walletAddress;
    const { persistLicenseKeysStore } = await import("../store");
    persistLicenseKeysStore();
  }



  const premStore = getPremiumStore();
  const merged = mergePremiumUntil(premStore.get(deviceId), premiumUntil);
  premStore.set(deviceId, merged);
  persistPremiumStore();

  return NextResponse.json({
    ok: true,
    premiumUntil,
    tier: found.record.tier || "premium",
    devices: found.record.devices ?? [],
    maxDevices: getDeviceLimitForTier(found.record.tier)
  });
}