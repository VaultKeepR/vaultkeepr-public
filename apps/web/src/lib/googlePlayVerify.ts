
































import { createSign, createPrivateKey } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const ANDROIDPUBLISHER_BASE = "https://androidpublisher.googleapis.com/androidpublisher/v3";
const SCOPE = "https://www.googleapis.com/auth/androidpublisher";


export interface GooglePlaySubscriptionInfo {

  productId: string;

  basePlanId: string;

  expiryTime: string;

  subscriptionState: string;

  linkedPurchaseToken?: string;

  acknowledgementState?: string;

  rawState?: unknown;
}

interface ServiceAccount {
  client_email: string;
  private_key: string;

  token_uri?: string;
}

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

let _cachedServiceAccount: ServiceAccount | null = null;
let _cachedToken: CachedToken | null = null;


function loadServiceAccount(): ServiceAccount {
  if (_cachedServiceAccount) return _cachedServiceAccount;

  const raw = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT?.trim();
  if (!raw) {
    throw new Error(
      "GOOGLE_PLAY_SERVICE_ACCOUNT not configured. " +
      "Set it to the service account JSON (inline) or to a file path."
    );
  }

  let json: string;
  if (raw.startsWith("{")) {
    json = raw;
  } else if (existsSync(raw)) {
    json = readFileSync(raw, "utf8");
  } else {
    throw new Error("GOOGLE_PLAY_SERVICE_ACCOUNT must be JSON or a readable file path.");
  }

  let parsed: ServiceAccount;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error("GOOGLE_PLAY_SERVICE_ACCOUNT is not valid JSON.");
  }

  if (!parsed.client_email || !parsed.private_key) {
    throw new Error("Service account JSON is missing client_email or private_key.");
  }

  _cachedServiceAccount = parsed;
  return parsed;
}


function base64url(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}


function signJwt(serviceAccount: ServiceAccount): string {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const claim = {
    iss: serviceAccount.client_email,
    scope: SCOPE,
    aud: serviceAccount.token_uri ?? GOOGLE_TOKEN_URL,
    iat: now,
    exp: now + 3600
  };

  const headerB64 = base64url(JSON.stringify(header));
  const claimB64 = base64url(JSON.stringify(claim));
  const signingInput = `${headerB64}.${claimB64}`;

  const key = createPrivateKey({ key: serviceAccount.private_key, format: "pem" });
  const signer = createSign("RSA-SHA256");
  signer.update(signingInput);
  const signature = signer.sign(key);
  return `${signingInput}.${base64url(signature)}`;
}


async function getAccessToken(): Promise<string> {

  if (_cachedToken && _cachedToken.expiresAt - Date.now() > 5 * 60_000) {
    return _cachedToken.accessToken;
  }

  const sa = loadServiceAccount();
  const jwt = signJwt(sa);
  const tokenUri = sa.token_uri ?? GOOGLE_TOKEN_URL;

  const res = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt
    }).toString()
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Google OAuth2 token exchange failed: HTTP ${res.status} ${body.slice(0, 200)}`);
  }

  const data = (await res.json()) as {access_token?: string;expires_in?: number;};
  if (!data.access_token) {
    throw new Error("Google OAuth2 response missing access_token");
  }
  const expiresInMs = (data.expires_in ?? 3600) * 1000;
  _cachedToken = {
    accessToken: data.access_token,
    expiresAt: Date.now() + expiresInMs
  };
  return data.access_token;
}








export async function verifyAndroidPurchase(
purchaseToken: string)
: Promise<GooglePlaySubscriptionInfo> {
  if (!purchaseToken || purchaseToken.length < 8) {
    throw new Error("purchaseToken vide ou trop court");
  }

  const packageName = process.env.GOOGLE_PLAY_PACKAGE_NAME?.trim();
  if (!packageName) {
    throw new Error("GOOGLE_PLAY_PACKAGE_NAME not configured");
  }

  const accessToken = await getAccessToken();


  const url =
  `${ANDROIDPUBLISHER_BASE}/applications/${encodeURIComponent(packageName)}` +
  `/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (res.status === 410) {

    throw new Error("Subscription expired or revoked (HTTP 410)");
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Google Play API error: HTTP ${res.status} ${body.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    lineItems?: Array<{
      productId?: string;
      expiryTime?: string;
      offerDetails?: {
        basePlanId?: string;
        offerId?: string;
        offerTags?: string[];
      };
      autoRenewingPlan?: {basePlanId?: string;};
    }>;
    subscriptionState?: string;
    acknowledgementState?: string;
    linkedPurchaseToken?: string;
  };

  const line = data.lineItems?.[0];
  if (!line?.productId || !line.expiryTime) {
    throw new Error("Google Play response missing productId or expiryTime");
  }


  const basePlanId = line.offerDetails?.basePlanId ?? line.autoRenewingPlan?.basePlanId;
  if (!basePlanId) {
    throw new Error("Google Play response missing basePlanId");
  }



  return {
    productId: line.productId,
    basePlanId,
    expiryTime: line.expiryTime,
    subscriptionState: data.subscriptionState ?? "UNKNOWN",
    acknowledgementState: data.acknowledgementState,
    linkedPurchaseToken: data.linkedPurchaseToken,
    rawState: data
  };
}


export function isGooglePlayVerificationConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_PLAY_SERVICE_ACCOUNT?.trim() &&
    process.env.GOOGLE_PLAY_PACKAGE_NAME?.trim()
  );
}