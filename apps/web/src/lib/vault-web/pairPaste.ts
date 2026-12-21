import {
  decryptFromPair,
  derivePairSecret,
  parsePairPayload,
  parsePairSendUri,
  parsePairUri,
  parseVault,
  threeWayMerge,
  type PairKeypair,
  type Vault
} from "@vaultkeepr/core";

export const PAIR_PASTE_MAX_PAYLOAD_CHARS = 5 * 1024 * 1024 * 2;
export const PAIR_PASTE_POLL_INTERVAL_MS = 1_500;
export const PAIR_PASTE_POLL_TIMEOUT_MS = 60_000;

export type PairPasteCodeKind = "send" | "receive-offer";

export interface PairPasteCode {
  kind: PairPasteCodeKind;
  sessionId: string;
  publicKeyHex: string;
}

export function parsePastedPairCode(raw: string): PairPasteCode | null {
  const uri = raw.trim();
  if (!uri) return null;
  const send = parsePairSendUri(uri);
  if (send) return { kind: "send", sessionId: send.sessionId, publicKeyHex: send.publicKeyHex };
  const offer = parsePairUri(uri);
  if (offer) return { kind: "receive-offer", sessionId: offer.sessionId, publicKeyHex: offer.publicKeyHex };
  return null;
}

export async function acceptSendSession(sessionId: string, receiverPublicKeyHex: string): Promise<boolean> {
  const res = await fetch(`/api/pair/${encodeURIComponent(sessionId)}/accept`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ receiverPublicKeyHex })
  });
  if (res.status === 404 || res.status === 410) return false;
  if (!res.ok) throw new Error(`pair-paste-accept-failed-${res.status}`);
  return true;
}

export function decryptReceivedPairVault(
  keypair: PairKeypair,
  encryptedPayload: string,
  sourcePublicKeyHex: string
): Vault {
  const sharedSecret = derivePairSecret(keypair.privateKey, sourcePublicKeyHex);
  const json = decryptFromPair(encryptedPayload, sharedSecret);
  const payload = parsePairPayload(json);
  return parseVault(JSON.stringify(payload.vault));
}

export function mergeReceivedVault(local: Vault, received: Vault): Vault {
  const merged = threeWayMerge(local, local, received);
  if (received.secretKey) {
    merged.secretKey = received.secretKey;
  } else if (local.secretKey) {
    merged.secretKey = local.secretKey;
  } else {
    delete merged.secretKey;
  }
  return merged;
}
