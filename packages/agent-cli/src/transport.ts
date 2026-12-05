import { appendFile, chmod } from "node:fs/promises";
import {
  buildPairUri,
  derivePairSecret,
  decryptFromPair,
  generatePairKeypair,
  type AgentMandateFile,
  type AgentMandateRequest,
  type PairKeypair
} from "@vaultkeepr/core";

import { stripTrailingSlashes } from "./text";

/** Same default as the extension's pair flow (`PairQrCode.tsx`). */
export const DEFAULT_API_BASE = "https://app.vaultkeepr.xyz";

export interface PairSessionCreated {
  sessionId: string;
  expiresAt: number;
}

export interface PairStatus {
  completed: boolean;
  expiresAt?: number;
  sourcePublicKeyHex?: string;
  encryptedPayload?: string;
}

export interface PairTransport {
  /**
   * `request` is the optional mandate request carried by the QR (option A).
   * It is sent to the relay with the session so the phone can pre-fill its
   * emission screen; it is never a secret and is validated server-side.
   */
  createSession(
    publicKeyHex: string,
    deviceName: string,
    request?: AgentMandateRequest
  ): Promise<PairSessionCreated>;
  /** `null` means the session is gone (expired, consumed or unknown). */
  pollStatus(sessionId: string): Promise<PairStatus | null>;
}

export type FetchLike = (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string }
) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

/** Thin client over the existing `apps/web` pair endpoints, unchanged. */
export function createHttpTransport(
  apiBase: string,
  fetchImpl: FetchLike
): PairTransport {
  const base = stripTrailingSlashes(apiBase);

  return {
    async createSession(
      publicKeyHex: string,
      deviceName: string,
      request?: AgentMandateRequest
    ) {
      const res = await fetchImpl(`${base}/api/pair`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          publicKeyHex,
          deviceName,
          mode: "receive",
          ...(request === undefined ? {} : { request })
        })
      });
      if (!res.ok) {
        throw new Error(`pairing session creation refused (HTTP ${res.status})`);
      }
      const body = (await res.json()) as Partial<PairSessionCreated>;
      if (
        typeof body.sessionId !== "string" ||
        typeof body.expiresAt !== "number"
      ) {
        throw new Error("invalid pairing session response");
      }
      return { sessionId: body.sessionId, expiresAt: body.expiresAt };
    },

    async pollStatus(sessionId: string) {
      const res = await fetchImpl(
        `${base}/api/pair/${encodeURIComponent(sessionId)}/status`
      );
      if (res.status === 404 || res.status === 410) return null;
      if (!res.ok) {
        throw new Error(`statut de session pair illisible (HTTP ${res.status})`);
      }
      const body = (await res.json()) as Partial<PairStatus>;
      return {
        completed: body.completed === true,
        expiresAt: typeof body.expiresAt === "number" ? body.expiresAt : undefined,
        sourcePublicKeyHex:
          typeof body.sourcePublicKeyHex === "string"
            ? body.sourcePublicKeyHex
            : undefined,
        encryptedPayload:
          typeof body.encryptedPayload === "string"
            ? body.encryptedPayload
            : undefined
      };
    }
  };
}

export function makePairUri(sessionId: string, publicKeyHex: string): string {
  return buildPairUri(sessionId, publicKeyHex);
}

export function generateAgentKeypair(): PairKeypair {
  return generatePairKeypair();
}

function isMandateFile(value: unknown): value is AgentMandateFile {
  const data = value as AgentMandateFile | null;
  return (
    typeof data === "object" &&
    data !== null &&
    data.version === 1 &&
    data.kind === "agent-mandate" &&
    typeof data.issuerPublicKey === "string" &&
    typeof data.box === "string"
  );
}

/**
 * Wire contract with the phone (P3). Two accepted shapes, both carried in
 * `encryptedPayload` of the pair status:
 *  1. the plain `AgentMandateFile` JSON — the mandate box is already sealed to
 *     the agent key, so the relay never sees cleartext;
 *  2. the same JSON, pair-encrypted with `encryptForPair` (the convention every
 *     other pair client uses), decrypted here with `derivePairSecret`.
 */
export function extractMandateFile(
  status: PairStatus,
  agentPrivateKey: Uint8Array
): AgentMandateFile {
  const payload = status.encryptedPayload;
  if (typeof payload !== "string" || payload.length === 0) {
    throw new Error("no mandate received in the pairing session");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    parsed = undefined;
  }

  if (isMandateFile(parsed)) return parsed;

  const sourcePublicKeyHex = status.sourcePublicKeyHex;
  if (typeof sourcePublicKeyHex !== "string") {
    throw new Error("unreadable received mandate: neither mandate JSON nor encrypted session");
  }

  let json: string;
  try {
    const secret = derivePairSecret(agentPrivateKey, sourcePublicKeyHex);
    json = decryptFromPair(payload, secret);
  } catch {
    throw new Error("unreadable received mandate: session decryption impossible");
  }

  let decrypted: unknown;
  try {
    decrypted = JSON.parse(json);
  } catch {
    throw new Error("unreadable received mandate: content is not JSON");
  }
  if (!isMandateFile(decrypted)) {
    throw new Error("unreadable received mandate: unrecognised format");
  }
  return decrypted;
}

/** One journal line: what ran and which environment keys carried a value. */
export interface AccessLogLine {
  ts: number;
  /** Command as typed, values never included (they are not argv material). */
  cmd: string[];
  /** Environment keys injected into the child. Never the values. */
  envKeys: string[];
}

/** Appends one JSONL line to the local access journal. Never a value. */
export async function appendAccessLog(
  logPath: string,
  line: AccessLogLine
): Promise<void> {
  await appendFile(logPath, `${JSON.stringify(line)}\n`, {
    encoding: "utf8",
    mode: 0o600
  });
  await chmod(logPath, 0o600);
}
