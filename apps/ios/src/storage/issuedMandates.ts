import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Local record of the agent mandates this phone issued.
 *
 * The phone is a pure issuer: the sealed mandate file never lands here. What
 * it does keep is the *scope* — agent name, timestamps, entry ids — so the
 * entry editors can warn that a delegated entry no longer matches the mandate
 * the agent holds (a mandate is a snapshot, it does not follow later edits).
 *
 * Non-secret by construction: no value, no key, no sealed blob, only ids the
 * phone already knows and the timestamps it handed to `issueAgentMandate`.
 */
export interface IssuedMandateRecord {
  /** Device name the mandate names as its agent. */
  agent: string;
  issuedAt: number;
  expiresAt: number;
  /** Entries scoped by the mandate; ids only. */
  entryIds: string[];
}

const STORAGE_KEY = "vaultkeeper_issued_mandates";
/** Enough history to cover the current mandates, never an unbounded log. */
const MAX_RECORDS = 10;

function isRecord(value: unknown): value is IssuedMandateRecord {
  const record = value as IssuedMandateRecord | null;
  return (
    typeof record === "object" &&
    record !== null &&
    typeof record.agent === "string" &&
    typeof record.issuedAt === "number" &&
    typeof record.expiresAt === "number" &&
    Array.isArray(record.entryIds) &&
    record.entryIds.every((id) => typeof id === "string")
  );
}

function parse(raw: string | null): IssuedMandateRecord[] {
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isRecord);
  } catch {
    return [];
  }
}

/**
 * Prunes expired mandates and keeps the most recent ones. A mandate no longer
 * valid cannot explain an edit, so it is dropped instead of piling up.
 */
function prune(records: IssuedMandateRecord[], now: number): IssuedMandateRecord[] {
  return records
    .filter((record) => record.expiresAt > now)
    .sort((a, b) => b.issuedAt - a.issuedAt)
    .slice(0, MAX_RECORDS);
}

/** Records a freshly issued mandate. Best-effort: never blocks the issuance. */
export async function recordIssuedMandate(
  record: IssuedMandateRecord,
  now: number = Date.now()
): Promise<void> {
  try {
    const existing = prune(parse(await AsyncStorage.getItem(STORAGE_KEY)), now);
    const next = prune([record, ...existing], now);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // local hint only: a storage failure must never fail the mandate issuance
  }
}

/** Mandates still valid at `now`. */
export async function getActiveMandates(
  now: number = Date.now()
): Promise<IssuedMandateRecord[]> {
  try {
    return prune(parse(await AsyncStorage.getItem(STORAGE_KEY)), now);
  } catch {
    return [];
  }
}

/**
 * Whether an entry is scoped by a still-valid mandate: the condition for the
 * "re-issue the mandate" hint on the entry editors.
 */
export async function isEntryDelegated(
  entryId: string,
  now: number = Date.now()
): Promise<boolean> {
  const mandates = await getActiveMandates(now);
  return mandates.some((mandate) => mandate.entryIds.includes(entryId));
}

/** Forgets every record (used on vault wipe/sign-out). */
export async function clearIssuedMandates(): Promise<void> {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
    // nothing to do: the next read simply returns no record
  }
}