import {
  bytesToHex,
  decryptVault,
  deriveKeyFromPasswordArgon2,
  deriveKeyFromPasswordAndSignatureArgon2,
  encryptVault,
  generateSaltArgon2,
  hexToBytes,
  parseVault,
  serializeVault,
  PAYLOAD_VERSION_CURRENT,
  PAYLOAD_VERSION_V2,
  PAYLOAD_VERSION_V5,
  PublishedPayloadError,
  parsePublishedPayload,
  type Vault
} from "@vaultkeepr/core";

/**
 * Highest published payload version this build reads. The web app opens v5
 * through `cryptoOrchestration`, so it accepts it here; a newer blob is
 * refused as an update request rather than as a corrupt payload.
 */
export const MAX_PUBLISHED_PAYLOAD_VERSION = PAYLOAD_VERSION_V5;

/**
 * One door for every published payload this app reads. The format rules live
 * in `@vaultkeepr/core` (`parsePublishedPayload`); this keeps the web's error
 * codes (`sync-payload-invalid`) but attaches the refusal code and the
 * announced version so callers can tell an update request from a bad vault.
 */
export function readPublishedPayload(raw: unknown) {
  try {
    return parsePublishedPayload(raw, { maxVersion: MAX_PUBLISHED_PAYLOAD_VERSION });
  } catch (error) {
    if (!(error instanceof PublishedPayloadError)) throw error;
    const wrapped = new Error(
      error.code === "version-too-new" ? "sync-payload-version-too-new" : "sync-payload-invalid"
    ) as Error & { code?: string; payloadVersion?: number };
    wrapped.code = error.code;
    if (error.version !== undefined) wrapped.payloadVersion = error.version;
    throw wrapped;
  }
}

export interface SyncPayload {
  ciphertext: string;
  nonce: string;
  salt: string;
  commitment: string;
  version: number;
  updatedAt: number;
}

export async function buildSyncPayload(
  secret: string,
  vault: Vault,
  accountKey?: string | null
): Promise<{ payloadStr: string; updatedAt: number }> {
  const salt = generateSaltArgon2();
  // Same rule as the extension and the mobile apps: a stored vault secret key is the sync key,
  // otherwise the account key already held by joined devices, otherwise the session password.
  // The legacy envelope carries that stable key so an heir can open a payload published later,
  // with a new salt or after a password change.
  const keySecret = vault.secretKey || accountKey || secret;
  const key = deriveKeyFromPasswordArgon2(keySecret, salt);
  const encrypted = encryptVault(serializeVault(vault), key, { wipeKeyAfterUse: false });
  if (!encrypted.commitment) {
    throw new Error("sync-payload-invalid");
  }
  const updatedAt = Date.now();
  const payload: SyncPayload = {
    ciphertext: encrypted.ciphertext,
    nonce: encrypted.nonce,
    salt: bytesToHex(salt),
    commitment: encrypted.commitment,
    version: PAYLOAD_VERSION_CURRENT,
    updatedAt
  };
  return { payloadStr: JSON.stringify(payload), updatedAt };
}

export type SyncPayloadKeySource = "session" | "secretKey" | "signature";

export async function decryptSyncPayload(
  secret: string,
  raw: string,
  secretKey?: string | null,
  signature?: string | null
): Promise<{ vault: Vault; updatedAt: number; openedWith: SyncPayloadKeySource }> {
  const stored = JSON.parse(raw) as Partial<SyncPayload>;
  const payload = readPublishedPayload(stored);
  if (!payload.salt) {
    throw new Error("sync-payload-invalid");
  }
  const updatedAt = typeof stored.updatedAt === "number" ? stored.updatedAt : 0;
  const salt = hexToBytes(payload.salt);
  const ev = {
    ciphertext: payload.ciphertext,
    nonce: payload.nonce,
    commitment: payload.commitment,
    version: payload.version ?? PAYLOAD_VERSION_V2
  };

  // Même chaîne de candidats que l'extension (vault-sync.js) : les payloads
  // publiés avec délégation wallet utilisent le schéma V3 secret + signature.
  const keyCandidates: Array<{ source: SyncPayloadKeySource; key: Uint8Array }> = [
    { source: "session", key: await deriveKeyFromPasswordArgon2(secret, salt) }
  ];
  if (secretKey) {
    keyCandidates.push({ source: "secretKey", key: await deriveKeyFromPasswordArgon2(secretKey, salt) });
  }
  if (signature) {
    const cleanSig = signature.replace(/^0x/i, "").toLowerCase();
    if (cleanSig.length >= 128) {
      keyCandidates.push({
        source: "signature",
        key: await deriveKeyFromPasswordAndSignatureArgon2(
          secret,
          "0x" + cleanSig.slice(0, 128),
          salt
        )
      });
    }
  }

  console.warn(
    "[VK-sync] decrypt payload version:",
    payload.version,
    "| candidates:",
    keyCandidates.length,
    "| secretKey:", secretKey ? "present" : "null",
    "| signature:", signature ? "present" : "null",
    "| secret type:", /^[0-9a-fA-F]{64}$/.test(secret) ? "hex64(prf/sk?)" : "password-like"
  );

  let lastError: unknown = null;
  for (let index = 0; index < keyCandidates.length; index += 1) {
    const { key, source } = keyCandidates[index];
    try {
      const vaultJson = decryptVault(ev, key, { wipeKeyAfterUse: false });
      if (typeof vaultJson !== "string") throw new Error("sync-payload-invalid");
      console.warn("[VK-sync] decrypt OK with candidate", index);
      return { vault: parseVault(vaultJson), updatedAt, openedWith: source };
    } catch (e) {
      console.warn(
        "[VK-sync] candidate",
        index,
        "failed:",
        e instanceof Error ? e.message.slice(0, 60) : e
      );
      lastError = e;
    }
  }
  throw lastError ?? new Error("sync-payload-invalid");
}