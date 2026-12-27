
















import { sendMessage } from "./chromeMessaging";
import { buildPrfCreateOptions, buildPrfGetOptions, buildPrfSalt, toCredentialDescriptor } from "./prfWebauthn";

export interface PrfEnrollOptions {

  deviceId?: string;

  prfSaltHex?: string;

  /** Existing credentials this explicit re-enrollment is replacing. */
  replaceCredentialIds?: string[];

  /** Add a credential for a vault not covered yet while preserving every existing one. */
  allowExistingCredentials?: boolean;
}

export interface PrfEnrollResult {
  ok: boolean;
  credentialId?: string;
  error?: string;
}

const VK_DEVICE_ID_KEY = "vk-device-id";

function buildDeviceId(): string {
  return (
    "vk-" +
    Array.from(crypto.getRandomValues(new Uint8Array(4))).
    map((b) => b.toString(16).padStart(2, "0")).
    join(""));

}

function deviceIdToUserHandle(deviceId: string): Uint8Array {
  return new TextEncoder().encode(deviceId.padEnd(16, "0").slice(0, 16));
}

function detectDeviceName(ua: string): string {
  const u = ua.toLowerCase();
  if (u.includes("mac")) return "Touch ID";
  if (u.includes("iphone") || u.includes("ipad")) return "Face ID";
  if (u.includes("android")) return "Fingerprint";
  if (u.includes("win")) return "Windows Hello";
  return "Security Key";
}

function base64UrlEncode(bytes: Uint8Array): string {
  let b64 = "";
  for (let i = 0; i < bytes.length; i++) b64 += String.fromCharCode(bytes[i]);
  return btoa(b64).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).
  map((b) => b.toString(16).padStart(2, "0")).
  join("");
}

/** Hex PRF output, or undefined when the authenticator did not evaluate it. */
function readPrfKeyHex(
cred: PublicKeyCredential | null)
: string | undefined {
  if (!cred) return undefined;
  const first = cred.getClientExtensionResults()?.prf?.results?.first;
  if (!first) return undefined;
  return bytesToHex(new Uint8Array(first as ArrayBuffer));
}

export async function enrollPrfPasskey(
opts: PrfEnrollOptions = {})
: Promise<PrfEnrollResult> {
  if (typeof window === "undefined" || !window.PublicKeyCredential) {
    return { ok: false, error: "Passkeys not supported in this browser" };
  }

  // Never create a second credential silently: callers replacing an existing key must
  // pass its credential id explicitly after user confirmation.
  try {
    const existing = await chrome.storage.local.get("vaultKeeperPrfCredentials");
    const existingCreds = Array.isArray(existing?.vaultKeeperPrfCredentials)
      ? existing.vaultKeeperPrfCredentials
      : [];
    const replaceIds = Array.isArray(opts.replaceCredentialIds)
      ? opts.replaceCredentialIds.filter(Boolean)
      : [];
    if (
      existingCreds.length > 0 &&
      replaceIds.length === 0 &&
      !opts.allowExistingCredentials
    ) {
      return {
        ok: false,
        error: "A passkey is already enrolled. Re-enroll it explicitly from Settings → Passkey so the old entry is replaced."
      };
    }
  } catch {}




  const storedDev = await chrome.storage.local.get(VK_DEVICE_ID_KEY);
  let deviceId: string =
  storedDev[VK_DEVICE_ID_KEY] as string | undefined ||
  opts.deviceId ||
  "";
  if (!deviceId) {
    deviceId = buildDeviceId();
    await chrome.storage.local.set({ [VK_DEVICE_ID_KEY]: deviceId });
  }

  const prfSalt = buildPrfSalt();
  const userHandle = deviceIdToUserHandle(deviceId);

  let credential: PublicKeyCredential | null;
  try {
    credential = (await navigator.credentials.create(
      buildPrfCreateOptions({
        userId: userHandle,
        userName: deviceId,
        prfSalt
      })
    )) as PublicKeyCredential | null;
  } catch (e) {
    const err = e as Error;
    if (err?.name === "NotAllowedError") {
      return { ok: false, error: "Cancelled" };
    }
    return { ok: false, error: err?.message || "Passkey creation failed" };
  }

  if (!credential) {
    return { ok: false, error: "No credential returned" };
  }



  const prf = credential.getClientExtensionResults()?.prf;
  if (prf?.enabled === false) {
    return {
      ok: false,
      error: "Your device does not support the PRF extension required to secure the vault."
    };
  }

  const rawId = new Uint8Array(credential.rawId);
  const credentialId = base64UrlEncode(rawId);

  // The background seals the cached vault password for this credential, so it needs this
  // credential's PRF output. Chrome usually returns it only on get().
  let prfKey = readPrfKeyHex(credential);
  if (!prfKey) {
    try {
      const assertion = (await navigator.credentials.get(
        buildPrfGetOptions({
          allowCredentials: [toCredentialDescriptor(credential.rawId)],
          prfSalt
        })
      )) as PublicKeyCredential | null;
      prfKey = readPrfKeyHex(assertion);
    } catch (e) {
      const err = e as Error;
      if (err?.name === "NotAllowedError") {
        return { ok: false, error: "Cancelled" };
      }
      return {
        ok: false,
        error: err?.message || "Passkey PRF evaluation failed"
      };
    }
  }
  if (!prfKey) {
    return {
      ok: false,
      error: "Your device did not return the PRF output required to secure the vault."
    };
  }

  const saltHex = opts.prfSaltHex || bytesToHex(prfSalt);
  const deviceName = detectDeviceName(navigator.userAgent);






  const result = (await sendMessage({
    type: "PASSKEY_PRF_ENROLL",
    credentialId,
    prfKey,
    prfSalt: saltHex,
    authenticatorType: "platform",
    deviceName,
    ...(opts.replaceCredentialIds?.length
      ? { replaceCredentialIds: opts.replaceCredentialIds }
      : {})
  } as any)) as {ok: boolean;error?: string;};

  if (!result?.ok) {
    return { ok: false, error: result?.error || "Enrollment failed" };
  }
  return { ok: true, credentialId };
}