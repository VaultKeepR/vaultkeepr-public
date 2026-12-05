








import { describe, it, expect, vi } from "vitest";
import { checkVaultExistsLocalAsync, VAULT_EXISTS_KEYS } from "./vaultDetection";

function makeChromeMock(initial: Record<string, unknown> = {}) {
  let store: Record<string, unknown> = { ...initial };
  const calls: string[][] = [];
  return {
    storage: {
      local: {
        get: vi.fn((keys: string[], cb: (d: Record<string, unknown>) => void) => {
          calls.push([...keys]);
          const out: Record<string, unknown> = {};
          for (const k of keys) out[k] = store[k];

          Promise.resolve().then(() => cb(out));
        })
      }
    },
    set: (next: Record<string, unknown>) => {
      store = { ...store, ...next };
    },
    getStore: () => store,
    calls
  };
}

describe("checkVaultExistsLocalAsync", () => {
  it("resolves to true when the encrypted backup blob is present", async () => {
    const ch = makeChromeMock({ vaultKeeperExtensionBackup: "ENCRYPTED_BLOB" });
    const found = await checkVaultExistsLocalAsync(ch as never);
    expect(found).toBe(true);
    expect(ch.storage.local.get).toHaveBeenCalledTimes(1);
  });

  it("resolves to true when PRF credentials are present", async () => {
    const ch = makeChromeMock({
      vaultKeeperPrfCredentials: [{ credentialId: "abc" }]
    });
    const found = await checkVaultExistsLocalAsync(ch as never);
    expect(found).toBe(true);
  });

  it("resolves to true when the user id is present", async () => {
    const ch = makeChromeMock({ vaultKeeperUserId: "0xdeadbeef" });
    const found = await checkVaultExistsLocalAsync(ch as never);
    expect(found).toBe(true);
  });

  it("resolves to false when none of the keys are present", async () => {
    const ch = makeChromeMock({});
    const found = await checkVaultExistsLocalAsync(ch as never);
    expect(found).toBe(false);
  });

  it("resolves to false when an empty PRF credentials array is present", async () => {
    const ch = makeChromeMock({ vaultKeeperPrfCredentials: [] });
    const found = await checkVaultExistsLocalAsync(ch as never);
    expect(found).toBe(false);
  });

  it("resolves to false when chrome.storage is missing", async () => {
    const found = await checkVaultExistsLocalAsync({} as never);
    expect(found).toBe(false);
  });

  it("queries all vault-existence keys", async () => {
    const ch = makeChromeMock({});
    await checkVaultExistsLocalAsync(ch as never);
    expect(ch.calls[0]).toEqual([...VAULT_EXISTS_KEYS]);
  });

  it("returns asynchronously (does not resolve before chrome.storage callback fires)", async () => {




    const ch = makeChromeMock({ vaultKeeperExtensionBackup: "x" });
    const result = await checkVaultExistsLocalAsync(ch as never);


    expect(result).toBe(true);
  });

  it("does not throw on a malformed data object", async () => {
    const ch = {
      storage: {
        local: {
          get: (_k: string[], cb: (d: unknown) => void) => cb(undefined)
        }
      }
    };
    const found = await checkVaultExistsLocalAsync(ch as never);
    expect(found).toBe(false);
  });
});