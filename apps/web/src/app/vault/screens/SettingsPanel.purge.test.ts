// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
const storage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, String(v)); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
};
Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
Object.defineProperty(window, "localStorage", { value: storage, configurable: true });

const cleared = vi.fn(async () => {});
vi.mock("@/lib/vault-web/storeIndexedDb", () => ({
  createIndexedDbVaultStore: () => ({ clear: cleared }),
}));

import { purgeLocalData } from "./SettingsPanel";

beforeEach(() => {
  localStorage.clear();
  cleared.mockClear();
});

describe("purgeLocalData", () => {
  it("removes local vault keys and both legacy claim link stores", async () => {
    localStorage.setItem("vk-vault", "blob");
    localStorage.setItem("vaultKeeperLegacyClaims", JSON.stringify({ owner: { claims: [{ secret: "s1" }] } }));
    localStorage.setItem("vaultKeeperLegacyPendingClaims", JSON.stringify({ owner: { cid: { claims: [{ secret: "s2" }] } } }));
    localStorage.setItem("vaultKeeperLegacyBeneficiaries", JSON.stringify([{ label: "Alice" }]));
    localStorage.setItem("unrelated", "keep");
    await purgeLocalData();
    expect(cleared).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("vk-vault")).toBeNull();
    expect(localStorage.getItem("vaultKeeperLegacyClaims")).toBeNull();
    expect(localStorage.getItem("vaultKeeperLegacyPendingClaims")).toBeNull();
    expect(localStorage.getItem("vaultKeeperLegacyBeneficiaries")).toBeNull();
    expect(localStorage.getItem("unrelated")).toBe("keep");
  });
});
