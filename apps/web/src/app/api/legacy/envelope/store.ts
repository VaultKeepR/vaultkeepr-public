import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "fs";
import { join, dirname } from "path";
import { parseEnvelopeBundleJson } from "@vaultkeepr/legacy";

type Entry = {
  owner: string;
  createdAt: number;
  bundle: string;
  /** Account that signed the arm request (the owner key behind the Smart Account). */
  signer?: string;
  /** Hashed opaque lookup keys of the heirs, one per envelope; absent on envelopes armed by older builds. */
  lookupKeyHashes?: string[];
  /** Maps each lookup key hash to the registered beneficiary address it belongs to (may be absent on older envelopes). */
  lookupKeyBeneficiaries?: Record<string, string>;
};
type StoreData = Record<string, Entry>;

const FILENAME = "legacy-envelopes.json";
const MAX_ENTRIES = 2_000;

function getFilePath(): string {
  if (typeof process.env.VAULT_CID_STORE_DIR === "string" && process.env.VAULT_CID_STORE_DIR) {
    return join(process.env.VAULT_CID_STORE_DIR, FILENAME);
  }
  try {
    const dir = join(process.cwd(), "data");
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    return join(dir, FILENAME);
  } catch {
    return "";
  }
}

function loadFromFile(): Map<string, Entry> {
  const path = getFilePath();
  if (!path) return new Map();
  try {
    const raw = readFileSync(path, "utf-8");
    const data = JSON.parse(raw) as StoreData;
    return new Map(Object.entries(data));
  } catch {
    return new Map();
  }
}

function saveToFile(map: Map<string, Entry>): void {
  const path = getFilePath();
  if (!path) throw new Error("legacy envelope store path unavailable");
  const dir = dirname(path);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const data: StoreData = Object.fromEntries(map);
  const tmpPath = path + ".tmp";
  writeFileSync(tmpPath, JSON.stringify(data), "utf-8");
  renameSync(tmpPath, path);
}

let _store: Map<string, Entry> | null = null;

function getStore(): Map<string, Entry> {
  if (!_store) _store = typeof window === "undefined" ? loadFromFile() : new Map();
  return _store;
}

export function putEnvelope(cid: string, entry: Entry): void {
  const store = getStore();
  const previous = store.get(cid);
  store.set(cid, entry);
  const evicted: Array<[string, Entry]> = [];
  while (store.size > MAX_ENTRIES) {
    const oldest = store.keys().next();
    if (oldest.done) break;
    const value = store.get(oldest.value);
    if (value) evicted.push([oldest.value, value]);
    store.delete(oldest.value);
  }
  try {
    saveToFile(store);
  } catch (e) {
    if (previous) store.set(cid, previous); else store.delete(cid);
    for (const [key, value] of evicted) store.set(key, value);
    throw e instanceof Error ? e : new Error("legacy envelope store write failed");
  }
}

export function getEnvelope(cid: string): Entry | null {
  return getStore().get(cid) ?? null;
}

/**
 * Registered beneficiary address for one lookup key hash. New envelopes carry the mapping explicitly; envelopes
 * stored before that field keep the bundle order, where envelopes and lookup keys were built in beneficiary order.
 */
export function beneficiaryForLookupKeyHash(entry: Entry, lookupKeyHash: string): string | null {
  const direct = entry.lookupKeyBeneficiaries?.[lookupKeyHash];
  if (direct) return direct.toLowerCase();
  const hashes = entry.lookupKeyHashes;
  if (!hashes || hashes.length === 0) return null;
  const index = hashes.indexOf(lookupKeyHash);
  if (index < 0) return null;
  try {
    const parsed = parseEnvelopeBundleJson(entry.bundle);
    const address = Object.keys(parsed.envelopes)[index];
    return address ? address.toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * Newest stored envelope signed by this account: the legacy currently armed by that account. A signed envelope
 * belongs to the account that signed its submission; matching only the owner field would let any signer attach an
 * envelope to someone else's owner address and hijack their latest-pointer relay. Older entries without a signer
 * fall back to the owner field.
 */
export function getLatestEnvelopeForWallet(walletAddress: string): { envelopeCid: string; entry: Entry } | null {
  const wallet = (walletAddress || "").toLowerCase();
  if (!wallet) return null;
  let found: { envelopeCid: string; entry: Entry } | null = null;
  for (const [envelopeCid, entry] of getStore()) {
    const owner = (entry.owner || "").toLowerCase();
    const signer = (entry.signer || "").toLowerCase();
    if (signer) {
      if (signer !== wallet) continue;
    } else if (owner !== wallet) {
      continue;
    }
    if (!found || entry.createdAt >= found.entry.createdAt) found = { envelopeCid, entry };
  }
  return found;
}
