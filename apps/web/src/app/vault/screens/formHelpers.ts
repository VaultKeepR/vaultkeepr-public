import {
  BUILTIN_FOLDER_IDS,
  CARD_BRAND_LABELS,
  DEFAULT_ENTRY_GROUP,
  ENTRY_GROUP_IDS,
  calculatePasswordStrength,
  digitsOnly,
  getCardBrand,
  getLast4,
  type CustomField,
  type EntryGroupId,
  type VaultEntry
} from "@vaultkeepr/core";
import type { VaultMessageKey } from "../i18n";
import { IDENTITY_FIELD_KEYS } from "./identityFields";

export const FORM_GROUP_IDS: string[] = [...ENTRY_GROUP_IDS];

export const FOLDER_NONE = "__vk-folder-none__";

const BUILTIN_FOLDER_ID_SET: ReadonlySet<string> = new Set([
  ...(Object.keys(BUILTIN_FOLDER_IDS) as string[]),
  ...Object.values(BUILTIN_FOLDER_IDS)
]);

export function isBuiltinFolderId(folder: string): boolean {
  return BUILTIN_FOLDER_ID_SET.has(folder);
}

const GROUP_LABEL_KEYS: Record<string, VaultMessageKey> = {
  identifiants: "groupIdentifiers",
  cartes: "groupCards",
  notes: "groupNotes",
  identites: "groupIdentities",
  seeds: "groupSeeds",
  api: "groupApiKeys",
  passkeys: "groupPasskeys"
};

const FOLDER_LABEL_KEYS: Record<string, VaultMessageKey> = {
  ...GROUP_LABEL_KEYS,
  ...Object.fromEntries(
    Object.entries(BUILTIN_FOLDER_IDS).map(([group, id]) => [id, GROUP_LABEL_KEYS[group]])
  )
};

export function localizedFolderName(id: string, fallbackName: string, t: (key: VaultMessageKey) => string): string {
  const key = FOLDER_LABEL_KEYS[id];
  return key ? t(key) : fallbackName;
}

function defaultFolderForGroup(groupId: string): string {
  return (ENTRY_GROUP_IDS as readonly string[]).includes(groupId) ? groupId : DEFAULT_ENTRY_GROUP;
}

function resolveFolder(
  groupId: string,
  values: Record<string, string>,
  initial?: VaultEntry | null
): string {
  const selected = (values.folder ?? "").trim();
  if (selected === FOLDER_NONE) return defaultFolderForGroup(groupId);
  if (selected) return selected;
  const initialFolder = initial?.folder ?? "";
  if (initialFolder && !isBuiltinFolderId(initialFolder)) return initialFolder;
  return defaultFolderForGroup(groupId);
}

export type FormFieldType = "text" | "password" | "textarea" | "date" | "select";

export interface FormSelectOption {
  value: string;
  label: string;
}

export interface FormFieldDef {
  key: string;
  type: FormFieldType;
  sensitive?: boolean;
  options?: FormSelectOption[];
  labelKey?: VaultMessageKey;
}

export interface FormCustomField {
  name: string;
  value: string;
  type?: CustomField["type"];
}

const CIVILITY_OPTIONS: FormSelectOption[] = [
  { value: "", label: "—" },
  { value: "M.", label: "M." },
  { value: "Mme", label: "Mme" }
];

const IDENTITY_FIELD_LABEL_KEYS: Record<string, VaultMessageKey> = {
  civility: "identityCivility",
  firstName: "identityFirstName",
  lastName: "identityLastName",
  email: "identityEmail",
  phone: "identityPhone",
  birthDate: "identityBirthDate",
  address: "identityAddress",
  postalCode: "identityPostalCode",
  city: "identityCity",
  country: "identityCountry"
};

const IDENTIFIANTS_FIELDS: FormFieldDef[] = [
  { key: "title", type: "text", labelKey: "titleLabel" },
  { key: "username", type: "text", labelKey: "usernameLabel" },
  { key: "password", type: "password", sensitive: true, labelKey: "passwordLabel" },
  { key: "url", type: "text", labelKey: "urlLabel" },
  { key: "notes", type: "textarea", labelKey: "notesLabel" }
];

export function formFieldsForGroup(groupId: string): FormFieldDef[] {
  switch (groupId) {
    case "cartes":
      return [
        { key: "cardTitle", type: "text", labelKey: "titleLabel" },
        { key: "number", type: "text", labelKey: "cardNumberLabel" },
        { key: "expiry", type: "text", labelKey: "cardExpiryLabel" },
        { key: "cvv", type: "password", sensitive: true, labelKey: "cardCvvLabel" },
        { key: "cardholder", type: "text", labelKey: "cardholderLabel" }
      ];
    case "notes":
      return [
        { key: "title", type: "text", labelKey: "titleLabel" },
        { key: "notes", type: "textarea", labelKey: "notesLabel" }
      ];
    case "seeds":
      return [
        { key: "title", type: "text", labelKey: "walletNameLabel" },
        { key: "seed", type: "textarea", sensitive: true, labelKey: "seedPhraseLabel" }
      ];
    case "identites":
      return IDENTITY_FIELD_KEYS.map((key) =>
        key === "civility"
          ? { key, type: "select" as const, options: CIVILITY_OPTIONS, labelKey: IDENTITY_FIELD_LABEL_KEYS[key] }
          : { key, type: "text" as const, labelKey: IDENTITY_FIELD_LABEL_KEYS[key] }
      );
    default:
      return IDENTIFIANTS_FIELDS;
  }
}

function normalizeGroup(value: string | undefined): string {
  return (value || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function groupFromEntry(entry: VaultEntry | null | undefined): EntryGroupId {
  const custom = (entry?.customGroup || "").trim().toLowerCase();
  if ((ENTRY_GROUP_IDS as readonly string[]).includes(custom)) return custom as EntryGroupId;
  const folder = normalizeGroup(entry?.folder);
  if (folder === "identites" || folder === "identity" || folder === "identities") return "identites";
  if (folder === "cartes") return "cartes";
  if (folder === "notes") return "notes";
  if (folder === "seeds") return "seeds";
  return DEFAULT_ENTRY_GROUP;
}

function notesJson(entry: VaultEntry | null | undefined): Record<string, string> {
  if (!entry?.notes) return {};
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

export function valuesFromEntry(
  groupId: string,
  entry: VaultEntry | null | undefined
): Record<string, string> {
  const values: Record<string, string> = {};
  if (!entry) return values;
  const data = notesJson(entry);
  switch (groupId) {
    case "cartes":
      values.cardTitle = data.cardTitle || "";
      values.number = entry.password || "";
      values.expiry = data.expiry || "";
      values.cvv = data.cvv || "";
      values.cardholder = data.cardholderName || "";
      break;
    case "notes":
      values.title = (entry.username || entry.title || "").trim();
      values.notes = entry.notes || "";
      break;
    case "seeds":
      values.title = data.walletName || entry.title || "";
      values.seed = entry.password || "";
      break;
    case "identites":
      for (const key of IDENTITY_FIELD_KEYS) values[key] = data[key] || "";
      break;
    default:
      values.title = entry.title || "";
      values.username = entry.username || "";
      values.password = entry.password || "";
      values.url = entry.url || "";
      values.notes = entry.notes || "";
  }
  return values;
}

function normalizeCustomFields(
  initial: VaultEntry | null | undefined,
  fields: FormCustomField[] | undefined
): CustomField[] | undefined {
  if (!fields) return undefined;
  const types = new Map<string, CustomField["type"]>();
  for (const field of initial?.customFields ?? []) types.set(field.name, field.type);
  const merged: CustomField[] = [];
  for (const field of fields) {
    const name = field.name.trim();
    if (!name) continue;
    const type = field.type ?? types.get(name) ?? types.get(field.name) ?? "text";
    merged.push({ name, value: field.value, type });
  }
  return merged.length > 0 ? merged : undefined;
}

export function entryFromForm(
  groupId: string,
  values: Record<string, string>,
  initial?: VaultEntry | null,
  customFields?: FormCustomField[]
): Omit<VaultEntry, "id"> {
  const val = (key: string): string => (values[key] ?? "").trim();
  switch (groupId) {
    case "identites": {
      const firstName = val("firstName");
      const lastName = val("lastName");
      return {
        folder: resolveFolder(groupId, values, initial),
        url: "",
        username: [firstName, lastName].filter(Boolean).join(" ") || "Sans nom",
        password: "",
        notes: JSON.stringify({
          firstName,
          lastName,
          civility: val("civility"),
          email: val("email"),
          phone: val("phone"),
          birthDate: val("birthDate"),
          address: val("address"),
          postalCode: val("postalCode"),
          city: val("city"),
          country: val("country")
        }),
        notesMasked: false,
        title: undefined,
        totpSecret: undefined,
        urls: undefined,
        customFields: undefined,
        customGroup: undefined,
        tags: initial?.tags,
        favorite: initial?.favorite
      };
    }
    case "cartes": {
      const fullNumber = digitsOnly(values.number ?? "").slice(0, 19);
      const brand = getCardBrand(fullNumber);
      const cardTitle = val("cardTitle");
      const label = brand ? CARD_BRAND_LABELS[brand] : "Carte";
      return {
        folder: resolveFolder(groupId, values, initial),
        url: "",
        username: cardTitle || `${label} •••• ${getLast4(fullNumber)}`,
        password: fullNumber,
        notes: JSON.stringify({
          brand,
          last4: getLast4(fullNumber),
          expiry: val("expiry"),
          cvv: val("cvv").slice(0, 4),
          cardholderName: val("cardholder"),
          cardTitle
        }),
        notesMasked: true,
        title: undefined,
        totpSecret: undefined,
        urls: undefined,
        customFields: undefined,
        customGroup: undefined,
        tags: initial?.tags,
        favorite: initial?.favorite
      };
    }
    case "seeds": {
      const walletName = val("title");
      return {
        folder: resolveFolder(groupId, values, initial),
        url: "",
        username: "",
        title: walletName,
        password: val("seed"),
        notes: JSON.stringify({
          walletName,
          appPassword: notesJson(initial).appPassword ?? ""
        }),
        notesMasked: true,
        totpSecret: undefined,
        urls: undefined,
        customFields: undefined,
        customGroup: undefined,
        tags: initial?.tags,
        favorite: initial?.favorite
      };
    }
    case "notes": {
      const title = val("title");
      return {
        folder: resolveFolder(groupId, values, initial),
        url: "",
        username: title,
        password: "",
        notes: val("notes"),
        notesMasked: initial?.notesMasked ?? false,
        title: undefined,
        totpSecret: undefined,
        urls: undefined,
        customFields: undefined,
        customGroup: undefined,
        tags: initial?.tags,
        favorite: initial?.favorite
      };
    }
    default: {
      const title = val("title");
      return {
        folder: resolveFolder(groupId, values, initial),
        url: val("url"),
        username: val("username"),
        password: val("password"),
        title: title || undefined,
        notes: val("notes") || undefined,
        notesMasked: initial?.notesMasked,
        totpSecret: initial?.totpSecret,
        totpAlgorithm: initial?.totpAlgorithm,
        urls: initial?.urls,
        customFields: normalizeCustomFields(initial, customFields),
        customGroup: initial?.customGroup,
        tags: initial?.tags,
        favorite: initial?.favorite
      };
    }
  }
}

export function strengthScore(password: string): 0 | 1 | 2 | 3 | 4 {
  if (!password) return 0;
  const { score } = calculatePasswordStrength(password);
  if (score >= 80) return 4;
  if (score >= 60) return 3;
  if (score >= 45) return 2;
  return 1;
}

export function strengthLabelKey(score: number): VaultMessageKey {
  if (score >= 4) return "strengthStrong";
  if (score === 3) return "strengthGood";
  if (score === 2) return "strengthFair";
  return "strengthWeak";
}
