import {
  deriveKeyFromPasswordArgon2,
  encryptVault,
  decryptWithCandidates,
  isWrongPasswordError,
  parseVault,
  serializeVault,
  generateSaltArgon2,
  getChecksumAddress,
  PAYLOAD_VERSION_CURRENT,
  type DecryptCandidate,
  type EncryptedVault,
  type Vault
} from "@vaultkeepr/core";
import { detectPayloadFormat, importBinary, purgeTombstones, toVault } from "@vaultkeepr/sync";
import { accountForIdentity, payloadKeyMaterial, type PairedIdentity, type VaultAccount } from "./identity";

/**
 * Envelope written to IPFS by every client: `{ciphertext,nonce,salt,commitment,
 * version,updatedAt}`, sealed with Argon2id(payloadKeyMaterial, salt). Published
 * payloads from the CLI use exactly this shape so the extension and the mobile
 * apps keep reading them unchanged.
 */
export interface VaultPayloadEnvelope {
  ciphertext: string;
  nonce: string;
  salt: string;
  commitment: string;
  version: number;
  updatedAt: number;
}

export function bufferToHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

export function hexToBuffer(hex: string): Uint8Array {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) {
    throw new Error("hex invalide");
  }
  return new Uint8Array(Buffer.from(hex, "hex"));
}

/** Key sealing one payload: Argon2id(key material, salt), the clients' rule. */
export async function derivePayloadKey(
  keyMaterial: string,
  salt: Uint8Array
): Promise<Uint8Array> {
  return await deriveKeyFromPasswordArgon2(keyMaterial, salt);
}

/** Seals the vault as the wire envelope every client expects. */
export async function sealVaultPayload(
  vault: Vault,
  keyMaterial: string,
  now: number = Date.now()
): Promise<string> {
  const salt = generateSaltArgon2();
  const key = await derivePayloadKey(keyMaterial, salt);
  const plaintext = serializeVault(vault);
  const encrypted = encryptVault(plaintext, key);
  const envelope: VaultPayloadEnvelope = {
    ciphertext: encrypted.ciphertext,
    nonce: encrypted.nonce,
    salt: bufferToHex(salt),
    commitment: encrypted.commitment ?? "",
    version: PAYLOAD_VERSION_CURRENT,
    updatedAt: now
  };
  return JSON.stringify(envelope);
}

function parseEnvelope(raw: string): VaultPayloadEnvelope {
  const data = JSON.parse(raw) as Partial<VaultPayloadEnvelope> | null;
  if (
    typeof data !== "object" ||
    data === null ||
    typeof data.ciphertext !== "string" ||
    typeof data.nonce !== "string" ||
    typeof data.salt !== "string"
  ) {
    throw new Error("invalid remote payload (incomplete envelope)");
  }
  return {
    ciphertext: data.ciphertext,
    nonce: data.nonce,
    salt: data.salt,
    commitment: typeof data.commitment === "string" ? data.commitment : "",
    version: typeof data.version === "number" ? data.version : PAYLOAD_VERSION_CURRENT,
    updatedAt: typeof data.updatedAt === "number" ? data.updatedAt : 0
  };
}

function vaultFromPlaintext(plaintext: string | Uint8Array): { vault: Vault; format: "legacy" | "crdt" } {
  if (typeof plaintext !== "string") {
    const doc = purgeTombstones(importBinary(plaintext));
    return { vault: toVault(doc), format: "crdt" };
  }
  const format = detectPayloadFormat(plaintext);
  if (format === "crdt") {
    // A string CRDT payload is base64 (same convention as `detectPayloadFormat`).
    const bytes = new Uint8Array(
      Buffer.from(plaintext.replace(/-/g, "+").replace(/_/g, "/"), "base64")
    );
    const doc = purgeTombstones(importBinary(bytes));
    return { vault: toVault(doc), format: "crdt" };
  }
  return { vault: parseVault(plaintext), format: "legacy" };
}

export interface OpenedPayload {
  vault: Vault;
  updatedAt: number;
  format: "legacy" | "crdt";
  keyLabel: string;
}

/**
 * Opens a remote payload. The candidate walk mirrors the extension: the
 * password first, then the account secret key, then the legacy V3
 * password+signature derivation. A wrong candidate never stops the list.
 */
export async function openVaultPayload(
  raw: string,
  identity: PairedIdentity,
  options: { account?: VaultAccount; now?: number } = {}
): Promise<OpenedPayload> {
  const envelope = parseEnvelope(raw);
  const salt = hexToBuffer(envelope.salt);
  const encrypted: EncryptedVault = {
    ciphertext: envelope.ciphertext,
    nonce: envelope.nonce,
    commitment: envelope.commitment,
    version: envelope.commitment ? 2 : 1
  };

  const candidates: DecryptCandidate[] = [
    {
      label: "password-only (V4)",
      deriveKey: () => derivePayloadKey(identity.masterPassword, salt)
    }
  ];
  if (identity.secretKey) {
    candidates.push({
      label: "secret-key (V4)",
      deriveKey: () => derivePayloadKey(identity.secretKey as string, salt)
    });
  }
  const account = options.account ?? (await accountForIdentity(identity));
  candidates.push({
    label: "V3 password+signature fallback",
    deriveKey: async () => {
      const { deriveKeyFromPasswordAndSignatureArgon2 } = await import("@vaultkeepr/core");
      const message = `VaultKeepR:${getChecksumAddress(identity.address)}`;
      const signature = await account.signMessage({ message });
      return await deriveKeyFromPasswordAndSignatureArgon2(
        identity.masterPassword,
        signature,
        salt
      );
    }
  });

  try {
    const parsed = await decryptWithCandidates(encrypted, candidates, (plaintext, label) => ({
      ...vaultFromPlaintext(plaintext),
      keyLabel: label
    }));
    return { ...parsed, updatedAt: envelope.updatedAt };
  } catch (error) {
    if (isWrongPasswordError(error)) {
      throw new Error("remote vault decryption refused (unrecognised account key)");
    }
    throw new Error("remote vault decryption impossible");
  }
}

export { payloadKeyMaterial };