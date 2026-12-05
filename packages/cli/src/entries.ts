import type { CustomField, VaultEntry } from "@vaultkeepr/core";

/** Kinds the human client exposes. `passkey` is present but cannot be created here. */
export const ENTRY_KINDS = ["api", "login", "card", "identity", "note", "seed", "passkey"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

/**
 * API key entry: the shape the phone emits for the "Clé API" item — one secret
 * value in the password field (this is what the agent CLI injects), an optional
 * service URL, an optional note, and NO username/password pair.
 */
export interface ApiEntry extends VaultEntry {
  type: "api";
}

export function isEntryKind(value: string): value is EntryKind {
  return (ENTRY_KINDS as readonly string[]).includes(value);
}

function groupOf(entry: VaultEntry): string {
  const typed = (entry as { type?: string }).type;
  if (typed === "seed") return "seeds";
  if (typed === "passkey") return "passkeys";
  if (typed === "api") return "api";
  return entry.customGroup ?? entry.folder ?? "identifiants";
}

const GROUP_TO_KIND: Record<string, EntryKind> = {
  identifiants: "login",
  cartes: "card",
  notes: "note",
  identites: "identity",
  seeds: "seed",
  passkeys: "passkey",
  api: "api"
};

export function entryKind(entry: VaultEntry): EntryKind {
  const typed = (entry as { type?: string }).type;
  if (typed === "api") return "api";
  if (typed === "seed") return "seed";
  if (typed === "passkey") return "passkey";
  return GROUP_TO_KIND[groupOf(entry)] ?? "login";
}

export const KIND_LABELS: Record<EntryKind, string> = {
  api: "API key",
  login: "Login",
  card: "Card",
  identity: "Identity",
  note: "Note",
  seed: "Seed",
  passkey: "Passkey"
};

export function entryLabel(entry: VaultEntry): string {
  const titled = entry as { title?: string };
  const label = titled.title?.trim() || entry.username?.trim() || entry.url?.trim() || "";
  return label === "" ? entry.id.slice(0, 8) : label;
}

/** The value the vault client reveals or copies: the account secret. */
export function entrySecret(entry: VaultEntry): string {
  return typeof entry.password === "string" ? entry.password : "";
}

export function filterByKind(entries: VaultEntry[], kind?: EntryKind): VaultEntry[] {
  if (!kind) return entries;
  return entries.filter((entry) => entryKind(entry) === kind);
}

export function sortEntries(entries: VaultEntry[]): VaultEntry[] {
  return [...entries].sort((a, b) => entryLabel(a).localeCompare(entryLabel(b), "en"));
}

export interface EntryMatch {
  entry: VaultEntry;
  kind: EntryKind;
}

/**
 * Finds one entry by exact id, id prefix, or label/username substring. Two
 * different entries matching the same query is an error, not a silent pick.
 */
export function findEntry(entries: VaultEntry[], query: string): EntryMatch {
  const needle = query.trim();
  if (needle === "") throw new Error("empty entry name");
  const lower = needle.toLowerCase();
  const byId = entries.filter((entry) => entry.id === needle);
  const byPrefix = entries.filter(
    (entry) => entry.id !== needle && entry.id.toLowerCase().startsWith(lower)
  );
  const byLabel = entries.filter(
    (entry) =>
      entry.id !== needle &&
      !entry.id.toLowerCase().startsWith(lower) &&
      (entryLabel(entry).toLowerCase().includes(lower) ||
        (entry.username ?? "").toLowerCase().includes(lower) ||
        (entry.url ?? "").toLowerCase().includes(lower))
  );
  const matches = byId.length > 0 ? byId : byPrefix.length > 0 ? byPrefix : byLabel;
  if (matches.length === 0) throw new Error(`no entry matches "${needle}"`);
  if (matches.length > 1) {
    const ids = matches.slice(0, 5).map((entry) => entry.id.slice(0, 8)).join(", ");
    throw new Error(`"${needle}" matches ${matches.length} entries (${ids}): be more specific`);
  }
  return { entry: matches[0], kind: entryKind(matches[0]) };
}

export interface FormField {
  key: string;
  label: string;
  secret?: boolean;
  optional?: boolean;
}

/**
 * Interactive form per kind. The API key form is its own form (Justin's scope
 * decision): label, value, optional service URL, optional note — never a
 * username/password pair.
 */
export const FORM_FIELDS: Record<EntryKind, FormField[]> = {
  api: [
    { key: "title", label: "Label" },
    { key: "password", label: "Value", secret: true },
    { key: "url", label: "Service URL", optional: true },
    { key: "notes", label: "Note", optional: true }
  ],
  login: [
    { key: "title", label: "Label" },
    { key: "url", label: "URL", optional: true },
    { key: "username", label: "Username", optional: true },
    { key: "password", label: "Password", secret: true }
  ],
  card: [
    { key: "title", label: "Label" },
    { key: "username", label: "Cardholder", optional: true },
    { key: "password", label: "Number", secret: true },
    { key: "expiry", label: "Expiry (MM/YY)", optional: true },
    { key: "cvc", label: "CVC", secret: true, optional: true }
  ],
  identity: [
    { key: "title", label: "Label" },
    { key: "username", label: "Full name", optional: true },
    { key: "url", label: "URL", optional: true },
    { key: "notes", label: "Note", optional: true }
  ],
  note: [
    { key: "title", label: "Label" },
    { key: "notes", label: "Content" }
  ],
  seed: [
    { key: "title", label: "Label" },
    { key: "password", label: "Recovery phrase (words)", secret: true },
    { key: "notes", label: "Note", optional: true }
  ],
  passkey: []
};

const KIND_FOLDER: Record<EntryKind, string> = {
  api: "identifiants",
  login: "identifiants",
  card: "cartes",
  identity: "identites",
  note: "notes",
  seed: "seeds",
  passkey: "passkeys"
};

function newEntryId(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function buildEntry(
  kind: EntryKind,
  values: Record<string, string>,
  now: number = Date.now()
): VaultEntry {
  if (kind === "passkey") {
    throw new Error("passkeys are created from the phone or the extension, not from a terminal");
  }
  const fields = FORM_FIELDS[kind];
  const title = (values.title ?? "").trim();
  if (title === "") throw new Error("title is required");
  const secretField = fields.find((field) => field.secret);
  if (secretField && (values[secretField.key] ?? "").trim() === "") {
    throw new Error(`${secretField.label} is required`);
  }

  const base: VaultEntry = {
    id: newEntryId(),
    url: (values.url ?? "").trim(),
    username: (values.username ?? "").trim(),
    password: kind === "note" ? "" : values.password ?? "",
    notes: (values.notes ?? "").trim() || undefined,
    folder: KIND_FOLDER[kind],
    customGroup: KIND_FOLDER[kind],
    title,
    createdAt: new Date(now).toISOString(),
    modifiedAt: now
  };

  if (kind === "card") {
    const customFields: CustomField[] = [];
    if ((values.expiry ?? "").trim() !== "") {
      customFields.push({ name: "Expiration", value: values.expiry.trim(), type: "text" });
    }
    if ((values.cvc ?? "").trim() !== "") {
      customFields.push({ name: "CVC", value: values.cvc.trim(), type: "hidden" });
    }
    if (customFields.length > 0) base.customFields = customFields;
  }

  if (kind === "api") {
    return { ...base, url: (values.url ?? "").trim(), username: "", type: "api" } as ApiEntry;
  }
  return base;
}

/**
 * Fields whose current value is safe to show in an edit prompt: a label, a
 * URL, a username. Everything else (password, card number, CVC, note content,
 * seed phrase) is never echoed, not even truncated — stdout reaches the LLM
 * driving the terminal, so a shown value is a lost value.
 */
const DISPLAYABLE_HINT_KEYS = new Set(["title", "url", "username"]);

/** Current values of an entry, shaped like the add form for its kind. */
export function formValuesFromEntry(entry: VaultEntry): Record<string, string> {
  const kind = entryKind(entry);
  const values: Record<string, string> = {
    title: (entry as { title?: string }).title ?? "",
    url: entry.url ?? "",
    username: entry.username ?? "",
    password: entrySecret(entry),
    notes: entry.notes ?? ""
  };
  if (kind === "card") {
    for (const field of entry.customFields ?? []) {
      if (field.name === "Expiration") values.expiry = String(field.value ?? "");
      if (field.name === "CVC") values.cvc = String(field.value ?? "");
    }
  }
  return values;
}

/** Hint shown next to an edit prompt; never contains a secret value. */
export function formHintForField(
  field: FormField,
  current: Record<string, string>
): string {
  const value = current[field.key] ?? "";
  if (value === "") return "";
  if (field.secret || !DISPLAYABLE_HINT_KEYS.has(field.key)) return "conservée";
  const display = value.length > 48 ? `${value.slice(0, 47)}…` : value;
  return display;
}

/**
 * Applies edited form values onto an existing entry: id, creation date and
 * kind-specific structure are preserved, `modifiedAt` is bumped so the merge
 * picks this side, and the card custom fields keep their other entries.
 */
export function updateEntryFromValues(
  existing: VaultEntry,
  values: Record<string, string>,
  now: number = Date.now()
): VaultEntry {
  const kind = entryKind(existing);
  if (kind === "passkey") {
    throw new Error("passkeys are edited from the phone, not from a terminal");
  }
  const fields = FORM_FIELDS[kind];
  const title = (values.title ?? "").trim();
  if (title === "") throw new Error("the label is required");
  const secretField = fields.find((field) => field.secret);
  if (secretField && (values[secretField.key] ?? "").trim() === "") {
    throw new Error(`${secretField.label} is required`);
  }

  const notes = (values.notes ?? "").trim();
  const updated: VaultEntry = {
    ...existing,
    title,
    url: (values.url ?? "").trim(),
    username: kind === "api" ? "" : (values.username ?? "").trim(),
    password: kind === "note" ? "" : values.password ?? "",
    modifiedAt: now,
    ...(notes === "" ? { notes: undefined } : { notes })
  };

  if (kind === "card") {
    const others = (existing.customFields ?? []).filter(
      (field) => field.name !== "Expiration" && field.name !== "CVC"
    );
    const customFields: CustomField[] = [...others];
    if ((values.expiry ?? "").trim() !== "") {
      customFields.push({ name: "Expiration", value: values.expiry.trim(), type: "text" });
    }
    if ((values.cvc ?? "").trim() !== "") {
      customFields.push({ name: "CVC", value: values.cvc.trim(), type: "hidden" });
    }
    if (customFields.length > 0) updated.customFields = customFields;
    else delete updated.customFields;
  }

  if (kind === "api") {
    (updated as ApiEntry).type = "api";
  }
  return updated;
}