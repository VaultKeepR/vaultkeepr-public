import type { VaultEntry } from "@vaultkeepr/core";
import { getCardBrand, getLast4, CARD_BRAND_LABELS } from "@vaultkeepr/core";

export function cardToEntry(
card: {
  fullNumber: string;
  expiry?: string;
  cvv?: string;
  cardholderName?: string;
},
id: string)
: VaultEntry {
  const fullNumber = card.fullNumber.replace(/\D/g, "");
  const last4 = getLast4(fullNumber);
  const brand = getCardBrand(fullNumber);
  const label = brand ? CARD_BRAND_LABELS[brand] : "Carte";
  return {
    id,
    folder: "cartes",
    url: "",
    username: label + " •••• " + last4,
    password: fullNumber,
    notes: JSON.stringify({
      brand: brand ?? undefined,
      last4,
      expiry: (card.expiry ?? "").trim(),
      cvv: (card.cvv ?? "").trim(),
      cardholderName: (card.cardholderName ?? "").trim()
    }),
    notesMasked: true
  };
}

export interface IdentityData {
  id: string;
  firstName: string;
  lastName: string;
  civility: string;
  email: string;
  phone: string;
  birthDate: string;
  address: string;
  postalCode: string;
  city: string;
  country: string;
}

export function identityToEntry(identity: IdentityData): VaultEntry {
  const displayName = [identity.firstName, identity.lastName].filter(Boolean).join(" ") || "Sans nom";
  return {
    id: identity.id,
    folder: "identites",
    url: "",
    username: displayName,
    password: "",
    notes: JSON.stringify({
      firstName: identity.firstName || "",
      lastName: identity.lastName || "",
      civility: identity.civility || "",
      email: identity.email || "",
      phone: identity.phone || "",
      birthDate: identity.birthDate || "",
      address: identity.address || "",
      postalCode: identity.postalCode || "",
      city: identity.city || "",
      country: identity.country || ""
    }),
    notesMasked: false
  };
}

/** Dedicated API-key entry: label, secret value, optional service URL/note/expiry. */
export interface ApiKeyData {
  id: string;
  /** Name of the key or of the service it opens. */
  label: string;
  /** The API key itself; stored in `password`, the same sealed field as a password. */
  value: string;
  /** API base URL, free text. Empty is valid: the entry just carries no default domain. */
  serviceUrl: string;
  note: string;
  /** Days until the key expires; `null` means no expiry. */
  expiresInDays: number | null;
}

/**
 * Builds the vault entry for the "api" category. The label lives in `title`,
 * the key in `password` (the field every client already seals), and the
 * expiration is expressed with the existing password-age fields so
 * `vaultkeepr-agent list` shows the same expiry as a login.
 */
export function apiKeyToEntry(key: ApiKeyData, now: number = Date.now()): VaultEntry {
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
  const expiresAt = entry.passwordChangedAt + entry.passwordMaxAgeDays * 24 * 60 * 60 * 1000;
  return Math.max(0, Math.ceil((expiresAt - now) / (24 * 60 * 60 * 1000)));
}