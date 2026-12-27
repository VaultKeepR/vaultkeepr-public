import { NextRequest, NextResponse } from "next/server";
import { OWNER_ACTIONS, checkDatedOwnerProof, isDatedMessage } from "@/lib/ownerProof";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { verifyDelegationForAuth, verifyLegacyMessageSafe } from "@/lib/walletAuth";
import { getPremiumStore, getLicenseKeysStore, mergePremiumUntil, persistPremiumStore } from "./store";
import { getDeviceLimitForTier } from "@vaultkeepr/premium";
import { normalizeAndValidateAddress } from "@/lib/cors";

function normalizeUserId(userId: string): string {
  const t = (userId || "").trim().toLowerCase();
  return t || "";
}

async function licenseKeyLookupResponse(key: string, deviceId: string | null): Promise<NextResponse | null> {
  if (!key) return null;
  const { verifyLicenseKey } = await import("@/lib/licenseKey");
  const licenseKeyValid = verifyLicenseKey(key);
  if (!licenseKeyValid) {
    return NextResponse.json({ ok: false, error: "Clé invalide." }, { status: 400 });
  }
  const { findLicenseByKey, addDeviceToLicense } = await import("./store");
  const found = findLicenseByKey(key);
  if (!found) {
    return NextResponse.json({ ok: false, premiumUntil: null, devices: [] });
  }
  const device = deviceId
    ? found.record.devices?.find((d) => d.deviceId === deviceId)
    : undefined;
  if (!deviceId || !device) {
    return NextResponse.json(
      { ok: false, error: "device_required", premiumUntil: null, devices: [] },
      { status: 403 }
    );
  }
  addDeviceToLicense(key, deviceId, device.platform);
  return NextResponse.json({
    ok: true,
    premiumUntil: found.record.premiumUntil,
    tier: found.record.tier || "premium",
    devices: found.record.devices ?? [],
    maxDevices: getDeviceLimitForTier(found.record.tier)
  });
}

export async function GET(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`premium-get:${ip}`, { max: 20, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const userId = request.nextUrl.searchParams.get("userId");
  const key = request.nextUrl.searchParams.get("key");
  const deviceId = request.nextUrl.searchParams.get("deviceId");

  const keyResponse = await licenseKeyLookupResponse(key || "", deviceId);
  if (keyResponse) return keyResponse;



  const normalized = normalizeUserId(userId || "");
  if (!normalized) {
    return NextResponse.json({ premiumUntil: null });
  }


  const delegationSignature = request.nextUrl.searchParams.get("delegationSignature") || "";
  const sessionId = request.nextUrl.searchParams.get("sessionId") || "";
  const expiryTimestamp = parseInt(request.nextUrl.searchParams.get("expiryTimestamp") || "0", 10);
  const signature = request.nextUrl.searchParams.get("signature") || "";
  const message = request.nextUrl.searchParams.get("message") || "";

  const walletAddr = normalizeAndValidateAddress(normalized);
  const delegationCandidate = Boolean(walletAddr && delegationSignature && sessionId && expiryTimestamp);
  const delegation = await verifyDelegationForAuth(
    delegationCandidate, walletAddr || "", delegationSignature, sessionId, expiryTimestamp
  );
  let authenticated = delegation.ok;

  // A dated owner proof is checked by its own rule; a refused one never reaches the legacy rule below.
  const datedCandidate = !authenticated && Boolean(walletAddr && signature && message && isDatedMessage(message));
  const dated = await checkDatedOwnerProof({
    owner: walletAddr || "",
    signature: datedCandidate ? signature : "",
    message: datedCandidate ? message : "",
    allowed: OWNER_ACTIONS.licence
  });
  let datedLicenceRefused = false;
  if (!authenticated && datedCandidate) {
    if (dated.ok) authenticated = true; else datedLicenceRefused = true;
  }
  const legacyEnabled =
    !authenticated &&
    !datedLicenceRefused &&
    Boolean(walletAddr && signature && message) &&
    !dated.ok &&
    dated.reason === "not-dated";
  const legacyOk = await verifyLegacyMessageSafe(legacyEnabled, walletAddr || "", message, signature);
  if (!authenticated && !datedLicenceRefused && walletAddr && signature && message) {
    authenticated = legacyOk;
  }


  if (!authenticated) {
    return NextResponse.json({ premiumUntil: null });
  }

  const premiumUntil = getPremiumStore().get(normalized) ?? null;

  const { findLicenseByWallet } = await import("./store");
  const walletLicense = findLicenseByWallet(normalized);

  if (walletLicense) {

    const record = walletLicense.record;
    const mergedUntil = premiumUntil && new Date(premiumUntil) > new Date(record.premiumUntil) ?
    premiumUntil : record.premiumUntil;
    return NextResponse.json({
      premiumUntil: mergedUntil,
      tier: record.tier || "premium",
      licenseKey: walletLicense.key,
      devices: record.devices ?? [],
      maxDevices: getDeviceLimitForTier(record.tier)
    });
  }


  const licenseStore = getLicenseKeysStore();
  let tier: string = "premium";
  for (const record of licenseStore.values()) {
    if (record.devices?.some((d) => d.deviceId === normalized)) {
      tier = record.tier || "premium";
      break;
    }
  }
  return NextResponse.json({ premiumUntil, tier });
}

export async function POST(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`premium-post:${ip}`, { max: 5, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const auth = request.headers.get("authorization");
  const secret = process.env.PREMIUM_API_SECRET;
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  let body: {userId?: string;premiumUntil?: string;};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body JSON invalide" }, { status: 400 });
  }
  const userId = normalizeUserId(body.userId || "");
  const premiumUntil = typeof body.premiumUntil === "string" ? body.premiumUntil.trim() : "";
  if (!userId) {
    return NextResponse.json({ error: "userId requis" }, { status: 400 });
  }
  if (!premiumUntil) {
    getPremiumStore().delete(userId);
    persistPremiumStore();
    return NextResponse.json({ premiumUntil: null });
  }
  const store = getPremiumStore();
  const merged = mergePremiumUntil(store.get(userId), premiumUntil);
  store.set(userId, merged);
  persistPremiumStore();
  return NextResponse.json({ premiumUntil: merged });
}