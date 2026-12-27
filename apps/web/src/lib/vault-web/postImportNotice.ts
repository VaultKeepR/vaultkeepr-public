import type { PrfWrappedPassword } from "./store";
import type { VaultEntryKind } from "./state";

export interface PostImportNoticeBlob {
  prfBlob?: PrfWrappedPassword | null;
  prfCredentials?: unknown[] | null;
  kdfMode?: "password" | "prf" | null;
}

export const POST_IMPORT_OFFER_EVENT = "vk-post-import-offer";

export type PostImportOfferBodyKey = "postImportNoticeCreated" | "postImportNoticeImported";

export type PostImportNoticeVariant = "create" | "import-passkey";

export function isWebPasskeySupported(): boolean {
  return typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator !== "undefined" && !!navigator.credentials?.create;
}

export function shouldShowPostImportNotice(blob: PostImportNoticeBlob | null, importSucceeded: boolean): boolean {
  return importSucceeded &&
    !blob?.prfBlob &&
    blob?.kdfMode !== "prf";
}

export function shouldShowPostImportOffer(blob: PostImportNoticeBlob | null, importSucceeded: boolean): boolean {
  return isWebPasskeySupported() && shouldShowPostImportNotice(blob, importSucceeded);
}

export function requestPostImportOffer(bodyKey: PostImportOfferBodyKey = "postImportNoticeCreated"): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(POST_IMPORT_OFFER_EVENT, { detail: { bodyKey } }));
}

/**
 * Plain vault creation keeps the existing "Secure this vault" notice.
 * Imports through pairing or a join code always ask to re-enroll the passkey
 * after import when no local passkey covers the imported vault.
 */
export function resolvePostImportNoticeVariant(
  entryKind: VaultEntryKind | undefined,
  blob: PostImportNoticeBlob | null
): PostImportNoticeVariant | null {
  if (!shouldShowPostImportNotice(blob, true)) return null;
  if (entryKind === "created") return "create";
  if (entryKind === "pair-import" || entryKind === "join-code") return "import-passkey";
  return null;
}
