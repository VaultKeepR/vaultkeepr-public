import { p256 } from "@noble/curves/nist.js";
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { randomBytes } from "@noble/ciphers/utils.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import type { VaultEntry } from "./types";

// Agent mandate v1: a phone seals a subset of already existing vault entries for an
// agent key pair. Same primitives as pair.ts / envelope.ts, no new dependency.

const AGENT_MANDATE_HKDF_INFO = utf8ToBytes("vaultkeepr-agent-mandate-v1");
const NONCE_LENGTH = 24;
const KEY_LENGTH = 32;

export const AGENT_MANDATE_KIND = "agent-mandate" as const;

/** 30 days, the default lifetime of an agent mandate. */
export const DEFAULT_AGENT_MANDATE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** Public, unencrypted part of a mandate: what the agent stores on disk. */
export interface AgentMandateFile {
  version: 1;
  kind: "agent-mandate";
  /** Ephemeral P256 public key of the issuer (uncompressed hex, 130 chars). */
  issuerPublicKey: string;
  /** hex(nonce || ciphertext) of the encrypted JSON payload. */
  box: string;
}

/**
 * One execution rule approved by the mandate owner: which binary may receive
 * this entry, and optionally which leading arguments the command must carry.
 *
 * The core only carries the rule; enforcement belongs to the executor (the
 * CLI), so that a mandate can be inspected without side effects.
 */
export interface AgentMandateAllowedCommand {
  /** Entry scoped by `scope.entries` this rule unlocks. */
  entryId: string;
  /** Binary name (`gh`) or absolute path. Exact match, resolved through PATH. */
  bin: string;
  /** Optional leading sub-command arguments, e.g. `["api"]`. */
  argvPrefix?: string[];
  /**
   * Optional domain allowlist for the HTTP broker (`vaultkeepr-agent-http`):
   * absolute URL origins, optionally with a path (`https://api.github.com`,
   * `https://api.stripe.com/v1`). When present, the broker refuses any URL
   * whose origin differs or whose path does not start with one of the entries.
   * Absent means the current behaviour (no restriction), so mandates issued
   * before this field existed stay valid.
   */
  allowedUrlPrefixes?: string[];
}

/** Decrypted mandate scope: entries plus the optional per-entry execution allowlist. */
export interface AgentMandateScope {
  entries: string[];
  allowedCommands?: AgentMandateAllowedCommand[];
}

/** Decrypted mandate payload. */
export interface AgentMandatePayload {
  version: 1;
  agent: string;
  scope: AgentMandateScope;
  issuedAt: number;
  expiresAt: number;
  entries: VaultEntry[];
}

export interface IssueAgentMandateOptions {
  agent: string;
  entries: VaultEntry[];
  ttlMs?: number;
  now?: number;
  /** Per-entry execution allowlist, copied verbatim into the payload. */
  allowedCommands?: AgentMandateAllowedCommand[];
}

export interface OpenAgentMandateOptions {
  now?: number;
}

function deriveMandateKey(
  myPrivateKey: Uint8Array,
  theirPublicKeyHex: string
): Uint8Array {
  const sharedPoint = p256.getSharedSecret(
    myPrivateKey,
    hexToBytes(theirPublicKeyHex)
  );
  return hkdf(
    sha256,
    sharedPoint.slice(1),
    undefined,
    AGENT_MANDATE_HKDF_INFO,
    KEY_LENGTH
  );
}

function sealMandate(key: Uint8Array, plaintext: string): string {
  const nonce = randomBytes(NONCE_LENGTH);
  const ciphertext = xchacha20poly1305(key, nonce).encrypt(
    utf8ToBytes(plaintext)
  );

  const combined = new Uint8Array(NONCE_LENGTH + ciphertext.length);
  combined.set(nonce);
  combined.set(ciphertext, NONCE_LENGTH);

  return bytesToHex(combined);
}

function unsealMandate(key: Uint8Array, boxHex: string): Uint8Array {
  const data = hexToBytes(boxHex);
  if (data.length < NONCE_LENGTH + 16) {
    throw new Error("Invalid agent mandate box: too short");
  }
  const nonce = data.slice(0, NONCE_LENGTH);
  const ciphertext = data.slice(NONCE_LENGTH);
  return xchacha20poly1305(key, nonce).decrypt(ciphertext);
}

function assertValidPublicKeyHex(publicKeyHex: string): void {
  if (typeof publicKeyHex !== "string" || !/^[0-9a-f]+$/i.test(publicKeyHex)) {
    throw new Error("invalid recipient public key");
  }
}

function isAllowedUrlPrefixes(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((prefix) => typeof prefix === "string" && prefix.trim() !== "")
  );
}

function isAllowedCommand(value: unknown): value is AgentMandateAllowedCommand {
  const rule = value as AgentMandateAllowedCommand | null;
  return (
    typeof rule === "object" &&
    rule !== null &&
    typeof rule.entryId === "string" &&
    typeof rule.bin === "string" &&
    rule.bin.trim() !== "" &&
    (rule.argvPrefix === undefined ||
      (Array.isArray(rule.argvPrefix) &&
        rule.argvPrefix.every((arg) => typeof arg === "string"))) &&
    // Optional and additive: an unknown-shaped domain allowlist is refused
    // rather than silently ignored.
    (rule.allowedUrlPrefixes === undefined ||
      isAllowedUrlPrefixes(rule.allowedUrlPrefixes))
  );
}

function assertPayloadShape(payload: unknown): asserts payload is AgentMandatePayload {
  const data = payload as AgentMandatePayload | null;
  const scope = data?.scope as AgentMandateScope | undefined;
  const valid =
    typeof data === "object" &&
    data !== null &&
    data.version === 1 &&
    typeof data.agent === "string" &&
    typeof data.issuedAt === "number" &&
    typeof data.expiresAt === "number" &&
    typeof scope === "object" &&
    scope !== null &&
    Array.isArray(scope.entries) &&
    scope.entries.every((id) => typeof id === "string") &&
    // Optional and additive: a v1 payload issued before the allowlist existed
    // stays valid, and an unknown-shaped allowlist is refused rather than
    // silently ignored.
    (scope.allowedCommands === undefined ||
      (Array.isArray(scope.allowedCommands) &&
        scope.allowedCommands.every(isAllowedCommand))) &&
    Array.isArray(data.entries) &&
    data.entries.every((entry) => typeof entry?.id === "string");

  if (!valid) {
    throw new Error("invalid mandate: unrecognised content");
  }
}

function copyAllowedCommands(
  commands: AgentMandateAllowedCommand[] | undefined
): AgentMandateAllowedCommand[] | undefined {
  if (commands === undefined) return undefined;
  return commands.map((command) => ({
    entryId: command.entryId,
    bin: command.bin,
    ...(command.argvPrefix === undefined
      ? {}
      : { argvPrefix: [...command.argvPrefix] }),
    ...(command.allowedUrlPrefixes === undefined
      ? {}
      : { allowedUrlPrefixes: [...command.allowedUrlPrefixes] })
  }));
}

/**
 * Seals the selected entries for the agent public key.
 * The issuer key is ephemeral: nothing long-lived is needed on the phone side.
 */
export function issueAgentMandate(
  recipientPublicKeyHex: string,
  opts: IssueAgentMandateOptions
): AgentMandateFile {
  assertValidPublicKeyHex(recipientPublicKeyHex);

  const now = opts.now ?? Date.now();
  const ttlMs = opts.ttlMs ?? DEFAULT_AGENT_MANDATE_TTL_MS;

  const entries = opts.entries.map((entry) => ({ ...entry }));
  const scopeIds = entries.map((entry) => entry.id);
  const allowedCommands = copyAllowedCommands(opts.allowedCommands);

  const payload: AgentMandatePayload = {
    version: 1,
    agent: opts.agent,
    scope:
      allowedCommands === undefined
        ? { entries: scopeIds }
        : { entries: scopeIds, allowedCommands },
    issuedAt: now,
    expiresAt: now + ttlMs,
    entries
  };

  const ephemeralPrivateKey = p256.utils.randomSecretKey();
  const ephemeralPublicKey = p256.getPublicKey(ephemeralPrivateKey, false);
  const key = deriveMandateKey(ephemeralPrivateKey, recipientPublicKeyHex);

  return {
    version: 1,
    kind: AGENT_MANDATE_KIND,
    issuerPublicKey: bytesToHex(ephemeralPublicKey),
    box: sealMandate(key, JSON.stringify(payload))
  };
}

/**
 * Opens a mandate with the agent private key; refuses expired mandates and any
 * entry that is not listed in `scope.entries`.
 */
export function openAgentMandate(
  file: AgentMandateFile,
  recipientPrivateKey: Uint8Array,
  opts: OpenAgentMandateOptions = {}
): AgentMandatePayload {
  if (
    typeof file !== "object" ||
    file === null ||
    file.version !== 1 ||
    file.kind !== AGENT_MANDATE_KIND ||
    typeof file.issuerPublicKey !== "string" ||
    typeof file.box !== "string"
  ) {
    throw new Error("invalid mandate: unrecognised format");
  }

  let payload: unknown;
  try {
    const key = deriveMandateKey(recipientPrivateKey, file.issuerPublicKey);
    payload = JSON.parse(
      new TextDecoder().decode(unsealMandate(key, file.box))
    );
  } catch {
    throw new Error("unreadable mandate: wrong agent key or altered content");
  }

  assertPayloadShape(payload);

  const now = opts.now ?? Date.now();
  if (!(payload.expiresAt > now)) {
    throw new Error("mandate expired");
  }

  const scope = new Set(payload.scope.entries);
  for (const entry of payload.entries) {
    if (!scope.has(entry.id)) {
      throw new Error("entry outside the mandate scope");
    }
  }

  return payload;
}

/**
 * Reads one entry of an opened mandate. Any entry id outside `scope.entries`
 * is refused, even if present in the payload.
 */
export function getMandateEntry(
  payload: AgentMandatePayload,
  entryId: string
): VaultEntry {
  if (!payload.scope.entries.includes(entryId)) {
    throw new Error("entry outside the mandate scope");
  }
  const entry = payload.entries.find((candidate) => candidate.id === entryId);
  if (!entry) {
    throw new Error("entry outside the mandate scope");
  }
  return entry;
}
