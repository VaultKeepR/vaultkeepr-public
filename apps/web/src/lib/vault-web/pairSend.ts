import {
  buildPairPayload as buildCorePairPayload,
  buildPairSendUri as buildCorePairSendUri,
  derivePairSecret,
  encryptForPair,
  generatePairKeypair,
  type PairKeypair,
  type PairPayload
} from "@vaultkeepr/core";

export const PAIR_SEND_URI_SCHEME = "vk-pair-send://";
export const PAIR_SEND_DEVICE_NAME_MAX = 100;
export const PAIR_SEND_POLL_INTERVAL_MS = 1_500;
export const PAIR_SEND_TTL_SECONDS = 300;

export interface PairSendRequest {
  uri: string;
  sessionId: string;
  expiresAt: number;
  keypair: PairKeypair;
}

export type PairSendPollStatus = "pending" | "accepted" | "expired";

export interface PairSendPollResult {
  status: PairSendPollStatus;
  receiverPublicKeyHex?: string;
}

export function buildPairSendUri(sessionId: string, publicKeyHex: string): string {
  return buildCorePairSendUri(sessionId, publicKeyHex);
}

export function buildPairSendPayload(
  vault: unknown,
  masterPassword: string,
  authType: "password" | "passkey",
  walletAddress?: string,
  licenseKey?: string,
  secretKey?: string
): PairPayload {
  return buildCorePairPayload(vault, masterPassword, authType, walletAddress, licenseKey, secretKey);
}

export function pairAuthType(secret: string): "password" | "passkey" {
  return secret.length === 64 ? "passkey" : "password";
}

export function pairSendSecondsLeft(expiresAt: number, now: number = Date.now()): number {
  return Math.max(0, Math.floor((expiresAt - now) / 1000));
}

export function formatPairSendCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export async function startSendRequest(deviceName: string): Promise<PairSendRequest> {
  const keypair = generatePairKeypair();
  const res = await fetch("/api/pair", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      publicKeyHex: keypair.publicKeyHex,
      deviceName: deviceName.slice(0, PAIR_SEND_DEVICE_NAME_MAX),
      mode: "send"
    })
  });
  if (!res.ok) throw new Error(`pair-send-create-failed-${res.status}`);
  const { sessionId, expiresAt } = (await res.json()) as { sessionId: string; expiresAt: number };
  return { uri: buildPairSendUri(sessionId, keypair.publicKeyHex), sessionId, expiresAt, keypair };
}

export async function pollSendOnce(sessionId: string): Promise<PairSendPollResult> {
  const res = await fetch(`/api/pair/${encodeURIComponent(sessionId)}/status`);
  if (res.status === 404 || res.status === 410) return { status: "expired" };
  if (!res.ok) throw new Error(`pair-send-poll-failed-${res.status}`);
  const data = (await res.json()) as {
    completed: boolean;
    expiresAt?: number;
    receiverPublicKeyHex?: string | null;
  };
  if (!data.receiverPublicKeyHex) return { status: "pending" };
  return { status: "accepted", receiverPublicKeyHex: data.receiverPublicKeyHex };
}

export async function submitEncryptedVault(
  sessionId: string,
  sourcePublicKeyHex: string,
  encryptedPayload: string
): Promise<void> {
  const res = await fetch(`/api/pair/${encodeURIComponent(sessionId)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sourcePublicKeyHex, encryptedPayload })
  });
  if (!res.ok) throw new Error(`pair-send-submit-failed-${res.status}`);
}

export function encryptVaultForReceiver(
  keypair: PairKeypair,
  receiverPublicKeyHex: string,
  vault: unknown,
  masterPassword: string,
  walletAddress?: string,
  licenseKey?: string,
  secretKey?: string
): string {
  const sharedSecret = derivePairSecret(keypair.privateKey, receiverPublicKeyHex);
  const payload = buildPairSendPayload(
    vault,
    masterPassword,
    pairAuthType(masterPassword),
    walletAddress,
    licenseKey,
    secretKey
  );
  return encryptForPair(JSON.stringify(payload), sharedSecret);
}
