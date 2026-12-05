import { entryUrlOrigin } from "./agent-presets";

/**
 * Mandate request carried by an agent pairing QR (option A, Justin's decision:
 * the phone stays the only signer).
 *
 * The terminal asks for a mandate; the phone pre-fills its emission screen from
 * this request, Justin reviews and confirms, then the phone seals the mandate as
 * today. Nothing here is a secret: entry ids, a binary name, domain prefixes and
 * a lifetime. It is still parsed fail-closed on the phone side, because it
 * arrives from the network (relay session) and must never crash the scan flow.
 */
export const AGENT_MANDATE_REQUEST_KIND = "agent-mandate-request" as const;

export const AGENT_MANDATE_REQUEST_MAX_ENTRIES = 50;
export const AGENT_MANDATE_REQUEST_MAX_TTL_DAYS = 365;
export const AGENT_MANDATE_REQUEST_DEFAULT_TTL_DAYS = 30;

const MAX_ENTRY_ID_LENGTH = 128;
const MAX_BIN_LENGTH = 120;
const MAX_ARGV_PART_LENGTH = 120;
const MAX_ARGV_PARTS = 16;
const MAX_PREFIX_LENGTH = 300;
const MAX_PREFIXES = 10;

export interface AgentMandateRequestEntry {
  /** Vault entry id, as listed by `vaultkeeper list`. */
  entryId: string;
  /** Binary the entry may be handed to (`gh`, `vaultkeeper-agent-http`). */
  bin: string;
  argvPrefix?: string[];
  urlPrefixes?: string[];
}

export interface AgentMandateRequest {
  version: 1;
  kind: typeof AGENT_MANDATE_REQUEST_KIND;
  createdAt: number;
  ttlDays: number;
  entries: AgentMandateRequestEntry[];
}

export interface BuildAgentMandateRequestInput {
  entries: AgentMandateRequestEntry[];
  ttlDays?: number;
  now?: number;
}

function cleanStrings(values: readonly string[] | undefined, maxLength: number): string[] | undefined {
  if (values === undefined) return undefined;
  const cleaned = values.map((value) => value.trim()).filter((value) => value !== "");
  if (cleaned.length === 0) return undefined;
  if (cleaned.length > (maxLength === MAX_PREFIX_LENGTH ? MAX_PREFIXES : MAX_ARGV_PARTS)) {
    throw new Error("trop de valeurs dans une entrée de la demande");
  }
  for (const value of cleaned) {
    if (value.length > maxLength) throw new Error("valeur trop longue dans la demande");
  }
  return cleaned;
}

/**
 * Builds a request from validated terminal input. Unlike {@link parseAgentMandateRequest}
 * this one throws: the terminal user can fix the flags, the phone cannot fix a
 * broken payload and must simply ignore it.
 */
export function buildAgentMandateRequest(
  input: BuildAgentMandateRequestInput
): AgentMandateRequest {
  const ttlDays = input.ttlDays ?? AGENT_MANDATE_REQUEST_DEFAULT_TTL_DAYS;
  if (!Number.isInteger(ttlDays) || ttlDays < 1 || ttlDays > AGENT_MANDATE_REQUEST_MAX_TTL_DAYS) {
    throw new Error(
      `--ttl-days attend un entier entre 1 et ${AGENT_MANDATE_REQUEST_MAX_TTL_DAYS}`
    );
  }
  if (input.entries.length === 0) {
    throw new Error("la demande doit nommer au moins une entrée");
  }
  if (input.entries.length > AGENT_MANDATE_REQUEST_MAX_ENTRIES) {
    throw new Error(`la demande est limitée à ${AGENT_MANDATE_REQUEST_MAX_ENTRIES} entrées`);
  }

  const entries: AgentMandateRequestEntry[] = input.entries.map((entry) => {
    const entryId = entry.entryId.trim();
    if (entryId === "" || entryId.length > MAX_ENTRY_ID_LENGTH) {
      throw new Error("identifiant d'entrée invalide dans la demande");
    }
    const bin = entry.bin.trim();
    if (bin === "" || bin.length > MAX_BIN_LENGTH) {
      throw new Error(`--bin est obligatoire (${MAX_BIN_LENGTH} caractères maximum)`);
    }
    const argvPrefix = cleanStrings(entry.argvPrefix, MAX_ARGV_PART_LENGTH);
    const urlPrefixes = cleanStrings(entry.urlPrefixes, MAX_PREFIX_LENGTH);
    return {
      entryId,
      bin,
      ...(argvPrefix === undefined ? {} : { argvPrefix }),
      ...(urlPrefixes === undefined ? {} : { urlPrefixes })
    };
  });

  return {
    version: 1,
    kind: AGENT_MANDATE_REQUEST_KIND,
    createdAt: input.now ?? Date.now(),
    ttlDays,
    entries
  };
}

function parseEntry(value: unknown): AgentMandateRequestEntry | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  const entryId = typeof raw.entryId === "string" ? raw.entryId.trim() : "";
  const bin = typeof raw.bin === "string" ? raw.bin.trim() : "";
  if (entryId === "" || entryId.length > MAX_ENTRY_ID_LENGTH) return null;
  if (bin === "" || bin.length > MAX_BIN_LENGTH) return null;

  const readList = (input: unknown, maxLength: number, maxItems: number): string[] | null => {
    if (input === undefined || input === null) return [];
    if (!Array.isArray(input) || input.length > maxItems) return null;
    const out: string[] = [];
    for (const item of input) {
      if (typeof item !== "string") return null;
      const trimmed = item.trim();
      if (trimmed === "" || trimmed.length > maxLength) return null;
      out.push(trimmed);
    }
    return out;
  };

  const argvPrefix = readList(raw.argvPrefix, MAX_ARGV_PART_LENGTH, MAX_ARGV_PARTS);
  const urlPrefixes = readList(raw.urlPrefixes, MAX_PREFIX_LENGTH, MAX_PREFIXES);
  if (argvPrefix === null || urlPrefixes === null) return null;

  return {
    entryId,
    bin,
    ...(argvPrefix.length === 0 ? {} : { argvPrefix }),
    ...(urlPrefixes.length === 0 ? {} : { urlPrefixes })
  };
}

/**
 * Fail-closed parse of an untrusted request (relay session payload). Returns
 * `null` for anything that is not a valid request, so an old or hostile
 * payload leaves the phone on the manual emission flow instead of breaking it.
 */
export function parseAgentMandateRequest(value: unknown): AgentMandateRequest | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  if (raw.version !== 1 || raw.kind !== AGENT_MANDATE_REQUEST_KIND) return null;

  const ttlDays = raw.ttlDays;
  if (
    typeof ttlDays !== "number" ||
    !Number.isInteger(ttlDays) ||
    ttlDays < 1 ||
    ttlDays > AGENT_MANDATE_REQUEST_MAX_TTL_DAYS
  ) {
    return null;
  }
  if (!Array.isArray(raw.entries) || raw.entries.length === 0) return null;
  if (raw.entries.length > AGENT_MANDATE_REQUEST_MAX_ENTRIES) return null;

  const entries: AgentMandateRequestEntry[] = [];
  const seen = new Set<string>();
  for (const candidate of raw.entries) {
    const entry = parseEntry(candidate);
    if (entry === null) return null;
    if (seen.has(entry.entryId)) return null;
    seen.add(entry.entryId);
    entries.push(entry);
  }

  const createdAt = typeof raw.createdAt === "number" && raw.createdAt > 0 ? raw.createdAt : 0;

  return {
    version: 1,
    kind: AGENT_MANDATE_REQUEST_KIND,
    createdAt,
    ttlDays,
    entries
  };
}

/**
 * Default allowed domains for a requested entry: its service URL origin, the
 * same default the mobile emission screen applies when an entry is selected.
 * Empty when the entry has no usable service URL (no restriction, as before).
 */
export function defaultMandateUrlPrefixes(serviceUrl: string | undefined): string[] {
  const origin = entryUrlOrigin(serviceUrl);
  return origin === null ? [] : [origin];
}