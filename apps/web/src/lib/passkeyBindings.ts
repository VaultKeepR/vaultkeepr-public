




























import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "fs";
import { join } from "path";

const BINDINGS_FILENAME = "passkey-bindings.json";

export interface PasskeyBinding {
  syntheticAddress: string;
  stealthAddress: string;
  registeredAt: string;

  cidAtBinding?: string;
}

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

function loadFromFile(): Map<string, PasskeyBinding> {
  const dir = getDataDir();
  if (!dir) return new Map();
  try {
    const raw = readFileSync(join(dir, BINDINGS_FILENAME), "utf-8");
    const data = JSON.parse(raw) as Record<string, PasskeyBinding>;
    return new Map(Object.entries(data));
  } catch {
    return new Map();
  }
}

function saveToFile(map: Map<string, PasskeyBinding>): void {
  const dir = getDataDir();
  if (!dir) return;
  try {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const filePath = join(dir, BINDINGS_FILENAME);
    const tmpPath = filePath + ".tmp";
    writeFileSync(tmpPath, JSON.stringify(Object.fromEntries(map), null, 2), "utf-8");
    renameSync(tmpPath, filePath);
  } catch {

  }
}

let _store: Map<string, PasskeyBinding> | null = null;

function getStore(): Map<string, PasskeyBinding> {
  if (!_store) {
    _store = typeof window === "undefined" ? loadFromFile() : new Map();
  }
  return _store;
}

function persist(): void {

  if (process.env.NODE_ENV === "test" || process.env.VITEST) return;
  if (_store && typeof window === "undefined") saveToFile(_store);
}


export function getPasskeyBinding(syntheticAddress: string): PasskeyBinding | null {
  const k = syntheticAddress.trim().toLowerCase();
  if (!k) return null;
  return getStore().get(k) ?? null;
}





export function registerPasskeyBinding(args: {
  syntheticAddress: string;
  stealthAddress: string;
  cidAtBinding?: string;
}): {ok: true;binding: PasskeyBinding;} | {ok: false;error: string;} {
  const syn = args.syntheticAddress.trim().toLowerCase();
  const ste = args.stealthAddress.trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(syn)) {
    return { ok: false, error: "syntheticAddress format invalid" };
  }
  if (!/^0x[0-9a-f]{40}$/.test(ste)) {
    return { ok: false, error: "stealthAddress format invalid" };
  }

  const store = getStore();
  if (store.has(syn)) {
    return { ok: false, error: "binding already exists" };
  }

  const binding: PasskeyBinding = {
    syntheticAddress: syn,
    stealthAddress: ste,
    registeredAt: new Date().toISOString(),
    cidAtBinding: args.cidAtBinding
  };
  store.set(syn, binding);
  persist();
  return { ok: true, binding };
}


export function deletePasskeyBinding(syntheticAddress: string): boolean {
  const k = syntheticAddress.trim().toLowerCase();
  if (!k) return false;
  const store = getStore();
  const had = store.delete(k);
  if (had) persist();
  return had;
}


export function _resetPasskeyBindingsForTest(): void {
  _store = new Map();
}