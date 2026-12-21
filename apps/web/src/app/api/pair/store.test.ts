import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import { mkdtempSync, rmSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-pair-store-"));
process.env.PAIR_STORE_DIR = TMP_DIR;

afterAll(() => {
  delete process.env.PAIR_STORE_DIR;
  rmSync(TMP_DIR, { recursive: true, force: true });
});

beforeEach(() => {
  vi.useRealTimers();
  rmSync(TMP_DIR, { recursive: true, force: true });
  mkdirSync(TMP_DIR, { recursive: true });
});

afterEach(() => {
  vi.useRealTimers();
});

import type { PairSession } from "./store";

const PUB_A = "ab".repeat(65);
const PUB_B = "cd".repeat(65);
const PUB_C = "ef".repeat(65);
const STORE_FILE = join(TMP_DIR, "pair-sessions.json");
const START = Date.parse("2026-01-01T00:00:00Z");

async function freshStore() {
  vi.resetModules();
  return await import("./store");
}

function readStoreFile(): Record<string, PairSession> {
  return JSON.parse(readFileSync(STORE_FILE, "utf-8")) as Record<string, PairSession>;
}

function completeSendFlow(store: typeof import("./store"), id: string): void {
  store.createPairSession(id, PUB_A, "Desktop", "send");
  expect(store.acceptPairSession(id, PUB_B)).toBe(true);
  expect(store.completePairSession(id, PUB_C, "payload-blob")).toBe(true);
}

describe("pair store file-backed", () => {
  it("createPairSession keeps 5-minute TTL and persists to disk", async () => {
    const store = await freshStore();
    const session = store.createPairSession("sid-ttl", PUB_A, "Phone A");
    expect(session.expiresAt - session.createdAt).toBe(5 * 60 * 1000);
    expect(existsSync(STORE_FILE)).toBe(true);
    expect(readStoreFile()["sid-ttl"]?.targetPublicKeyHex).toBe(PUB_A);
    // No request attached: the session shape stays exactly what old clients see.
    expect(readStoreFile()["sid-ttl"]?.request).toBeUndefined();
  });

  it("persists the optional mandate request and reloads it on a fresh instance", async () => {
    const { buildAgentMandateRequest } = await import("@vaultkeepr/core");
    const request = buildAgentMandateRequest({
      now: START,
      ttlDays: 7,
      entries: [{ entryId: "e1", bin: "gh", urlPrefixes: ["https://api.github.com"] }]
    });
    const store = await freshStore();
    store.createPairSession("sid-request", PUB_A, "Agent CLI", "receive", request);
    expect(readStoreFile()["sid-request"]?.request).toEqual(request);

    const reloaded = await freshStore();
    expect(reloaded.getPairSession("sid-request")?.request).toEqual(request);
  });

  it("persist survives restart: fresh instance reloads sessions from the same file", async () => {
    const first = await freshStore();
    const created = first.createPairSession("sid-restart", PUB_A, "Phone B");

    const reloaded = await freshStore();
    const session = reloaded.getPairSession("sid-restart");
    expect(session).toBeDefined();
    expect(session?.targetPublicKeyHex).toBe(PUB_A);
    expect(session?.targetDeviceName).toBe("Phone B");
    expect(session?.mode).toBe("receive");
    expect(session?.completed).toBe(false);
    expect(session?.consumed).toBe(false);
    expect(session?.createdAt).toBe(created.createdAt);
    expect(session?.expiresAt).toBe(created.expiresAt);
    expect(reloaded.getPairSessionCount()).toBe(1);
  });

  it("TTL respected after reload: expired sessions are purged, live ones survive", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
    const first = await freshStore();
    first.createPairSession("sid-expired", PUB_A, "Phone C");
    vi.setSystemTime(START + 60_000);
    first.createPairSession("sid-fresh", PUB_B, "Phone D");
    vi.setSystemTime(START + 5 * 60_000 + 30_000);

    expect(first.getPairSession("sid-expired")).toBeUndefined();
    expect(first.getPairSession("sid-fresh")).toBeDefined();

    const reloaded = await freshStore();
    expect(reloaded.getPairSession("sid-expired")).toBeUndefined();
    expect(reloaded.getPairSession("sid-fresh")?.targetPublicKeyHex).toBe(PUB_B);
    expect(reloaded.getPairSessionCount()).toBe(1);
  });

  it("one-shot consume: payload delivered once, consumed flag persisted across restart", async () => {
    vi.useFakeTimers();
    const first = await freshStore();
    completeSendFlow(first, "sid-send");

    const delivered = first.consumePairSession("sid-send");
    expect(delivered?.sourcePublicKeyHex).toBe(PUB_C);
    expect(delivered?.encryptedPayload).toBe("payload-blob");
    expect(first.consumePairSession("sid-send")).toBeUndefined();

    const reloaded = await freshStore();
    const consumed = reloaded.getPairSession("sid-send");
    expect(consumed?.consumed).toBe(true);
    expect(consumed?.completed).toBe(true);
    expect(consumed?.encryptedPayload).toBe("payload-blob");
    expect(reloaded.consumePairSession("sid-send")).toBeUndefined();
  });

  it("consumed session purged from memory and disk 10s after consume", async () => {
    vi.useFakeTimers();
    const store = await freshStore();
    completeSendFlow(store, "sid-purge");
    expect(store.consumePairSession("sid-purge")).toBeDefined();

    vi.advanceTimersByTime(10_000);
    expect(store.getPairSession("sid-purge")).toBeUndefined();
    expect(Object.keys(readStoreFile())).not.toContain("sid-purge");
  });

  it("cancelled sessions purged from memory and file, not resurrected on reload", async () => {
    const first = await freshStore();
    first.createPairSession("sid-cancel", PUB_A, "Phone E");
    expect(first.getPairSession("sid-cancel")).toBeDefined();

    first.deletePairSession("sid-cancel");
    expect(first.getPairSession("sid-cancel")).toBeUndefined();
    expect(Object.keys(readStoreFile())).toHaveLength(0);

    const reloaded = await freshStore();
    expect(reloaded.getPairSession("sid-cancel")).toBeUndefined();
    expect(reloaded.getPairSessionCount()).toBe(0);
  });

  it("atomic write: file stays valid JSON with no leftover tmp under sequential ops", async () => {
    const store = await freshStore();
    for (let i = 0; i < 25; i++) {
      const id = `sid-seq-${i}`;
      store.createPairSession(id, PUB_A, `Device ${i}`);
      const parsed = readStoreFile();
      expect(parsed[id]?.targetDeviceName).toBe(`Device ${i}`);
      expect(existsSync(`${STORE_FILE}.tmp`)).toBe(false);
    }
    for (let i = 0; i < 25; i++) {
      store.deletePairSession(`sid-seq-${i}`);
      JSON.parse(readFileSync(STORE_FILE, "utf-8"));
      expect(existsSync(`${STORE_FILE}.tmp`)).toBe(false);
    }
    expect(store.getPairSessionCount()).toBe(0);
  });

  it("corrupt store file boots empty without throwing", async () => {
    writeFileSync(STORE_FILE, "{not-valid-json", "utf-8");
    const store = await freshStore();
    expect(store.getPairSessionCount()).toBe(0);
    expect(store.getPairSession("sid-any")).toBeUndefined();
    expect(store.createPairSession("sid-recover", PUB_A, "Phone F").sessionId).toBe("sid-recover");
    expect(readStoreFile()["sid-recover"]?.targetDeviceName).toBe("Phone F");
  });

  it("expired accept and complete attempts are rejected after reload", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
    const first = await freshStore();
    first.createPairSession("sid-stale", PUB_A, "Phone G", "send");
    vi.setSystemTime(START + 6 * 60_000);

    const reloaded = await freshStore();
    expect(reloaded.acceptPairSession("sid-stale", PUB_B)).toBe(false);
    expect(reloaded.completePairSession("sid-stale", PUB_C, "x")).toBe(false);
    expect(reloaded.getPairSessionCount()).toBe(0);
  });
});
