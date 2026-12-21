import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "fs";
import { join } from "path";
import { logger } from "@vaultkeepr/logger";

const ORDERS_FILENAME = "crypto-orders.json";

function getDataDir(): string {
  const dirEnv = process.env.PREMIUM_STORE_DIR?.trim();
  if (dirEnv) return dirEnv;
  try {
    const dir = join(process.cwd(), "data");
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    return dir;
  } catch {
    return "";
  }
}

export type CryptoCurrency = "USDC" | "ETH" | "BTC" | "SOL";

export interface CryptoOrderRecord {
  orderId: string;
  index: number;
  currency: CryptoCurrency;
  address: string;
  amount: string;
  createdAt: string;
  expiresAt: string;
  status: "pending" | "paid" | "expired";
  licenseKey?: string;
  /** Shared with the buyer at order creation; required to read the license key back. */
  claimSecret?: string;
}

let _ordersStore: Map<string, CryptoOrderRecord> | null = null;

function loadOrdersFromFile(): Map<string, CryptoOrderRecord> {
  const dir = getDataDir();
  if (!dir) return new Map();
  try {
    const raw = readFileSync(join(dir, ORDERS_FILENAME), "utf-8");
    const data = JSON.parse(raw) as Record<string, CryptoOrderRecord>;
    return new Map(Object.entries(data));
  } catch {
    return new Map();
  }
}

function saveOrdersToFile(map: Map<string, CryptoOrderRecord>): void {
  const dir = getDataDir();
  if (!dir) return;
  try {
    const filePath = join(dir, ORDERS_FILENAME);
    const tmpPath = filePath + ".tmp";
    writeFileSync(tmpPath, JSON.stringify(Object.fromEntries(map), null, 2), "utf-8");
    renameSync(tmpPath, filePath);
  } catch (e) { logger.warn("[web] premium crypto store write failed:", (e as Error)?.message); }
}

export function getCryptoOrdersStore(): Map<string, CryptoOrderRecord> {
  if (!_ordersStore) {
    _ordersStore = typeof window === "undefined" ? loadOrdersFromFile() : new Map();
  }
  return _ordersStore;
}

export function persistCryptoOrdersStore(): void {
  if (_ordersStore && typeof window === "undefined") {
    saveOrdersToFile(_ordersStore);
  }
}





// Index reserved by a request that has not written its order yet. Two orders must never
// share an address: with the same address and the same amount, one payment would credit both.
const _reservedIndex: Partial<Record<CryptoCurrency, number>> = {};

export function getNextDerivationIndex(currency: CryptoCurrency): number {
  let next = _reservedIndex[currency];
  if (next === undefined) {
    const store = getCryptoOrdersStore();
    let maxIndex = -1;
    for (const order of store.values()) {
      if (order.currency === currency && order.index > maxIndex) {
        maxIndex = order.index;
      }
    }
    next = maxIndex + 1;
  }
  // This function is synchronous, so nothing can interleave between the read and the store.
  _reservedIndex[currency] = next + 1;
  return next;
}