import { encryptVault, decryptVault } from "./crypto";
import { deriveKeyFromPasswordArgon2, generateSaltArgon2, type Argon2Options } from "./kdf-argon2";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import type { Vault } from "./types";
import { serializeVault, parseVault } from "./vault";

const ENCRYPTED_EXPORT_FORMAT = "vault-keeper-encrypted";
const ENCRYPTED_EXPORT_VERSION = 2;
// Version 3 is the same payload plus a `recovery` slot: the backup-password envelope of the
// vault it protects. It is written only for user-facing backup files, never for the blob that
// sync or IPFS carries, so nothing about the recovery path ever leaves the device.
const RECOVERY_EXPORT_VERSION = 3;
const SUPPORTED_EXPORT_VERSIONS = new Set<number>([ENCRYPTED_EXPORT_VERSION, RECOVERY_EXPORT_VERSION]);
const RECOVERY_SLOT_FORMAT = "vault-keeper-recovery";
const RECOVERY_SLOT_VERSION = 1;

export const RECOVERY_ENTRY_ID = "__recovery__";

// New backup passwords must reach this length. Older, shorter ones keep working: the check only
// runs when one is created, never on import or unlock.
export const MIN_BACKUP_PASSWORD_LENGTH = 12;

export interface RecoverySlot {
  format: string;
  version: number;
  // A full `vault-keeper-encrypted` payload (the backup-password envelope) kept as text so it is
  // byte-identical to the copy the device already stores.
  envelope: string;
}

export interface EncryptedExportPayload {
  version: number;
  format: string;
  salt: string;
  nonce: string;
  ciphertext: string;
  commitment?: string;
  exportedAt?: string;

  secretKey?: string;

  kdf?: {name: string;t: number;m: number;p: number;dkLen: number;};

  recovery?: RecoverySlot;
}


export async function exportEncryptedVault(vault: Vault, password: string, secretKey?: string, argon2Opts?: Argon2Options, precomputed?: {key: Uint8Array;salt: Uint8Array;}): Promise<string> {






  const salt = precomputed?.salt ?? generateSaltArgon2();
  const key = precomputed?.key ?? (await deriveKeyFromPasswordArgon2(password, salt, argon2Opts));




  const plaintext = JSON.stringify({
    vault: serializeVault(vault),
    ...(secretKey ? { secretKey } : {})
  });
  const encrypted = encryptVault(plaintext, key);
  const payload: EncryptedExportPayload = {
    version: ENCRYPTED_EXPORT_VERSION,
    format: ENCRYPTED_EXPORT_FORMAT,
    salt: bytesToHex(salt),
    nonce: encrypted.nonce,
    ciphertext: encrypted.ciphertext,
    commitment: encrypted.commitment,
    exportedAt: new Date().toISOString(),


    kdf: {
      name: "argon2id",
      t: argon2Opts?.t ?? 3,
      m: argon2Opts?.m ?? 65536,
      p: argon2Opts?.p ?? 4,
      dkLen: argon2Opts?.dkLen ?? 32
    }
  };
  return JSON.stringify(payload, null, 2);
}


export function validateBackupPassword(password: string): void {
  if (password.trim().length < MIN_BACKUP_PASSWORD_LENGTH) {
    throw new Error(
      `Le mot de passe de secours doit contenir au moins ${MIN_BACKUP_PASSWORD_LENGTH} caractères.`
    );
  }
}

export function isBackupPasswordLongEnough(password: string): boolean {
  return password.trim().length >= MIN_BACKUP_PASSWORD_LENGTH;
}

/**
 * Builds the backup-password envelope: a one-entry mini-vault holding the vault password itself,
 * encrypted with the backup password (Argon2id, same parameters as any other export). The vault
 * secret key travels with it, so a restore also brings back the sync identity.
 */
export async function buildRecoveryEnvelope(
vaultSecret: string,
backupPassword: string,
secretKey?: string,
argon2Opts?: Argon2Options)
: Promise<string> {
  const backup = backupPassword.trim();
  validateBackupPassword(backup);
  if (!vaultSecret) throw new Error("Secret de coffre manquant pour l'enveloppe de récupération.");
  const recoveryVault: Vault = {
    version: 1,
    createdAt: new Date().toISOString(),
    entries: [{ id: RECOVERY_ENTRY_ID, username: RECOVERY_ENTRY_ID, password: vaultSecret, url: "" }],
    folders: []
  };
  return exportEncryptedVault(recoveryVault, backup, secretKey, argon2Opts);
}

/**
 * Reads the vault secret out of a backup-password envelope. Throws on a wrong password or on an
 * envelope that is not a recovery envelope: callers must not treat a failure as a partial success.
 */
export async function readRecoverySecret(
envelopeJson: string,
backupPassword: string,
argon2Opts?: Argon2Options)
: Promise<{secret: string;secretKey?: string;}> {
  const result = await importEncryptedVault(envelopeJson, backupPassword.trim(), argon2Opts);
  const entry = (result.vault.entries ?? []).find((e) => e?.id === RECOVERY_ENTRY_ID);
  const secret = entry?.password;
  if (typeof secret !== "string" || secret.length === 0) {
    throw new Error("Enveloppe de récupération invalide.");
  }
  return { secret, secretKey: result.secretKey };
}

/**
 * Turns a normal export payload into a version 3 backup file carrying the recovery slot. The
 * ciphertext, salt and KDF parameters are left untouched: only the version tag and the slot are
 * added, so the file keeps opening with the password it was written for.
 */
export function attachRecoveryEnvelope(payloadJson: string, envelopeJson: string): string {
  const payload = JSON.parse(String(payloadJson).trim()) as EncryptedExportPayload;
  if (!isWritablePayload(payload)) {
    throw new Error("Format d'export chiffré invalide.");
  }
  const envelope = String(envelopeJson).trim();
  let inner: EncryptedExportPayload;
  try {
    inner = JSON.parse(envelope) as EncryptedExportPayload;
  } catch {
    throw new Error("Enveloppe de récupération invalide.");
  }
  // Never write a backup file whose recovery slot nobody can open.
  if (!isWritablePayload(inner) || !SUPPORTED_EXPORT_VERSIONS.has(inner.version)) {
    throw new Error("Enveloppe de récupération invalide.");
  }
  const next: EncryptedExportPayload = {
    ...payload,
    version: RECOVERY_EXPORT_VERSION,
    recovery: { format: RECOVERY_SLOT_FORMAT, version: RECOVERY_SLOT_VERSION, envelope }
  };
  return JSON.stringify(next, null, 2);
}

function isWritablePayload(payload: EncryptedExportPayload | null | undefined): boolean {
  return Boolean(
    payload &&
    payload.format === ENCRYPTED_EXPORT_FORMAT &&
    payload.salt &&
    payload.nonce &&
    payload.ciphertext
  );
}

/** True when the payload carries a recovery slot, whatever its state. */
export function hasRecoverySlot(jsonStr: string): boolean {
  try {
    const data = JSON.parse(jsonStr.trim()) as EncryptedExportPayload;
    return Boolean(data?.recovery?.envelope);
  } catch {
    return false;
  }
}

/**
 * Returns the backup-password envelope carried by a version 3 backup file, or null when the
 * payload has no usable slot. A device restoring such a file keeps that envelope locally so the
 * backup password that opened the file keeps opening the vault stored on this device.
 */
export function readRecoverySlotEnvelope(jsonStr: string): string | null {
  try {
    const data = JSON.parse(jsonStr.trim()) as EncryptedExportPayload;
    if (data?.version !== RECOVERY_EXPORT_VERSION) return null;
    const envelope = data?.recovery?.envelope;
    if (typeof envelope !== "string" || envelope.length === 0) return null;
    return isEncryptedExport(envelope) ? envelope : null;
  } catch {
    return null;
  }
}

export async function exportEncryptedVaultWithRecovery(
vault: Vault,
password: string,
secretKey?: string,
argon2Opts?: Argon2Options,
precomputed?: {key: Uint8Array;salt: Uint8Array;},
recoveryEnvelope?: string)
: Promise<string> {
  const payload = await exportEncryptedVault(vault, password, secretKey, argon2Opts, precomputed);
  return recoveryEnvelope ? attachRecoveryEnvelope(payload, recoveryEnvelope) : payload;
}

export function isEncryptedExport(jsonStr: string): boolean {
  try {
    const data = JSON.parse(jsonStr.trim()) as {format?: string;};
    return data?.format === ENCRYPTED_EXPORT_FORMAT;
  } catch {
    return false;
  }
}


export interface EncryptedImportResult {
  vault: Vault;

  secretKey?: string;

  /**
   * Set only when the file was opened through its recovery slot, that is when the caller typed the
   * backup password instead of the vault password. It is the vault password the restored vault must
   * be sealed with; a caller that ignores it would re-encrypt the vault under the backup password.
   */
  recoveredPassword?: string;
}

export async function importEncryptedVault(
encryptedJson: string,
password: string,
argon2Opts?: Argon2Options,
precomputed?: {key: Uint8Array;salt?: Uint8Array;}): Promise<EncryptedImportResult> {
  const payload = JSON.parse(encryptedJson.trim()) as EncryptedExportPayload;
  if (payload?.format !== ENCRYPTED_EXPORT_FORMAT || !payload.salt || !payload.nonce || !payload.ciphertext) {
    throw new Error("Format d'export chiffré invalide.");
  }
  // Versions 2 and 3 are readable. Version 3 only adds a recovery slot; the vault ciphertext in it
  // is the very same construction as version 2. Any other version is refused explicitly rather
  // than decrypted as if this build knew it. A version 2 file keeps importing exactly as before.
  if (!SUPPORTED_EXPORT_VERSIONS.has(payload.version)) {
    throw new Error(`Version d'export chiffré non supportée (${String(payload.version)}).`);
  }
  const salt = hexToBytes(payload.salt);



  const effectiveOpts: Argon2Options = payload.kdf ?
  { t: payload.kdf.t, m: payload.kdf.m, p: payload.kdf.p, dkLen: payload.kdf.dkLen } :
  argon2Opts ?? {};

  // A caller that already ran the KDF (mobile WebView, for speed) passes its key. That key belongs to
  // the typed password only: the recovery fallback must derive fresh from the recovered password.
  const decryptWith = async (secret: string, usePrecomputedKey: boolean): Promise<EncryptedImportResult> => {
    const key = usePrecomputedKey && precomputed?.key ?
    precomputed.key :
    await deriveKeyFromPasswordArgon2(secret, precomputed?.salt ?? salt, effectiveOpts);
    const plaintext = decryptVault(
      {
        ciphertext: payload.ciphertext,
        nonce: payload.nonce,
        commitment: payload.commitment,
        version: payload.commitment ? 2 : 1
      },
      key
    );


    let vaultData: string = plaintext as string;
    let secretKey: string | undefined = payload.secretKey;
    try {
      const parsed = JSON.parse(plaintext as string);
      if (parsed && typeof parsed === "object" && "vault" in parsed) {
        vaultData = parsed.vault;
        secretKey = parsed.secretKey ?? payload.secretKey;
      }
    } catch {

    }
    const vault = parseVault(vaultData);
    return { vault, secretKey };
  };

  try {
    return await decryptWith(password, true);
  } catch (primaryError) {
    // The typed password did not open the file itself. On a version 3 file it may be the backup
    // password instead: the recovery slot then yields the vault password. Nothing is written or
    // returned unless the whole chain succeeds, so a failure here stays a failure.
    const slot = payload.recovery;
    const fallbackAllowed =
      payload.version === RECOVERY_EXPORT_VERSION &&
      slot?.format === RECOVERY_SLOT_FORMAT &&
      typeof slot.envelope === "string" &&
      slot.envelope.length > 0;
    if (!fallbackAllowed) throw primaryError;
    let recovered: {secret: string;secretKey?: string;};
    try {
      recovered = await readRecoverySecret(slot.envelope, password, argon2Opts);
    } catch {
      // Keep the original message: from the caller's side the typed password is simply wrong.
      throw primaryError;
    }
    const result = await decryptWith(recovered.secret, false);
    return {
      ...result,
      secretKey: result.secretKey ?? recovered.secretKey,
      recoveredPassword: recovered.secret
    };
  }
}