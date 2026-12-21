import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "fs";
import { join, dirname } from "path";
import type { AgentMandateRequest } from "@vaultkeepr/core";

export interface PairSession {
  sessionId: string;
  targetPublicKeyHex: string;
  targetDeviceName: string;

  mode: "receive" | "send";

  /**
   * Mandate request attached by `vaultkeeper agent mandate` (option A): the
   * phone pre-fills its emission screen from it, then Justin confirms and the
   * phone signs. Additive and optional, so a session without it keeps the old
   * manual flow.
   */
  request?: AgentMandateRequest;

  sourcePublicKeyHex?: string;
  encryptedPayload?: string;

  receiverPublicKeyHex?: string;

  completed: boolean;
  consumed: boolean;

  createdAt: number;
  expiresAt: number;
}

const SESSION_TTL_MS = 5 * 60 * 1000;
const MAX_PAYLOAD_SIZE = 5 * 1024 * 1024;
const FILENAME = "pair-sessions.json";

type StoreData = Record<string, PairSession>;

const _store: Map<string, PairSession> = new Map();
let loaded = false;

function filePath(): string {
  const dir =
  typeof process.env.PAIR_STORE_DIR === "string" && process.env.PAIR_STORE_DIR ?
  process.env.PAIR_STORE_DIR :
  join(process.cwd(), "data");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return join(dir, FILENAME);
}

function load(): void {
  loaded = true;
  try {
    const p = filePath();
    if (!existsSync(p)) return;
    const data = JSON.parse(readFileSync(p, "utf-8")) as StoreData;
    const now = Date.now();
    for (const [k, v] of Object.entries(data)) {
      if (!v || typeof v !== "object" || typeof v.sessionId !== "string") continue;
      if (typeof v.expiresAt !== "number" || v.expiresAt <= now) continue;
      _store.set(k, v);
    }
  } catch (e) {
    console.warn("[pair-store] load failed:", e instanceof Error ? e.message : e);
  }
}

function persist(): void {
  try {
    const p = filePath();
    const obj: StoreData = {};
    for (const [k, v] of _store) obj[k] = v;
    const dir = dirname(p);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const tmpPath = `${p}.tmp`;
    writeFileSync(tmpPath, JSON.stringify(obj), "utf-8");
    renameSync(tmpPath, p);
  } catch (e) {
    console.warn("[pair-store] persist failed:", e instanceof Error ? e.message : e);
  }
}

function cleanupExpired(): void {
  const now = Date.now();
  for (const [id, session] of _store.entries()) {
    if (session.expiresAt <= now) {
      _store.delete(id);
    }
  }
}

function getStore(): Map<string, PairSession> {
  if (!loaded) load();
  cleanupExpired();
  return _store;
}

export function createPairSession(
sessionId: string,
targetPublicKeyHex: string,
targetDeviceName: string,
mode: "receive" | "send" = "receive",
request?: AgentMandateRequest)
: PairSession {
  const store = getStore();
  const session: PairSession = {
    sessionId,
    targetPublicKeyHex,
    targetDeviceName,
    mode,
    ...(request === undefined ? {} : { request }),
    completed: false,
    consumed: false,
    createdAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS
  };
  store.set(sessionId, session);
  persist();
  return session;
}

export function acceptPairSession(
sessionId: string,
receiverPublicKeyHex: string)
: boolean {
  const store = getStore();
  const session = store.get(sessionId);
  if (!session) return false;
  if (session.mode !== "send") return false;
  if (session.receiverPublicKeyHex) return false;
  if (session.expiresAt <= Date.now()) {
    store.delete(sessionId);
    return false;
  }
  session.receiverPublicKeyHex = receiverPublicKeyHex;
  persist();
  return true;
}

export function getPairSession(sessionId: string): PairSession | undefined {
  const store = getStore();
  return store.get(sessionId);
}

export function completePairSession(
sessionId: string,
sourcePublicKeyHex: string,
encryptedPayload: string)
: boolean {
  const store = getStore();
  const session = store.get(sessionId);
  if (!session) return false;
  if (session.completed) return false;
  if (session.expiresAt <= Date.now()) {
    store.delete(sessionId);
    return false;
  }
  if (encryptedPayload.length > MAX_PAYLOAD_SIZE * 2) return false;

  session.sourcePublicKeyHex = sourcePublicKeyHex;
  session.encryptedPayload = encryptedPayload;
  session.completed = true;
  persist();
  return true;
}

export function consumePairSession(sessionId: string): PairSession | undefined {
  const store = getStore();
  const session = store.get(sessionId);
  if (!session || !session.completed || session.consumed) return undefined;

  session.consumed = true;
  persist();

  setTimeout(() => {
    if (_store.get(sessionId) === session) {
      _store.delete(sessionId);
      persist();
    }
  }, 10_000);

  return session;
}

export function deletePairSession(sessionId: string): void {
  const store = getStore();
  if (!store.has(sessionId)) return;
  store.delete(sessionId);
  persist();
}

export function getPairSessionCount(): number {
  return getStore().size;
}
