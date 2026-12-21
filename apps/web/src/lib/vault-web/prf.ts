import { bytesToHex } from "@noble/hashes/utils.js";
import {
  createVaultWithPassword,
  unlockVaultWithPassword,
  type CreateResult
} from "./cryptoOrchestration";
import type { Vault } from "@vaultkeepr/core";

const PRF_SALT_BASE = new TextEncoder().encode("VaultKeepR-PRF-Bootstrap");

export function getPrfSalt(): Uint8Array {
  const salt = new Uint8Array(32);
  salt.set(PRF_SALT_BASE.slice(0, 32));
  return salt;
}

interface PrfClientExtensionResults {
  prf?: { results?: { first?: ArrayBuffer } };
}

function readPrfKey(credential: PublicKeyCredential): Uint8Array | null {
  const ext = credential.getClientExtensionResults() as PrfClientExtensionResults;
  const first = ext?.prf?.results?.first;
  return first ? new Uint8Array(first) : null;
}

export async function derivePrfKey(): Promise<Uint8Array> {
  const salt = getPrfSalt();
  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      userVerification: "required",
      timeout: 60_000,
      allowCredentials: [],
      extensions: { prf: { eval: { first: salt as unknown as BufferSource } } }
    }
  })) as PublicKeyCredential | null;
  if (!assertion) throw new Error("prf-unavailable");
  const prfKey = readPrfKey(assertion);
  if (!prfKey) throw new Error("prf-unavailable");
  return prfKey;
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlDecode(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function enrollPrfCredential(): Promise<string> {
  if (typeof window === "undefined" || !window.PublicKeyCredential) {
    throw new Error("prf-unavailable");
  }
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: "VaultKeepR", id: window.location.hostname },
      user: {
        id: crypto.getRandomValues(new Uint8Array(16)),
        name: "VaultKeepR",
        displayName: "VaultKeepR"
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 }
      ],
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "required"
      },
      extensions: { prf: { eval: { first: getPrfSalt() as unknown as BufferSource } } }
    }
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error("prf-unavailable");
  const prfExt = (credential.getClientExtensionResults() as { prf?: { enabled?: boolean } }).prf;
  if (prfExt?.enabled === false) throw new Error("passkeyNotSupported");
  return base64UrlEncode(new Uint8Array(credential.rawId));
}

export async function derivePrfKeyForCredential(credentialId: string): Promise<Uint8Array> {
  const salt = getPrfSalt();
  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      userVerification: "required",
      timeout: 60_000,
      allowCredentials: [{ type: "public-key", id: base64UrlDecode(credentialId) as unknown as BufferSource }],
      extensions: { prf: { eval: { first: salt as unknown as BufferSource } } }
    }
  })) as PublicKeyCredential | null;
  if (!assertion) throw new Error("prf-unavailable");
  const prfKey = readPrfKey(assertion);
  if (!prfKey) throw new Error("prf-unavailable");
  return prfKey;
}

export async function createVaultWithPrf(
  credentialId: string
): Promise<CreateResult & { credentialId: string; prfSaltHex: string }> {
  const prfKey = await derivePrfKey();
  const result = await createVaultWithPassword(bytesToHex(prfKey));
  return {
    ...result,
    credentialId,
    prfSaltHex: bytesToHex(getPrfSalt())
  };
}

export async function unlockVaultWithPrf(
  payloadJson: string,
  kdfSaltHex: string
): Promise<{ vault: Vault; masterKey: Uint8Array }> {
  const prfKey = await derivePrfKey();
  return unlockVaultWithPassword(payloadJson, bytesToHex(prfKey), kdfSaltHex);
}

export type PrfDeviceKey =
  | "settingsPrfTouchId"
  | "settingsPrfFaceId"
  | "settingsPrfFingerprint"
  | "settingsPrfWindowsHello"
  | "settingsPrfSecurityKey";

export function detectPrfDeviceKey(): PrfDeviceKey {
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("mac")) return "settingsPrfTouchId";
  if (ua.includes("iphone") || ua.includes("ipad")) return "settingsPrfFaceId";
  if (ua.includes("android")) return "settingsPrfFingerprint";
  if (ua.includes("win")) return "settingsPrfWindowsHello";
  return "settingsPrfSecurityKey";
}
