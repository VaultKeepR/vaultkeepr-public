export interface VaultEntry {
  id: string;
  url: string;
  username: string;
  password: string;
  notes?: string;
  folder?: string;

  /** Label of an "api" entry (API key name); mirrors the mobile `apiKeyToEntry`. */
  title?: string;
  totpSecret?: string;

  totpAlgorithm?: string;
  notesMasked?: boolean;
  useCount?: number;
  lastUsedAt?: number;
  createdAt?: string;
  modifiedAt?: number;
  customGroup?: string;
  favorite?: boolean;
  tags?: string[];
  color?: string;
  passwordHistory?: {password: string;changedAt: number;}[];
  passwordMaxAgeDays?: number;
  passwordChangedAt?: number;
}

type ClearableEntryField =
  "notes" | "totpSecret" | "customGroup" | "passwordMaxAgeDays" | "passwordChangedAt";

export type VaultEntryDraft = Omit<VaultEntry, ClearableEntryField> & {
  [Field in ClearableEntryField]?: VaultEntry[Field] | null;
};

export type GroupId =
"identifiants" |
"cartes" |
"notes" |
"identites" |
"passkeys" |
"seeds" |
"api";

export const ENTRY_GROUPS: {id: GroupId;label: string;}[] = [
{ id: "identifiants", label: "Identifiants" },
{ id: "passkeys", label: "Passkeys" },
{ id: "cartes", label: "Cartes" },
{ id: "notes", label: "Notes" },
{ id: "identites", label: "Identités" },
{ id: "seeds", label: "Crypto Seeds" },
{ id: "api", label: "Clés API" }];


export const DEFAULT_GROUP: GroupId = "identifiants";

export type SortFilter = "default" | "mostUsed" | "lastSaved";

export interface Identity {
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

declare global {
  interface Window {}

  var VAULT_APP_URL: string | undefined;
  var VAULT_SITE_URL: string | undefined;
}
export {};
