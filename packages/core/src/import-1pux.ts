import { unzipSync, strFromU8 } from "fflate";
import { createEmptyVault, createEntry } from "./vault";
import type { CustomField, Vault } from "./types";
import type { SkippedItem } from "./import";
import { getCardBrand, getLast4, CARD_BRAND_LABELS } from "./cards";


function extractTotp(
raw: string)
: {secret: string;algorithm?: string;} | undefined {
  const v = (raw ?? "").trim();
  if (!v) return undefined;
  if (v.includes("secret=")) {
    const m = v.match(/secret=([A-Z2-7]+)/i);
    if (m?.[1]) {
      let algorithm: string | undefined;
      try {
        const u = new URL(v);
        const a = (u.searchParams.get("algorithm") ?? "SHA1").
        toUpperCase().
        replace(/[^A-Z0-9]/g, "");
        if (a === "SHA256") algorithm = "SHA-256";else
        if (a === "SHA512") algorithm = "SHA-512";
      } catch {

      }
      return { secret: m[1], algorithm };
    }
  }
  if (/^[A-Z2-7]{16,}$/i.test(v)) return { secret: v.toUpperCase() };
  return undefined;
}

interface PuxLoginField {
  id?: string;
  name?: string;
  value?: unknown;

  designation?: string;

  fieldType?: string;
}

interface PuxSectionField {
  id?: string;
  title?: string;
  value?: unknown;

  kind?: string;
  n?: string;
  t?: string;
  v?: string;
  k?: string;
}

interface PuxSection {
  id?: string;
  title?: string;
  fields?: PuxSectionField[];
}

interface PuxItem {
  uuid?: string;
  favIndex?: number;
  trashed?: boolean;
  state?: string;
  categoryUuid?: string;
  details?: {
    loginFields?: PuxLoginField[];
    notesPlain?: string;
    sections?: PuxSection[];
    documentAttributes?: Record<string, unknown>;
  };
  overview?: {
    title?: string;
    url?: string;
    urls?: Array<{url?: string;label?: string;} | string>;
    tags?: string[];
  };
}

interface PuxVault {
  attrs?: {name?: string;desc?: string;};
  items?: PuxItem[];
}

interface PuxAccount {
  attrs?: Record<string, unknown>;
  vaults?: PuxVault[];
}

interface PuxExport {
  version?: string;
  accounts?: PuxAccount[];
}

/**
 * Documented 1PUX layout (https://support.1password.com/1pux-format/):
 * `export.attributes`, `export.data` (JSON dictionary starting at account
 * level) and an optional `files/` folder. Older VaultKeepR builds only read a
 * `export.unencrypted.json` member, which is kept as a legacy fallback.
 */
const PUX_DATA_MEMBERS = ["export.data", "export.unencrypted.json"] as const;

export type PuxErrorCode = "not-zip" | "corrupt-zip" | "missing-data" | "bad-json";

/** Typed failure so the UI can show an accurate, localised reason. */
export class PuxImportError extends Error {
  readonly code: PuxErrorCode;

  constructor(code: PuxErrorCode, message: string) {
    super(message);
    this.name = "PuxImportError";
    this.code = code;
  }
}

function zipBaseName(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx === -1 ? path : path.slice(idx + 1);
}

/**
 * Resolves the JSON member holding the export payload. Prefers the documented
 * `export.data`, falls back to the legacy `export.unencrypted.json` name.
 */
export function findPuxDataMember(files: Record<string, Uint8Array>): string | undefined {
  const entries = Object.keys(files).filter((k) => !k.endsWith("/"));
  for (const wanted of PUX_DATA_MEMBERS) {
    const exact = entries.find((k) => zipBaseName(k) === wanted);
    if (exact) return exact;
  }
  // Tolerate members nested in a sub-folder (never produced by 1Password, but
  // observed with re-zipped archives).
  return entries.find((k) =>
  PUX_DATA_MEMBERS.some((wanted) => k.endsWith(wanted))
  );
}


/** ZIP shapes that the web importer distinguishes up front. */
export type ZipImportShape = "1pux" | "1password-pif-zip" | null;

/**
 * Inspects a ZIP archive without parsing it: a documented 1PUX member
 * (`export.data`, legacy `export.unencrypted.json`) means 1PUX; a ZIP holding
 * `.1pif` members is flagged separately instead of being mislabelled 1PUX.
 */
export function detectZipImportShape(data: Uint8Array): ZipImportShape {
  if (!isOnePassword1Pux(data)) return null;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(data);
  } catch {
    return null;
  }
  if (findPuxDataMember(files)) return "1pux";
  const entries = Object.keys(files).filter((k) => !k.endsWith("/"));
  if (entries.some((k) => k.toLowerCase().endsWith(".1pif"))) return "1password-pif-zip";
  // A truncated or hand-made export can keep `export.attributes` and lose
  // `export.data`; report it as 1PUX so the UI explains what is missing
  // instead of a misleading "unrecognized format".
  const hasAttributes = entries.some(
    (k) => zipBaseName(k) === "export.attributes" && !k.includes("__MACOSX")
  );
  if (hasAttributes) return "1pux";
  return null;
}

export function isOnePassword1Pux(data: Uint8Array): boolean {

  return (
    data.length > 4 &&
    data[0] === 0x50 &&
    data[1] == 0x4b &&
    data[2] === 0x03 &&
    data[3] === 0x04);

}


/**
 * Section field values are not always strings: 1Password nests them, e.g.
 * `{ "concealed": "12345" }`, `{ "totp": "otpauth://…" }` or a date/address
 * dictionary. Flatten to a readable string so nothing is dropped silently.
 */
function flattenPuxValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return value.
    map((v) => flattenPuxValue(v)).
    filter((v) => v.length > 0).
    join(", ");
  }
  if (typeof value === "object") {
    return Object.values(value as Record<string, unknown>).
    map((v) => flattenPuxValue(v)).
    filter((v) => v.length > 0).
    join(", ");
  }
  return "";
}

/**
 * 1PUX encodes a section field's type as the single key of its value object
 * (`{"concealed":"4821"}` is a hidden field, `{"totp":"…"}` a one-time
 * password, and so on).
 */
function puxValueKind(value: unknown): string | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const keys = Object.keys(value as Record<string, unknown>);
  return keys.length === 1 ? keys[0].toLowerCase() : undefined;
}

export function import1Pux(
data: Uint8Array,
skipped?: SkippedItem[])
: Vault {
  if (!isOnePassword1Pux(data)) {
    throw new PuxImportError(
      "not-zip",
      "Format 1PUX invalide (pas une archive ZIP)."
    );
  }

  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(data);
  } catch {
    throw new PuxImportError(
      "corrupt-zip",
      "Décompression 1PUX échouée (archive corrompue)."
    );
  }

  const jsonKey = findPuxDataMember(files);
  if (!jsonKey) {
    throw new PuxImportError(
      "missing-data",
      "Export 1PUX invalide : `export.data` (ou l'ancien `export.unencrypted.json`) introuvable dans l'archive."
    );
  }

  let parsed: PuxExport;
  try {
    parsed = JSON.parse(strFromU8(files[jsonKey])) as PuxExport;
  } catch {
    throw new PuxImportError(
      "bad-json",
      "Export 1PUX invalide : JSON illisible."
    );
  }

  const vault = createEmptyVault();
  const accounts = parsed?.accounts ?? [];

  const attachments = Object.keys(files).filter((k) =>
  k.startsWith("files/") && !k.endsWith("/")
  );

  for (const account of accounts) {
    const vaults = account.vaults ?? [];
    for (const v of vaults) {
      const items = v.items ?? [];
      for (const item of items) {
        if (item.trashed) continue;
        if (item.state === "archived") {
          skipped?.push({
            source: "1Password 1PUX",
            type: item.categoryUuid ?? "archived",
            name: (item.overview?.title ?? "").trim(),
            reason: "Archived item (not imported)"
          });
          continue;
        }
        pushPuxItem(vault, item, skipped);
      }
    }
  }

  if (attachments.length > 0) {
    skipped?.push({
      source: "1Password 1PUX",
      type: "files",
      name: `${attachments.length} file(s)`,
      reason: "Documents and attachments (files/ folder) are not imported"
    });
  }

  return vault;
}

function pushPuxItem(
vault: Vault,
item: PuxItem,
skipped?: SkippedItem[])
: void {
  const details = item.details ?? {};
  const overview = item.overview ?? {};
  const title = (overview.title ?? "").trim();
  const notes = (details.notesPlain ?? "").trim();
  const loginFields = details.loginFields ?? [];
  const fav = (item.favIndex ?? 0) > 0;


  let username = "";
  let password = "";
  let cardNumber = "";
  const consumedFieldIds = new Set<string>();
  for (const lf of loginFields) {
    const id = lf.id ?? lf.name ?? "";
    const des = (lf.designation ?? "").toLowerCase();
    const ft = (lf.fieldType ?? "").toUpperCase();
    const val = flattenPuxValue(lf.value);
    if (des === "username" || des === "email") {
      if (val) {
        username = val;
        consumedFieldIds.add(id);
      }
    } else if (des === "password" || ft === "P") {
      if (val) {
        password = val;
        consumedFieldIds.add(id);
      }
    } else if (/^\d{13,}$/.test(val.replace(/\s|-/g, ""))) {

      cardNumber = val.replace(/\D/g, "");
      consumedFieldIds.add(id);
    }
  }


  const rawUrls = overview.urls ?? [];
  const urls = rawUrls.
  map((u) => typeof u === "string" ? u : u?.url ?? "").
  filter((u) => u);
  const primaryOverviewUrl = (overview.url ?? "").trim();
  if (primaryOverviewUrl && !urls.includes(primaryOverviewUrl)) {
    urls.unshift(primaryOverviewUrl);
  }
  const url = urls[0] ?? "";
  const extraUrls = urls.slice(1);


  let totpSecret: string | undefined;
  let totpAlgorithm: string | undefined;
  const customFields: CustomField[] = [];
  const sections = details.sections ?? [];
  for (const section of sections) {
    for (const sf of section.fields ?? []) {
      const label = (sf.title ?? sf.t ?? "").toLowerCase();
      const kind = (sf.kind ?? sf.k ?? puxValueKind(sf.value) ?? "").toUpperCase();
      const val = flattenPuxValue(sf.value ?? sf.v);
      if (!val) continue;
      const isTotp =
      kind === "TOTP" ||
      label.includes("one-time") ||
      label.includes("totp") ||
      label.includes("2fa") ||
      label.includes("otp");
      if (isTotp && !totpSecret) {
        const t = extractTotp(val);
        if (t) {
          totpSecret = t.secret;
          totpAlgorithm = t.algorithm;
          continue;
        }
      }
      customFields.push({
        name: (sf.title ?? sf.t ?? "").trim() || `field${customFields.length}`,
        value: val,
        type: kind === "CONCEALED" || kind === "PASSWORD" ? "hidden" : "text"
      });
    }
  }


  for (const lf of loginFields) {
    const id = lf.id ?? lf.name ?? "";
    if (consumedFieldIds.has(id)) continue;
    const name = (lf.name ?? "").trim();
    const val = flattenPuxValue(lf.value);
    if (!name && !val) continue;
    const ft = (lf.fieldType ?? "").toUpperCase();
    customFields.push({
      name: name || `field${customFields.length}`,
      value: val,
      type: ft === "P" ? "hidden" : "text"
    });
  }


  for (const u of extraUrls) {
    customFields.push({ name: "url", value: u, type: "url" });
  }


  if (details.documentAttributes) {
    const fileName = flattenPuxValue(
      (details.documentAttributes as Record<string, unknown>).fileName
    ).trim();
    skipped?.push({
      source: "1Password 1PUX",
      type: item.categoryUuid ?? "document",
      name: title || fileName,
      reason: "Document/attachment item (file content is not imported)"
    });
    return;
  }


  if (cardNumber && cardNumber.length >= 13 && !password) {
    const brand = getCardBrand(cardNumber);
    const last4 = getLast4(cardNumber);
    const brandLabel = brand ? CARD_BRAND_LABELS[brand] : "Card";
    vault.entries.push(
      createEntry({
        url: "",
        username: `${brandLabel} •••• ${last4}`,
        password: cardNumber,
        notes: JSON.stringify({ brand, last4 }),
        notesMasked: true,
        folder: "cartes",
        title: title || undefined,
        favorite: fav || undefined,
        customFields: customFields.length ? customFields : undefined
      })
    );
    return;
  }


  if (!password && !urls.length && notes) {
    vault.entries.push(
      createEntry({
        url: "",
        username: "",
        password: "",
        title: title || undefined,
        notes: notes || undefined,
        folder: "notes",
        favorite: fav || undefined,
        customFields: customFields.length ? customFields : undefined
      })
    );
    return;
  }


  if (!title && !notes && !url && !username && !password) {
    skipped?.push({
      source: "1Password 1PUX",
      type: item.categoryUuid ?? "unknown",
      name: title,
      reason: "Empty item (no usable fields)"
    });
    return;
  }

  vault.entries.push(
    createEntry({
      url,
      username,
      password,
      notes: notes || undefined,
      totpSecret,
      totpAlgorithm,
      title: title || undefined,
      folder: "identifiants",
      favorite: fav || undefined,
      customFields: customFields.length ? customFields : undefined
    })
  );
}
