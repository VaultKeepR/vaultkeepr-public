import type { VaultEntry } from "../types";

/**
 * "Clé API" entry builder (6th category, folder `"api"`).
 *
 * Mirrors the mobile reference `apps/ios/src/lib/entryBuilders.ts`
 * (`apiKeyToEntry` / `apiKeyDaysLeft`) field for field: the label lives in
 * `title`, the key itself in `password` (the field every client already
 * seals), the service URL in `url`, the free-text note in `notes`, and the
 * expiration is expressed with the existing password-age fields so every
 * client shows the same expiry.
 *
 * The mobile builder lives in the mobile app (not in `@vaultkeepr/core`), so
 * the extension carries its own copy to keep the core untouched; the shape is
 * asserted by `apiKey.test.ts`.
 */
export interface ApiKeyData {
  id: string;
  /** Name of the key or of the service it opens. */
  label: string;
  /** The API key itself. */
  value: string;
  /** API base URL, free text. Empty is valid: the entry then carries no default domain. */
  serviceUrl: string;
  note: string;
  /** Days until the key expires; `null` means no expiry. */
  expiresInDays: number | null;
}

/**
 * Builds the vault entry for the "api" category. The service URL is never
 * fetched: it only feeds the default allowed domain when an agent mandate is
 * issued.
 */
export function apiKeyToEntry(
  key: ApiKeyData,
  now: number = Date.now()
): VaultEntry {
  const days = key.expiresInDays;
  return {
    id: key.id,
    folder: "api",
    title: key.label.trim(),
    url: key.serviceUrl.trim(),
    username: "",
    password: key.value.trim(),
    notes: key.note.trim() || undefined,
    notesMasked: false,
    ...(days === null || days <= 0
      ? {}
      : { passwordMaxAgeDays: days, passwordChangedAt: now })
  };
}

/** Remaining validity of an API key in whole days, or `null` when unset. */
export function apiKeyDaysLeft(
  entry: VaultEntry,
  now: number = Date.now()
): number | null {
  if (
    typeof entry.passwordMaxAgeDays !== "number" ||
    entry.passwordMaxAgeDays <= 0 ||
    typeof entry.passwordChangedAt !== "number"
  ) {
    return null;
  }
  const expiresAt =
    entry.passwordChangedAt + entry.passwordMaxAgeDays * 24 * 60 * 60 * 1000;
  return Math.max(0, Math.ceil((expiresAt - now) / (24 * 60 * 60 * 1000)));
}

/** Minimal shape the kind rule needs, shared by the extension and core entries. */
export interface ApiEntryLike {
  type?: string;
  folder?: string;
  customGroup?: string;
}

/** `true` when the entry belongs to the "api" category (mobile parity). */
export function isApiEntry(entry: ApiEntryLike): boolean {
  const typed = entry.type;
  if (typed === "api") return true;
  if (typed === "seed" || typed === "passkey") return false;
  return (entry.customGroup || entry.folder || "identifiants") === "api";
}
