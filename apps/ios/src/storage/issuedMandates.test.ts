import { describe, it, expect, vi, beforeEach } from "vitest";

// AsyncStorage is mocked: the issued-mandate records live under one key.
const store = new Map<string, string>();
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: async (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: async (k: string) => {
      store.delete(k);
    }
  }
}));

import {
  clearIssuedMandates,
  getActiveMandates,
  isEntryDelegated,
  recordIssuedMandate
} from "./issuedMandates";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = 1_700_000_000_000;

beforeEach(() => {
  store.clear();
});

describe("issued mandate records", () => {
  it("starts empty and never throws without a record", async () => {
    expect(await getActiveMandates(NOW)).toEqual([]);
    expect(await isEntryDelegated("entry-1", NOW)).toBe(false);
  });

  it("tells whether an entry is still delegated to a live mandate", async () => {
    await recordIssuedMandate(
      {
        agent: "VaultKeepR agent CLI",
        issuedAt: NOW,
        expiresAt: NOW + 30 * DAY_MS,
        entryIds: ["entry-1", "entry-2"]
      },
      NOW
    );

    expect(await isEntryDelegated("entry-1", NOW + DAY_MS)).toBe(true);
    expect(await isEntryDelegated("entry-9", NOW + DAY_MS)).toBe(false);
  });

  it("ignores mandates that already expired", async () => {
    await recordIssuedMandate(
      {
        agent: "old agent",
        issuedAt: NOW - 40 * DAY_MS,
        expiresAt: NOW - 10 * DAY_MS,
        entryIds: ["entry-1"]
      },
      NOW - 40 * DAY_MS
    );

    expect(await getActiveMandates(NOW)).toEqual([]);
    expect(await isEntryDelegated("entry-1", NOW)).toBe(false);
  });

  it("keeps the newest records first and drops expired ones on write", async () => {
    await recordIssuedMandate(
      {
        agent: "old agent",
        issuedAt: NOW - 40 * DAY_MS,
        expiresAt: NOW - 10 * DAY_MS,
        entryIds: ["entry-old"]
      },
      NOW - 40 * DAY_MS
    );
    await recordIssuedMandate(
      {
        agent: "current agent",
        issuedAt: NOW,
        expiresAt: NOW + 30 * DAY_MS,
        entryIds: ["entry-1"]
      },
      NOW
    );

    const active = await getActiveMandates(NOW);
    expect(active).toHaveLength(1);
    expect(active[0]?.agent).toBe("current agent");
    expect(active[0]?.entryIds).toEqual(["entry-1"]);
  });

  it("stores ids and timestamps only, never a value or the sealed file", async () => {
    await recordIssuedMandate(
      {
        agent: "VaultKeepR agent CLI",
        issuedAt: NOW,
        expiresAt: NOW + 30 * DAY_MS,
        entryIds: ["entry-1"]
      },
      NOW
    );

    const raw = store.get("vaultkeeper_issued_mandates") ?? "";
    expect(raw).not.toContain("password");
    expect(raw).not.toContain("box");
    expect(raw).not.toContain("payload");
    const parsed = JSON.parse(raw) as Record<string, unknown>[];
    expect(Object.keys(parsed[0] ?? {}).sort()).toEqual([
      "agent",
      "entryIds",
      "expiresAt",
      "issuedAt"
    ]);
  });

  it("ignores a corrupted record instead of throwing", async () => {
    store.set("vaultkeeper_issued_mandates", "{nope");
    expect(await getActiveMandates(NOW)).toEqual([]);

    store.set("vaultkeeper_issued_mandates", JSON.stringify([{ agent: 1 }]));
    expect(await getActiveMandates(NOW)).toEqual([]);
  });

  it("forgets every record on clear", async () => {
    await recordIssuedMandate(
      {
        agent: "VaultKeepR agent CLI",
        issuedAt: NOW,
        expiresAt: NOW + 30 * DAY_MS,
        entryIds: ["entry-1"]
      },
      NOW
    );
    await clearIssuedMandates();

    expect(await isEntryDelegated("entry-1", NOW)).toBe(false);
  });
});