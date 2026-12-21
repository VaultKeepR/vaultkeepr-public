import type { CustomField, VaultEntry } from "@vaultkeepr/core";

export const IDENTITY_FIELD_KEYS: string[] = [
  "civility",
  "firstName",
  "lastName",
  "email",
  "phone",
  "birthDate",
  "address",
  "postalCode",
  "city",
  "country"
];

interface FieldValue {
  value: string;
  hiddenField?: CustomField;
}

export interface IdentityRow extends FieldValue {
  key: string;
  sensitive?: boolean;
}

export interface CardRow extends FieldValue {
  key: string;
  masked?: boolean;
}

const IDENTITY_SENSITIVE_KEYS = new Set([
  "email",
  "phone",
  "birthDate",
  "address",
  "postalCode",
  "city"
]);

function notesObject(entry: VaultEntry): Record<string, string> {
  if (!entry.notes) return {};
  try {
    const data: unknown = JSON.parse(entry.notes);
    if (!data || typeof data !== "object" || Array.isArray(data)) return {};
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (typeof value === "string") out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

function lookupCustomField(entry: VaultEntry, candidates: string[]): FieldValue | undefined {
  const wanted = new Set(candidates.map((candidate) => candidate.toLowerCase()));
  for (const field of entry.customFields ?? []) {
    if (!field.name || typeof field.value !== "string") continue;
    if (wanted.has(field.name.trim().toLowerCase())) {
      return field.type === "hidden"
        ? { value: field.value, hiddenField: field }
        : { value: field.value.trim() };
    }
  }
  return undefined;
}

function lookupNotesField(entry: VaultEntry, candidates: string[]): string | undefined {
  const data = notesObject(entry);
  const wanted = new Set(candidates.map((candidate) => candidate.toLowerCase()));
  for (const [key, value] of Object.entries(data)) {
    if (wanted.has(key.trim().toLowerCase())) return value.trim();
  }
  return undefined;
}

function fieldValue(entry: VaultEntry, key: string, aliases: string[] = []): FieldValue {
  const candidates = [key, ...aliases];
  return lookupCustomField(entry, candidates) ?? { value: lookupNotesField(entry, candidates) ?? "" };
}

export function identityRows(entry: VaultEntry): IdentityRow[] {
  const rows: IdentityRow[] = [];
  for (const key of IDENTITY_FIELD_KEYS) {
    const field = fieldValue(entry, key);
    if (!field.value) continue;
    rows.push(
      field.hiddenField || IDENTITY_SENSITIVE_KEYS.has(key)
        ? { key, ...field, sensitive: true }
        : { key, ...field }
    );
  }
  return rows;
}

export function maskCardNumber(value: string): string {
  const digits = value.replace(/\D/g, "");
  const last4 = digits.slice(-4);
  return last4 ? `**** ${last4}` : "****";
}

export function cardRows(entry: VaultEntry): CardRow[] {
  const rows: CardRow[] = [];
  const number = entry.password ? { value: entry.password } : fieldValue(entry, "number", ["cardNumber"]);
  if (number.value) rows.push({ key: "number", ...number, masked: true });
  const expiry = fieldValue(entry, "expiry", ["expiration"]);
  if (expiry.value) rows.push({ key: "expiry", ...expiry, ...(expiry.hiddenField && { masked: true }) });
  const cardholder = fieldValue(entry, "cardholderName", ["cardholder", "holder"]);
  if (cardholder.value) rows.push({ key: "cardholderName", ...cardholder, ...(cardholder.hiddenField && { masked: true }) });
  const cvv = fieldValue(entry, "cvv", ["cvc"]);
  if (cvv.value) rows.push({ key: "cvv", ...cvv, masked: true });
  return rows;
}

export function maskedCardValue(key: string, value: string): string {
  if (key === "number") return maskCardNumber(value);
  if (key === "cvv") return "***";
  return value;
}
