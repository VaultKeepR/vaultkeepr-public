import { NextRequest, NextResponse } from "next/server";
import {
  findLicenseByKey,
  removeDeviceFromLicense } from
"../store";
import { verifyLicenseKey } from "@/lib/licenseKey";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";







export async function DELETE(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`revoke-device:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {key?: string;deviceId?: string;};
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

  if (!key || !deviceId) {
    return NextResponse.json(
      { ok: false, error: "key et deviceId requis." },
      { status: 400 }
    );
  }

  if (!verifyLicenseKey(key)) {
    return NextResponse.json({ ok: false, error: "Clé invalide." }, { status: 400 });
  }

  const ok = removeDeviceFromLicense(key, deviceId);
  if (!ok) {
    return NextResponse.json(
      { ok: false, error: "Device non trouvé ou clé invalide." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true });
}