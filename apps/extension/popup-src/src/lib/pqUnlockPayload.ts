/**
 * Opens a pasted vault payload for the dev PQ migration panel.
 *
 * Three shapes reach this function:
 * - a sync payload written by this extension (`version: 4`, `salt`, no envelope);
 * - an encrypted export from this extension (`version: 2`, `salt`, no envelope,
 *   plaintext wraps the vault in `{ vault, secretKey? }`), or `version: 3` for the
 *   same payload with a recovery slot, whose vault ciphertext is identical to a
 *   version 2 one;
 * - an envelope payload from a PQ-enabled client (`version: 2`/`5`, `saltHex`,
 *   `envelope`), which `openVaultPayloadOnMobile` knows how to open.
 *
 * The password-key shapes have no envelope, so they are decrypted with the key
 * derived from the password. Before this module existed the panel called
 * `openVaultPayloadOnMobile` for every shape and refused the first two with
 * `Invalid vault payload: missing ciphertext or envelope`, i.e. every payload
 * the extension itself writes.
 *
 * Nothing here logs a password, a key or a ciphertext.
 */
import {
  decryptVault,
  deriveKeyFromPasswordArgon2,
  openVaultPayloadOnMobile,
  serializeVault
} from "@vaultkeepr/core";
import { hexToBytes } from "@noble/hashes/utils.js";

export interface UnlockedPastedPayload {
  passwordKey: Uint8Array;
  vaultJson: string;
}

interface PastedPayload {
  salt?: string;
  saltHex?: string;
  version?: number;
  ciphertext?: string;
  nonce?: string;
  commitment?: string;
  envelope?: unknown;
}

export async function unlockPastedPayload(
  payloadText: string,
  password: string
): Promise<UnlockedPastedPayload> {
  const payload = JSON.parse(payloadText) as PastedPayload;
  const saltHex = payload.saltHex ?? payload.salt;
  if (typeof saltHex !== "string" || saltHex.length === 0) {
    throw new Error("Payload sans sel");
  }

  if (payload.envelope) {
    const opened = await openVaultPayloadOnMobile(
      payloadText,
      password,
      saltHex,
      async (pwd, salt) => deriveKeyFromPasswordArgon2(pwd, salt)
    );
    return { passwordKey: opened.passwordKey, vaultJson: serializeVault(opened.vault) };
  }

  if (!payload.ciphertext || !payload.nonce) {
    throw new Error("Payload sans coffre chiffré : ni enveloppe ni ciphertext");
  }
  const passwordKey = await deriveKeyFromPasswordArgon2(password, hexToBytes(saltHex));
  const plaintext = decryptVault(
    {
      ciphertext: payload.ciphertext,
      nonce: payload.nonce,
      commitment: payload.commitment,
      version: payload.version ?? 4
    },
    passwordKey,
    { wipeKeyAfterUse: false }
  );
  const text = typeof plaintext === "string" ? plaintext : new TextDecoder().decode(plaintext);
  let vaultJson = text;
  try {
    const parsed = JSON.parse(text) as { vault?: unknown };
    if (parsed && typeof parsed.vault === "string") vaultJson = parsed.vault;
  } catch {
    // A sync payload is the serialized vault itself, not a JSON wrapper.
  }
  return { passwordKey, vaultJson };
}
