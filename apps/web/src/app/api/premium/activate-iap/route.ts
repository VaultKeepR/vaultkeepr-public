import { NextRequest, NextResponse } from "next/server";
import {
  getLicenseKeysStore,
  persistLicenseKeysStore,
  findLicenseByAppleTransaction,
  findLicenseByGooglePurchaseToken,
  addDeviceToLicense,
  type LicenseRecord } from
"../store";
import { generateLicenseKey } from "@/lib/licenseKey";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { resolveAppleProduct, resolveAndroidProduct } from "@/lib/productIdMap";
import {
  verifyAndroidPurchase,
  isGooglePlayVerificationConfigured,
  type GooglePlaySubscriptionInfo } from
"@/lib/googlePlayVerify";
import { verifyAppleSubscriptionJws } from "@/lib/appleJwsVerify";


















const APPLE_PRODUCTION_URL = "https://buy.itunes.apple.com/verifyReceipt";
const APPLE_SANDBOX_URL = "https://sandbox.itunes.apple.com/verifyReceipt";


const STATUS_SANDBOX_RECEIPT = 21007;

interface AppleReceiptResponse {
  status: number;
  latest_receipt_info?: Array<{
    original_transaction_id?: string;
    transaction_id?: string;
    product_id?: string;
    expires_date_ms?: string;
    expires_date?: string;
    purchase_date_ms?: string;
    is_trial_period?: string;
  }>;
  pending_renewal_info?: Array<{
    auto_renew_status?: string;
    original_transaction_id?: string;
    product_id?: string;
  }>;
  environment?: string;
}

async function verifyReceiptWithApple(
receipt: string,
useSandbox = false)
: Promise<AppleReceiptResponse> {
  const sharedSecret = process.env.APPLE_SHARED_SECRET?.trim();
  if (!sharedSecret) {
    throw new Error("APPLE_SHARED_SECRET not configured");
  }

  const url = useSandbox ? APPLE_SANDBOX_URL : APPLE_PRODUCTION_URL;
  const body = JSON.stringify({
    "receipt-data": receipt,
    password: sharedSecret,
    "exclude-old-transactions": true
  });

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body
  });

  if (!res.ok) {
    throw new Error(`Apple verifyReceipt HTTP ${res.status}`);
  }

  return (await res.json()) as AppleReceiptResponse;
}

function extractSubscriptionInfo(data: AppleReceiptResponse): {
  originalTransactionId: string;
  premiumUntil: string;
  productId: string;
} | null {
  const receipts = data.latest_receipt_info;
  if (!receipts || receipts.length === 0) return null;


  const sorted = [...receipts].sort((a, b) => {
    const aMs = parseInt(a.expires_date_ms || "0", 10);
    const bMs = parseInt(b.expires_date_ms || "0", 10);
    return bMs - aMs;
  });

  const latest = sorted[0];
  if (!latest.original_transaction_id) return null;

  const expiresMs = parseInt(latest.expires_date_ms || "0", 10);
  if (!expiresMs) return null;

  return {
    originalTransactionId: latest.original_transaction_id,
    premiumUntil: new Date(expiresMs).toISOString(),
    productId: latest.product_id || "unknown"
  };
}







async function verifyAndroidForPlatform(
  platform: "android" | "ios",
  purchaseToken: string
): Promise<
  | { kind: "not-android" }
  | { kind: "not-configured" }
  | { kind: "invalid" }
  | { kind: "ok"; info: GooglePlaySubscriptionInfo }
> {
  if (platform !== "android") return { kind: "not-android" };
  if (!isGooglePlayVerificationConfigured()) return { kind: "not-configured" };
  try {
    return { kind: "ok", info: await verifyAndroidPurchase(purchaseToken) };
  } catch {
    return { kind: "invalid" };
  }
}

export async function POST(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`activate-iap:${ip}`, { max: 5, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {receipt?: string;deviceId?: string;label?: string;platform?: string;productId?: string;};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Body JSON invalide" },
      { status: 400 }
    );
  }

  const receipt = typeof body.receipt === "string" ? body.receipt.trim() : "";
  const deviceId = typeof body.deviceId === "string" ? body.deviceId.trim() : "";
  const label = typeof body.label === "string" ? body.label.trim() : "Device";
  const platform = body.platform === "android" ? "android" : "ios";
  const clientProductId = typeof body.productId === "string" ? body.productId.trim() : "";

  if (!receipt) {
    return NextResponse.json(
      { ok: false, error: "receipt requis" },
      { status: 400 }
    );
  }
  if (!deviceId) {
    return NextResponse.json(
      { ok: false, error: "deviceId requis" },
      { status: 400 }
    );
  }





  const androidVerification = await verifyAndroidForPlatform(platform, receipt);
  if (platform === "android") {
    if (androidVerification.kind === "not-configured") {
      console.error(
        "[activate-iap] Android verification not configured " +
        "(GOOGLE_PLAY_SERVICE_ACCOUNT + GOOGLE_PLAY_PACKAGE_NAME). Refusing activation."
      );
      return NextResponse.json(
        { ok: false, error: "Android IAP validation not configured on server" },
        { status: 503 }
      );
    }
    if (androidVerification.kind !== "ok") {
      console.error("[activate-iap] Android verification failed");
      return NextResponse.json(
        { ok: false, error: "Receipt Android invalide ou expiré." },
        { status: 400 }
      );
    }
    const googleInfo = androidVerification.info;


    const okStates = new Set([
    "SUBSCRIPTION_STATE_ACTIVE",
    "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
    "SUBSCRIPTION_STATE_ON_HOLD"]
    );
    if (!okStates.has(googleInfo.subscriptionState)) {
      console.warn(
        `[activate-iap] Android subscription state rejected: ${googleInfo.subscriptionState}`
      );
      return NextResponse.json(
        { ok: false, error: `Abonnement non actif (${googleInfo.subscriptionState}).` },
        { status: 400 }
      );
    }


    const mapping = resolveAndroidProduct(googleInfo.productId, googleInfo.basePlanId);
    if (!mapping) {
      console.error(
        `[activate-iap] Unknown Android product: id=${googleInfo.productId} basePlan=${googleInfo.basePlanId}`
      );
      return NextResponse.json(
        { ok: false, error: "Produit inconnu.", code: "unknown_product" },
        { status: 400 }
      );
    }
    const tier = mapping.tier;
    const billing = mapping.billing;
    const premiumUntil = googleInfo.expiryTime;

    if (clientProductId && clientProductId !== googleInfo.productId) {
      console.warn("[activate-iap] Android productId mismatch (ignoring client value)");
    }


    const existing = findLicenseByGooglePurchaseToken(receipt);
    let licenseKey: string;

    if (existing) {
      licenseKey = existing.key;
      const record = existing.record;

      if (record.tier !== tier) {record.tier = tier;}
      const existingDate = new Date(record.premiumUntil).getTime();
      const incomingDate = new Date(premiumUntil).getTime();
      if (!isNaN(incomingDate) && incomingDate > existingDate) {
        record.premiumUntil = premiumUntil;
      }
      persistLicenseKeysStore();


      const deviceResult = addDeviceToLicense(licenseKey, deviceId, "android", label);
      if (!deviceResult.ok && deviceResult.error === "max_devices") {
        return NextResponse.json(
          { ok: false, error: "Limite de devices atteinte.", code: "max_devices", licenseKey, devices: record.devices ?? [] },
          { status: 403 }
        );
      }
      console.log(`[activate-iap] Android existing license ${licenseKey.slice(0, 10)}... updated`);
    } else {

      licenseKey = generateLicenseKey();
      const newRecord: LicenseRecord = {
        premiumUntil,
        email: "",
        tier,
        billing: billing as "year" | "month",
        googlePurchaseToken: receipt,
        devices: [{
          deviceId,
          platform: "android",
          activatedAt: new Date().toISOString(),
          lastSeenAt: new Date().toISOString(),
          label
        }],
        createdAt: new Date().toISOString()
      };
      const licenseStore = getLicenseKeysStore();
      licenseStore.set(licenseKey, newRecord);
      persistLicenseKeysStore();
      console.log(`[activate-iap] Android new license ${licenseKey.slice(0, 10)}... created`);
    }

    return NextResponse.json({ ok: true, licenseKey, premiumUntil });
  }




  const isJws = receipt.startsWith("eyJ");
  if (!isJws && !process.env.APPLE_SHARED_SECRET?.trim()) {
    console.error("[activate-iap] APPLE_SHARED_SECRET not configured");
    return NextResponse.json(
      { ok: false, error: "IAP validation not configured on server" },
      { status: 503 }
    );
  }

  let subInfo: {originalTransactionId: string;premiumUntil: string;productId: string;environment?: string;} | null = null;

  if (isJws) {




    console.log("[activate-iap] StoreKit 2 JWS detected, verifying signature...");
    try {
      subInfo = verifyAppleSubscriptionJws(receipt);
    } catch {
      console.warn("[activate-iap] Apple JWS verification failed");
      return NextResponse.json(
        { ok: false, error: "JWS Apple invalide.", code: "invalid_jws" },
        { status: 400 }
      );
    }
    console.log("[activate-iap] JWS OK");
  } else {

    let appleData: AppleReceiptResponse;
    try {
      appleData = await verifyReceiptWithApple(receipt, false);
      if (appleData.status === STATUS_SANDBOX_RECEIPT) {
        console.log("[activate-iap] Sandbox receipt detected, retrying on sandbox...");
        appleData = await verifyReceiptWithApple(receipt, true);
      }
    } catch (e) {
      console.error("[activate-iap] Apple verification failed:", e);
      return NextResponse.json(
        { ok: false, error: "Erreur de validation du receipt Apple" },
        { status: 502 }
      );
    }
    if (appleData.status !== 0) {
      console.warn("[activate-iap] Apple status:", appleData.status);
      return NextResponse.json(
        { ok: false, error: `Receipt invalide (Apple status: ${appleData.status})` },
        { status: 400 }
      );
    }
    subInfo = extractSubscriptionInfo(appleData);
    if (!subInfo) {
      return NextResponse.json(
        { ok: false, error: "Aucun abonnement actif trouvé dans le receipt" },
        { status: 400 }
      );
    }
    console.log(
      `[activate-iap] txId=${subInfo.originalTransactionId} product=${subInfo.productId} until=${subInfo.premiumUntil} env=${appleData.environment}`
    );
  }


  const { originalTransactionId, premiumUntil, productId } = subInfo;


  const appleMapping = resolveAppleProduct(productId);
  if (!appleMapping) {
    console.error("[activate-iap] Unknown Apple productId");
    return NextResponse.json(
      { ok: false, error: "Produit inconnu.", code: "unknown_product" },
      { status: 400 }
    );
  }
  const currentTier = appleMapping.tier;
  const currentBilling = appleMapping.billing;


  const existingLicense = findLicenseByAppleTransaction(originalTransactionId);

  let licenseKey: string;

  if (existingLicense) {

    licenseKey = existingLicense.key;
    const record = existingLicense.record;
    const existingDate = new Date(record.premiumUntil).getTime();
    const incomingDate = new Date(premiumUntil).getTime();

    let changed = false;
    if (record.tier !== currentTier) {
      record.tier = currentTier;
      changed = true;
    }

    if (!isNaN(incomingDate) && incomingDate > existingDate) {
      record.premiumUntil = premiumUntil;
      changed = true;
    }

    if (changed) {
      persistLicenseKeysStore();
    }


    const deviceResult = addDeviceToLicense(licenseKey, deviceId, "ios", label);
    if (!deviceResult.ok && deviceResult.error === "max_devices") {
      return NextResponse.json(
        {
          ok: false,
          error: "Limite de devices atteinte. Supprimez un appareil dans les paramètres.",
          code: "max_devices",
          licenseKey,
          devices: record.devices ?? []
        },
        { status: 403 }
      );
    }

    console.log(`[activate-iap] Existing license ${licenseKey.slice(0, 10)}... updated`);
  } else {

    licenseKey = generateLicenseKey();

    const newRecord: LicenseRecord = {
      premiumUntil,
      email: "",
      tier: currentTier,
      billing: currentBilling,
      appleOriginalTransactionId: originalTransactionId,
      devices: [
      {
        deviceId,
        platform: "ios",
        activatedAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
        label
      }],

      createdAt: new Date().toISOString()
    };

    const licenseStore = getLicenseKeysStore();
    licenseStore.set(licenseKey, newRecord);
    persistLicenseKeysStore();

    console.log("[activate-iap] New license created");
  }

  return NextResponse.json({
    ok: true,
    licenseKey,
    premiumUntil
  });
}