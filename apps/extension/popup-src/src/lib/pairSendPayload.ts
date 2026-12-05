import { isPrfEncryptedBlob } from "../../../lib/prf-password-crypto.js";

export interface PairSendVaultExtras {
  folders?: unknown[];
  documents?: unknown[];
  cloudFiles?: unknown[];
  cloudFolders?: unknown[];
}

export type PairSendPasswordResolution =
  | { status: "ok"; password: string }
  | { status: "prf-blob" };

export function buildPairSendVault(
  entries: unknown[],
  extras: PairSendVaultExtras
): Record<string, unknown> {
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    entries,
    folders: Array.isArray(extras.folders) ? extras.folders : [],
    documents: Array.isArray(extras.documents) ? extras.documents : [],
    cloudFiles: Array.isArray(extras.cloudFiles) ? extras.cloudFiles : [],
    cloudFolders: Array.isArray(extras.cloudFolders) ? extras.cloudFolders : []
  };
}

export function resolvePairSendPassword(
  cachedPassword: string | null,
  storedPrfValue: string | null | undefined
): PairSendPasswordResolution {
  if (cachedPassword) return { status: "ok", password: cachedPassword };
  if (
    storedPrfValue &&
    typeof storedPrfValue === "string" &&
    !isPrfEncryptedBlob(storedPrfValue)
  ) {
    return { status: "ok", password: storedPrfValue };
  }
  return { status: "prf-blob" };
}

export function pairAuthType(secret: string): "password" | "passkey" {
  return secret.length === 64 ? "passkey" : "password";
}
