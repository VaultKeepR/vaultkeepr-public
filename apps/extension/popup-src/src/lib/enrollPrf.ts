
















import { sendMessage } from "./chromeMessaging";

export interface PrfEnrollOptions {

  deviceId?: string;

  prfSaltHex?: string;
}

export interface PrfEnrollResult {
  ok: boolean;
  credentialId?: string;
  error?: string;
}

const PRF_SALT_BASE = new TextEncoder().encode("VaultKeepR-PRF-Bootstrap");
const VK_DEVICE_ID_KEY = "vk-device-id";

function buildPrfSalt(): Uint8Array {
  const out = new Uint8Array(32);
  out.set(PRF_SALT_BASE.slice(0, 32));
  return out;
}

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
    credential = (await navigator.credentials.create({
      publicKey: {
        rp: { name: "VaultKeepR" },
        user: {
          id: userHandle as BufferSource,
          name: deviceId,
          displayName: "VaultKeepR"
        },
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        pubKeyCredParams: [
        { alg: -7, type: "public-key" },
        { alg: -257, type: "public-key" }],

        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "preferred"
        },
        attestation: "none",
        extensions: {
          prf: { eval: { first: prfSalt } }
        } as Record<string, unknown>
      }
    })) as PublicKeyCredential | null;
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
      const assertion = (await navigator.credentials.get({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          allowCredentials: [
          { id: credential.rawId, type: "public-key", transports: ["internal"] }],

          userVerification: "required",
          timeout: 60000,
          extensions: {
            prf: { eval: { first: prfSalt } }
          } as Record<string, unknown>
        }
      })) as PublicKeyCredential | null;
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
    deviceName
  } as any)) as {ok: boolean;error?: string;};

  if (!result?.ok) {
    return { ok: false, error: result?.error || "Enrollment failed" };
  }
  return { ok: true, credentialId };
}