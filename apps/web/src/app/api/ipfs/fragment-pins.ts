import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";

export type FragmentPinKind = "document" | "cloud" | "other";

type PinEntry = { wallet: string; pinnedAt: number; kind?: FragmentPinKind };
type StoreData = Record<string, PinEntry>;

const FILENAME = "fragment-pins.json";
let store: StoreData = {};
let loaded = false;

function filePath(): string {
  const dir = process.env.ENTERPRISE_STORE_DIR || process.env.VAULT_CID_STORE_DIR || join(process.cwd(), "data");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return join(dir, FILENAME);
}

function load(): void {
  if (loaded) return;
  loaded = true;
  try {
    if (existsSync(filePath())) {
      const data = JSON.parse(readFileSync(filePath(), "utf-8"));
      store = data && typeof data === "object" ? data : {};
    }
  } catch (e) {
    console.warn("[fragment-pins] load failed:", e instanceof Error ? e.message : e);
  }
}

function persist(): void {
  try {
    writeFileSync(filePath(), JSON.stringify(store), "utf-8");
  } catch (e) {
    console.warn("[fragment-pins] persist failed:", e instanceof Error ? e.message : e);
  }
}

export function recordFragmentPin(cid: string, walletAddress: string, kind: FragmentPinKind = "other"): void {
  load();
  const key = cid.trim();
  if (!key || !walletAddress) return;
  store[key] = { wallet: walletAddress.trim().toLowerCase(), pinnedAt: Date.now(), kind };
  persist();
}

export function isFragmentPinOwner(cid: string, walletAddress: string): boolean {
  load();
  const entry = store[cid.trim()];
  return !!entry && entry.wallet === walletAddress.trim().toLowerCase();
}

export function countDocumentPinsForWallet(walletAddress: string): number {
  load();
  const wallet = walletAddress.trim().toLowerCase();
  let count = 0;
  for (const entry of Object.values(store)) {
    if (entry.wallet === wallet && entry.kind === "document") count++;
  }
  return count;
}

export function removeFragmentPin(cid: string, walletAddress: string): void {
  load();
  const key = cid.trim();
  const entry = store[key];
  if (!entry || entry.wallet !== walletAddress.trim().toLowerCase()) return;
  delete store[key];
  persist();
}
