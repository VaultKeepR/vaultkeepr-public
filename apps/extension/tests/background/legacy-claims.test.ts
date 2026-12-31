import { describe, expect, it, vi } from "vitest";

vi.mock("../../background-src/storage.js", () => ({
  encryptWithDeviceKey: async (plain: string) => `enc:${plain}`,
  decryptWithDeviceKey: async (blob: string) => (blob.startsWith("enc:") ? blob.slice(4) : null),
}));
vi.mock("@vaultkeepr/logger", () => ({
  logger: { debug: vi.fn(), error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

import {
  clearLegacyClaims,
  dropLegacyPendingClaims,
  loadLegacyClaims,
  promoteLegacyClaims,
  savePendingLegacyClaims,
} from "../../background-src/legacy-claims.js";

const OWNER = "0x1111111111111111111111111111111111111111";

function makeDeps() {
  const data = new Map<string, string>();
  return {
    data,
    deps: {
      get: async (key: string) => data.get(key),
      set: async (key: string, value: string) => {
        data.set(key, value);
      },
      remove: async (key: string) => {
        data.delete(key);
      },
      encrypt: async (plain: string) => `enc:${plain}`,
      decrypt: async (blob: string) => (blob.startsWith("enc:") ? blob.slice(4) : null),
    },
  };
}

const claims = [
  {
    label: "Alice",
    email: "alice@example.test",
    address: "0x3333333333333333333333333333333333333333",
    secret: "secret-1",
    claimUrl: "https://vaultkeepr.xyz/legacy/claim#secret-1",
    designatedBy: "address",
  },
];

describe("extension legacy claims encrypted storage", () => {
  it("stores pending claims encrypted, promotes them, loads them, and clears them", async () => {
    const { data, deps } = makeDeps();
    const cid = "sha256-" + "a".repeat(64);
    expect(await savePendingLegacyClaims(OWNER, cid, claims, deps)).toBe(true);
    expect(String(data.get("vaultKeeperLegacyPendingClaims")).startsWith("enc:")).toBe(true);
    expect(await loadLegacyClaims(OWNER, deps)).toEqual({ envelopeCid: cid, claims });
    expect(await promoteLegacyClaims(OWNER, cid, deps)).toEqual({ envelopeCid: cid, claims });
    expect(data.has("vaultKeeperLegacyPendingClaims")).toBe(false);
    expect(await loadLegacyClaims(OWNER, deps)).toEqual({ envelopeCid: cid, claims });
    await clearLegacyClaims(OWNER, deps);
    expect(await loadLegacyClaims(OWNER, deps)).toBeNull();
  });

  it("drops a refused pending claim without touching the confirmed links", async () => {
    const { deps } = makeDeps();
    const cidConfirmed = "sha256-" + "b".repeat(64);
    const cidPending = "sha256-" + "c".repeat(64);
    await savePendingLegacyClaims(OWNER, cidConfirmed, claims, deps);
    await promoteLegacyClaims(OWNER, cidConfirmed, deps);
    await savePendingLegacyClaims(OWNER, cidPending, claims, deps);
    await dropLegacyPendingClaims(OWNER, cidPending, deps);
    expect(await loadLegacyClaims(OWNER, deps)).toEqual({
      envelopeCid: cidConfirmed,
      claims,
    });
  });
});
