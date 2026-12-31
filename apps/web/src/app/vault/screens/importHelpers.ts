import {
  entryFingerprint,
  importVaultText,
  isBitwardenJson,
  isEncryptedExport,
  isOnePasswordPif,
  isProtonPassExport,
  detectZipImportShape,
  PuxImportError,
  type SkippedItem,
  type Vault,
  type VaultEntry
} from "@vaultkeepr/core";

export type ImportFormat =
  | "1pux"
  | "1password-pif-zip"
  | "keepass-xml"
  | "1password-pif"
  | "lastpass"
  | "dashlane-csv"
  | "dashlane-json"
  | "roboform"
  | "keeper-csv"
  | "keeper-json"
  | "enpass-csv"
  | "enpass-json"
  | "protonpass"
  | "bitwarden"
  | "vk-payload"
  | "vk-encrypted"
  | "csv";

export type ImportFailureReason =
  | "pif-zip"
  | "1pux-missing-data"
  | "1pux-corrupt"
  | "1pux-bad-json"
  | "unknown-format"
  | "parse-error";

export class ImportParseError extends Error {
  readonly format: string;
  readonly reason: ImportFailureReason;

  constructor(format: string, cause?: unknown, reason: ImportFailureReason = "parse-error") {
    super(`Import failed for format ${format}`);
    this.name = "ImportParseError";
    this.format = format;
    this.cause = cause;
    this.reason = reason;
  }
}

export function decodeText(bytes: Uint8Array): string {
  const text = new TextDecoder().decode(bytes);
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function isZipBytes(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

function firstCsvHeaders(text: string): string[] {
  const firstLine = text.split(/\r?\n/, 1)[0];
  if (!firstLine) return [];
  return firstLine.split(",").map((h) => h.replace(/^["']|["']$/g, ""));
}

function csvHeadersLower(headers: string[]): string[] {
  return headers.map((h) => h.trim().toLowerCase());
}

function isKeePassXmlShape(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.startsWith("<") && /<KeePassFile\b/i.test(trimmed);
}

function isEnpassCsvShape(text: string): boolean {
  const rawHeaders = firstCsvHeaders(text);
  return (
    rawHeaders.some((h) => h.trim() === "Title") &&
    rawHeaders.some((h) => h.trim() === "Category")
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsedJsonObject(text: string): Record<string, unknown> | null {
  try {
    const data = JSON.parse(text.trim());
    return isPlainObject(data) ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function isDashlaneJsonShape(text: string): boolean {
  const data = parsedJsonObject(text);
  return data !== null && Array.isArray(data.AUTHENTIFIANT);
}

function isKeeperJsonShape(text: string): boolean {
  const data = parsedJsonObject(text);
  return data !== null && Array.isArray(data.records);
}

function isEnpassJsonShape(text: string): boolean {
  const data = parsedJsonObject(text);
  if (data === null || !Array.isArray(data.items) || Array.isArray(data.records)) return false;
  const items = data.items as unknown[];
  if (items.length === 0) return true;
  const first = items[0] as Record<string, unknown> | undefined;
  if (typeof first?.category === "string") return true;
  if (Array.isArray(first?.fields)) {
    const fields = first.fields as Record<string, unknown>[];
    if (fields.length > 0) {
      const f0 = fields[0];
      return typeof f0?.label === "string" && f0?.label !== undefined;
    }
  }
  return false;
}

function isVaultPayloadShape(text: string): boolean {
  const data = parsedJsonObject(text);
  return data !== null && Array.isArray(data.entries);
}

export function detectFormat(name: string, bytes: Uint8Array): ImportFormat | null {
  if (isZipBytes(bytes)) {
    // Only a ZIP carrying the documented 1PUX members is treated as 1PUX; a
    // ZIP of `.1pif` files (or any other archive) is reported honestly instead
    // of being mislabelled and rejected later with a misleading message.
    const zipShape = detectZipImportShape(bytes);
    if (zipShape) return zipShape;
    return null;
  }
  const text = decodeText(bytes);
  if (isEncryptedExport(text)) return "vk-encrypted";
  if (isKeePassXmlShape(text)) return "keepass-xml";
  if (isOnePasswordPif(text)) return "1password-pif";
  const headers = firstCsvHeaders(text);
  const lower = csvHeadersLower(headers);
  if (lower.includes("grouping")) return "lastpass";
  if (lower.includes("otpsecret")) return "dashlane-csv";
  if (lower.includes("rf_note")) return "roboform";
  if (lower.includes("login_url") && lower.includes("custom_fields")) return "keeper-csv";
  if (isEnpassCsvShape(text)) return "enpass-csv";
  if (text.trim().startsWith("{")) {
    if (isDashlaneJsonShape(text)) return "dashlane-json";
    if (isKeeperJsonShape(text)) return "keeper-json";
    if (isEnpassJsonShape(text)) return "enpass-json";
    if (isProtonPassExport(text)) return "protonpass";
    if (isVaultPayloadShape(text)) return "vk-payload";
    if (isBitwardenJson(text)) return "bitwarden";
    return null;
  }
  if (name.toLowerCase().endsWith(".csv")) return "csv";
  return null;
}

export interface ImportVaultResult {
  entries: VaultEntry[];
  folders: string[];
  skipped: SkippedItem[];
}

export async function importVault(format: ImportFormat, data: Uint8Array | string): Promise<ImportVaultResult> {
  if (format === "1password-pif-zip") {
    throw new ImportParseError(format, undefined, "pif-zip");
  }
  try {
    const content =
      format === "1pux"
        ? data instanceof Uint8Array
          ? data
          : new TextEncoder().encode(data)
        : data instanceof Uint8Array
          ? decodeText(data)
          : data;
    const { vault, skipped: parsedSkipped } = await importVaultText(content);
    const folders = [
      ...new Set(
        [
          ...(vault.folders ?? []),
          ...vault.entries.map((e) => (e.folder ?? "").trim()),
          ...vault.entries.map((e) => (e.customGroup ?? "").trim())
        ].filter((f) => f.length > 0)
      )
    ];
    return { entries: vault.entries, folders, skipped: parsedSkipped ?? [] };
  } catch (e) {
    throw new ImportParseError(format, e, importFailureReason(e));
  }
}

function importFailureReason(error: unknown): ImportFailureReason {
  if (error instanceof PuxImportError) {
    if (error.code === "missing-data") return "1pux-missing-data";
    if (error.code === "corrupt-zip" || error.code === "not-zip") return "1pux-corrupt";
    if (error.code === "bad-json") return "1pux-bad-json";
  }
  if (error instanceof Error && error.message === "UNRECOGNIZED_IMPORT_FORMAT") {
    return "unknown-format";
  }
  return "parse-error";
}

export function previewImport(current: Vault, imported: Vault): { newCount: number; dupCount: number } {
  const currentIds = new Set(current.entries.map((e) => e.id));
  const currentFingerprints = new Set(current.entries.map((e) => entryFingerprint(e)));
  const importedFingerprints = new Set<string>();
  let newCount = 0;
  let dupCount = 0;
  for (const entry of imported.entries) {
    const fingerprint = entryFingerprint(entry);
    if (currentIds.has(entry.id) || currentFingerprints.has(fingerprint) || importedFingerprints.has(fingerprint)) {
      dupCount++;
    } else {
      newCount++;
      importedFingerprints.add(fingerprint);
    }
  }
  return { newCount, dupCount };
}