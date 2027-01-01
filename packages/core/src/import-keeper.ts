import { createEntry, createEmptyVault } from "./vault";
import type { CustomField, Vault } from "./types";
import { importCsv } from "./import";
import type { SkippedItem } from "./import";

export function isKeeperCsv(text: string): boolean {
  if (!text || text.startsWith("{")) return false;
  const firstLine = text.split(/\r?\n/)[0];
  if (!firstLine) return false;
  const headers = firstLine.split(",").map((h) => h.replace(/^["']|["']$/g, "").trim().toLowerCase());
  return headers.includes("login_url") && headers.includes("custom_fields");
}

export function isKeeperJson(text: string): boolean {
  try {
    const data = JSON.parse(text.trim());
    return data !== null && typeof data === "object" && Array.isArray(data.records);
  } catch {
    return false;
  }
}

function cleanText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function toKeeperString(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function customFieldType(raw: unknown): CustomField["type"] {
  if (typeof raw === "string") {
    const value = raw.toLowerCase();
    if (value === "hidden" || value === "secret" || value === "password") return "hidden";
    if (value === "url") return "url";
    if (value === "boolean" || value === "bool") return "boolean";
  }
  if (raw === 1) return "hidden";
  return "text";
}

function parseKeeperTotp(raw: string): {secret: string;algorithm?: string;} | undefined {
  const value = raw.trim();
  if (!value) return undefined;
  if (value.toLowerCase().includes("secret=")) {
    const match = value.match(/secret=([A-Z2-7]+)/i);
    if (!match?.[1]) return undefined;
    let algorithm: string | undefined;
    try {
      const params = new URL(value).searchParams;
      const rawAlgorithm = (params.get("algorithm") ?? "SHA1").toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (rawAlgorithm === "SHA256" || rawAlgorithm === "SHA2256") algorithm = "SHA-256";
      else if (rawAlgorithm === "SHA512" || rawAlgorithm === "SHA2512") algorithm = "SHA-512";
      else if (rawAlgorithm && rawAlgorithm !== "SHA1") algorithm = params.get("algorithm") ?? undefined;
    } catch {
      const rawAlgorithm = (value.match(/[?&]algorithm=([^&]+)/i)?.[1] ?? "SHA1")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");
      if (rawAlgorithm === "SHA256" || rawAlgorithm === "SHA2256") algorithm = "SHA-256";
      else if (rawAlgorithm === "SHA512" || rawAlgorithm === "SHA2512") algorithm = "SHA-512";
    }
    return { secret: match[1].toUpperCase(), algorithm };
  }
  const compact = value.replace(/\s+/g, "");
  if (/^[A-Z2-7]{16,}=*$/i.test(compact)) {
    return { secret: compact.toUpperCase().replace(/=+$/, "") };
  }
  return undefined;
}

interface ParsedKeeperFields {
  fields: CustomField[];
  fileRefNames: string[];
  oneTimeCode?: string;
}

function parseKeeperCustomFields(raw: unknown): ParsedKeeperFields {
  const result: ParsedKeeperFields = { fields: [], fileRefNames: [] };

  const addField = (nameValue: unknown, value: unknown, type?: unknown): void => {
    const name = typeof nameValue === "string" ? nameValue.trim() : "";
    if (!name) return;
    if (name.toLowerCase().startsWith("$fileref") || String(type ?? "").toLowerCase() === "fileref") {
      const label = name.replace(/^\$fileRef(?::)?/i, "").trim() || toKeeperString(value).trim();
      if (label) result.fileRefNames.push(label);
      return;
    }
    if (/^\$?oneTimeCode$/i.test(name)) {
      const candidate = toKeeperString(value).trim();
      if (parseKeeperTotp(candidate)) {
        result.oneTimeCode = candidate;
        return;
      }
    }
    result.fields.push({
      name,
      value: toKeeperString(value).trim(),
      type: customFieldType(type)
    });
  };

  const visit = (value: unknown): void => {
    if (value === null || value === undefined) return;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) return;
      try {
        visit(JSON.parse(trimmed));
        return;
      } catch {
        if (trimmed.includes("=")) {
          for (const line of trimmed.split(/\r?\n/).filter(Boolean)) {
            const eq = line.indexOf("=");
            if (eq > 0) addField(line.slice(0, eq), line.slice(eq + 1));
          }
        }
        return;
      }
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        if (!item || typeof item !== "object") continue;
        const field = item as Record<string, unknown>;
        const nestedValue = field.value ?? field.val ?? field.content;
        if (nestedValue && typeof nestedValue === "object" && !Array.isArray(nestedValue)) {
          const nested = nestedValue as Record<string, unknown>;
          addField(field.name ?? field.key ?? field.label, nested.value ?? nested.text ?? nested.hidden ?? nested.content, field.type ?? nested.type ?? nested.$type);
        } else {
          addField(field.name ?? field.key ?? field.label, nestedValue, field.type ?? field.$type);
        }
      }
      return;
    }
    if (typeof value === "object") {
      for (const [key, fieldValue] of Object.entries(value as Record<string, unknown>)) {
        if (fieldValue && typeof fieldValue === "object" && !Array.isArray(fieldValue)) {
          const nested = fieldValue as Record<string, unknown>;
          if ("value" in nested || "text" in nested || "hidden" in nested || "content" in nested) {
            addField(key, nested.value ?? nested.text ?? nested.hidden ?? nested.content, nested.type ?? nested.$type);
            continue;
          }
        }
        addField(key, fieldValue);
      }
    }
  };

  visit(raw);
  return result;
}

function keeperFolderPath(item: unknown): string | undefined {
  if (typeof item === "string") return cleanText(item) || undefined;
  if (!item || typeof item !== "object") return undefined;
  const field = item as Record<string, unknown>;
  const shared = cleanText(field.shared_folder ?? field.sharedFolder);
  const folder = cleanText(field.folder ?? field.path ?? field.name);
  if (shared && folder) {
    if (folder === shared || folder.startsWith(`${shared}\\`) || folder.startsWith(`${shared}/`)) return folder;
    return `${shared}\\${folder}`;
  }
  return folder || shared || undefined;
}

function parseKeeperFolderPaths(record: Record<string, unknown>): string[] {
  const paths: string[] = [];
  const seen = new Set<string>();
  const add = (path: string | undefined): void => {
    if (!path || seen.has(path)) return;
    seen.add(path);
    paths.push(path);
  };
  if (Array.isArray(record.folders)) {
    for (const item of record.folders) add(keeperFolderPath(item));
  } else if (typeof record.folders === "string") {
    add(cleanText(record.folders) || undefined);
  }
  if (paths.length === 0) add(cleanText(record.folder) || undefined);
  return paths;
}

export function importKeeperJson(text: string, skipped?: SkippedItem[]): Vault {
  const parsed: unknown = JSON.parse(text.trim());
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Invalid Keeper export: expected a JSON object.");
  }
  const data = parsed as {records?: unknown[];shared_folders?: unknown[];};
  const vault = createEmptyVault();
  const folderNames = new Set<string>();
  const records = Array.isArray(data.records) ? data.records : [];

  if (Array.isArray(data.shared_folders)) {
    for (const shared of data.shared_folders) {
      if (!shared || typeof shared !== "object") continue;
      const item = shared as Record<string, unknown>;
      const path = cleanText(item.path ?? item.name ?? item.folder);
      if (path) folderNames.add(path);
    }
  }

  for (const rec of records) {
    if (!rec || typeof rec !== "object") continue;
    const r = rec as Record<string, unknown>;
    const url = cleanText(r.login_url ?? r.url);
    const username = cleanText(r.login ?? r.username);
    const password = typeof r.password === "string" ? r.password.trim() : toKeeperString(r.password).trim();
    const title = cleanText(r.title ?? r.name);
    let notes = typeof r.notes === "string" ? r.notes.trim() : toKeeperString(r.notes).trim();
    const parsedFields = parseKeeperCustomFields(r.custom_fields);
    const folderPaths = parseKeeperFolderPaths(r);
    for (const folderPath of folderPaths) folderNames.add(folderPath);

    if (skipped) {
      const pushAttachment = (name: string): void => {
        skipped.push({
          source: "keeper-json",
          type: "attachment",
          name: title || "Keeper record",
          reason: `Attachment "${name}" was not imported: VaultKeepR cannot store entry attachments`
        });
      };
      for (const attachment of Array.isArray(r.attachments) ? r.attachments : []) {
        const att = attachment && typeof attachment === "object" ? attachment as Record<string, unknown> : {};
        const name = cleanText(att.name ?? att.title ?? att.file_uid ?? att.fileUid) || "attachment";
        pushAttachment(name);
      }
      for (const name of parsedFields.fileRefNames) pushAttachment(name);
    }

    const rootTotp = cleanText(r.totp ?? r.$oneTimeCode);
    const totp = parsedFields.oneTimeCode
      ? parseKeeperTotp(parsedFields.oneTimeCode)
      : rootTotp
        ? parseKeeperTotp(rootTotp)
        : undefined;

    if (folderPaths.length > 1) {
      const line = `Keeper folders: ${folderPaths.join(", ")}`;
      notes = notes ? `${notes}\n\n${line}` : line;
    }

    const fields = parsedFields.fields;
    const hasContent = !!(url || username || password || title || notes || fields.length > 0 || totp);
    if (!hasContent) continue;

    const entry = createEntry({
      url,
      username,
      password,
      title: title || undefined,
      notes: notes || undefined,
      totpSecret: totp?.secret,
      totpAlgorithm: totp?.algorithm,
      folder: folderPaths[0] || "identifiants",
      ...(fields.length > 0 ? { customFields: fields } : {})
    });
    vault.entries.push(entry);
  }

  vault.folders = [...folderNames];
  return vault;
}

export function importKeeperCsv(text: string): Vault {
  return importCsv(text);
}
