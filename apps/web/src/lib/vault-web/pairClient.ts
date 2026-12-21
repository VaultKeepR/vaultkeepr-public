import {
  buildPairUri,
  generatePairKeypair,
  type PairKeypair
} from "@vaultkeepr/core";

export interface PairingRequest {
  uri: string;
  sessionId: string;
  expiresAt: number;
  keypair: PairKeypair;
}

export interface PairPollResult {
  status: "pending" | "received" | "expired";
  encryptedPayload?: string;
  sourcePublicKeyHex?: string;
}

const DEVICE_NAME_MAX = 100;

export async function startPairingRequest(deviceName: string): Promise<PairingRequest> {
  const keypair = generatePairKeypair();
  const res = await fetch("/api/pair", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      publicKeyHex: keypair.publicKeyHex,
      deviceName: deviceName.slice(0, DEVICE_NAME_MAX),
      mode: "receive"
    })
  });
  if (!res.ok) throw new Error(`pair-create-failed-${res.status}`);
  const { sessionId, expiresAt } = (await res.json()) as { sessionId: string; expiresAt: number };
  return { uri: buildPairUri(sessionId, keypair.publicKeyHex), sessionId, expiresAt, keypair };
}

export async function pollPairingOnce(keypair: PairKeypair, sessionId: string): Promise<PairPollResult> {
  const res = await fetch(`/api/pair/${encodeURIComponent(sessionId)}/status`);
  if (res.status === 404 || res.status === 410) return { status: "expired" };
  if (!res.ok) throw new Error(`pair-poll-failed-${res.status}`);
  const result = (await res.json()) as {
    completed: boolean;
    sourcePublicKeyHex?: string;
    encryptedPayload?: string;
  };
  if (!result.completed) return { status: "pending" };
  return {
    status: "received",
    encryptedPayload: result.encryptedPayload,
    sourcePublicKeyHex: result.sourcePublicKeyHex
  };
}