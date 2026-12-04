import { dirname } from "node:path";
import { decryptVault, encryptVault, parseVault, serializeVault, type Vault } from "@vaultkeepr/core";
import { readTextFileOrNull, writePrivateFile } from "./config";
import { payloadKeyMaterial, type PairedIdentity } from "./identity";
import { bufferToHex, derivePayloadKey, hexToBuffer } from "./vault-codec";
import { writeVaultSummary } from "./vault-summary";

interface SealedBlock {
  ciphertext: string;
  nonce: string;
  commitment: string;
}

interface LocalVaultFile {
  version: 1;
  salt: string;
  vault: SealedBlock;
  /** Last state shared with the remote: the base of the three-way merge. */
  base: SealedBlock | null;
  savedAt: number;
}

export interface StoredVault {
  vault: Vault;
  base: Vault | null;
  savedAt: number;
}

export function emptyVault(now: number = Date.now()): Vault {
  return {
    version: 1,
    createdAt: new Date(now).toISOString(),
    entries: [],
    folders: []
  };
}

function seal(vault: Vault, key: Uint8Array): SealedBlock {
  // The key is shared by both envelopes, so it must not be wiped by the first call.
  const encrypted = encryptVault(serializeVault(vault), new Uint8Array(key), {
    wipeKeyAfterUse: false
  });
  return {
    ciphertext: encrypted.ciphertext,
    nonce: encrypted.nonce,
    commitment: encrypted.commitment ?? ""
  };
}

function open(block: SealedBlock, key: Uint8Array): Vault {
  const plaintext = decryptVault(
    {
      ciphertext: block.ciphertext,
      nonce: block.nonce,
      commitment: block.commitment,
      version: 2
    },
    new Uint8Array(key)
  );
  if (typeof plaintext !== "string") {
    throw new Error("local vault unreadable (unexpected binary format)");
  }
  return parseVault(plaintext);
}

/**
 * Seals the local vault at rest with the same key material as the sync
 * payload. The file sits next to the identity and is never the only copy of
 * the vault: the remote payload and the phone remain the sources of truth.
 */
export async function saveLocalVault(
  path: string,
  identity: PairedIdentity,
  stored: { vault: Vault; base: Vault | null },
  now: number = Date.now()
): Promise<void> {
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const key = await derivePayloadKey(payloadKeyMaterial(identity), salt);
  try {
    const file: LocalVaultFile = {
      version: 1,
      salt: bufferToHex(salt),
      vault: seal(stored.vault, key),
      base: stored.base ? seal(stored.base, key) : null,
      savedAt: now
    };
    await writePrivateFile(path, `${JSON.stringify(file)}\n`);
  } finally {
    key.fill(0);
  }
  // Derived, non-secret projection consumed by `vaultkeeper-agent` staleness
  // warnings. Best-effort: the sealed vault is the source of truth, so a
  // failure here must never fail the save.
  try {
    await writeVaultSummary(dirname(path), stored.vault, now);
  } catch {
    // ignored on purpose
  }
}

/** Loads the local vault; null when this machine has none yet (just paired). */
export async function loadLocalVault(
  path: string,
  identity: PairedIdentity
): Promise<StoredVault | null> {
  const raw = await readTextFileOrNull(path);
  if (raw === null) return null;
  const data = JSON.parse(raw) as Partial<LocalVaultFile> | null;
  if (
    typeof data !== "object" ||
    data === null ||
    data.version !== 1 ||
    typeof data.salt !== "string" ||
    typeof data.vault !== "object" ||
    data.vault === null
  ) {
    throw new Error("invalid local vault: run `vaultkeepr pair` again");
  }
  const key = await derivePayloadKey(payloadKeyMaterial(identity), hexToBuffer(data.salt));
  try {
    const vault = open(data.vault as SealedBlock, key);
    const base = data.base ? open(data.base as SealedBlock, key) : null;
    return { vault, base, savedAt: typeof data.savedAt === "number" ? data.savedAt : 0 };
  } finally {
    key.fill(0);
  }
}