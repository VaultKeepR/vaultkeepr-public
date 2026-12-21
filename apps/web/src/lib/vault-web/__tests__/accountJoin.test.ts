import { describe, it, expect } from "vitest";
import {
  addEntry,
  bytesToHex,
  createEmptyVault,
  deriveKeyFromPasswordArgon2,
  encryptVault,
  generateSaltArgon2,
  getHiddenWalletFromSecretKey,
  serializeVault,
  type Vault
} from "@vaultkeepr/core";
import { buildSyncPayload } from "../syncPayload";
import { AccountJoinError, decideAccountJoin, readRemoteVault, restoreAccountVault } from "../accountJoin";
import { unlockVaultWithPassword } from "../cryptoOrchestration";
import { createJoinCode, receiveJoinCode } from "../keyJoin";
import type { RecoveryBlob, RecoveryKdf } from "@vaultkeepr/core";

const fastJoinKdf: RecoveryKdf = (codeBytes, salt) => {
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) {
    out[i] = (codeBytes[i % codeBytes.length] * 31 + salt[i % salt.length] * 17 + i * 7) & 0xff;
  }
  return out;
};

function joinRelay() {
  const blobs = new Map<string, RecoveryBlob>();
  return {
    post: async (id: string, blob: RecoveryBlob) => {
      blobs.set(id, blob);
    },
    fetch: async (id: string) => {
      const blob = blobs.get(id) ?? null;
      blobs.delete(id);
      return blob;
    }
  };
}

const PASSWORD = "Synthetic-Master-QA-1";

/** A payload sealed under the requested account key even when the vault carries another key (mismatched file). */
async function publishUnderAccountKey(secretKey: string, vault: Vault) {
  const salt = generateSaltArgon2();
  const key = deriveKeyFromPasswordArgon2(secretKey, salt);
  const encrypted = encryptVault(serializeVault(vault), key, { wipeKeyAfterUse: false });
  return {
    fetchCid: async () => ({ cid: "bafyqa", updatedAt: 1_700_000_000 }),
    download: async () =>
      JSON.stringify({
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        salt: bytesToHex(salt),
        commitment: encrypted.commitment,
        version: 4,
        updatedAt: 1_700_000_000
      })
  };
}
const ACCOUNT_KEY = "b".repeat(64);
const OTHER_KEY = "c".repeat(64);

function sampleVault(secretKey: string): Vault {
  if (!secretKey) throw new Error("sample vault needs its account key");
  const empty = { ...createEmptyVault(), secretKey } as Vault;
  return addEntry(empty, {
    title: "Synthetic entry",
    username: "qa@example.com",
    password: "Synthetic-Entry-Pass-1",
    url: "https://example.com"
  });
}

/** A relay holding one published vault, shaped like the real sync endpoints. */
async function publishedRelay(secretKey: string, vault: ReturnType<typeof sampleVault>) {
  const built = await buildSyncPayload(secretKey, vault);
  return {
    fetchCid: async (_address: string, _auth: unknown) => ({ cid: "bafyqa", updatedAt: 1_700_000_000 }),
    download: async () => built.payloadStr
  };
}

describe("accountJoin", () => {
  it("reads the account vault from its sync payload under the address derived from the code key", async () => {
    const vault = sampleVault(ACCOUNT_KEY);
    const relay = await publishedRelay(ACCOUNT_KEY, vault);
    let seenAddress = "";
    const opened = await readRemoteVault(ACCOUNT_KEY, PASSWORD, {
      fetchCid: async (address, auth) => {
        seenAddress = address;
        return relay.fetchCid(address, auth);
      },
      download: relay.download
    });
    expect(opened.vault.entries).toHaveLength(1);
    expect(opened.vault.entries[0]?.title).toBe("Synthetic entry");
    // The payload carries its own publication time; the CID date is only a fallback.
    expect(opened.updatedAt).toBeGreaterThan(0);
    expect(seenAddress).toBe((await getHiddenWalletFromSecretKey(ACCOUNT_KEY)).address);
  }, 120_000);

  it("restores the account and seals it under the password typed here", async () => {
    const vault = sampleVault(ACCOUNT_KEY);
    const deps = await publishedRelay(ACCOUNT_KEY, vault);
    const restored = await restoreAccountVault(ACCOUNT_KEY, PASSWORD, null, deps);

    expect(restored.identity.address).toBe((await getHiddenWalletFromSecretKey(ACCOUNT_KEY)).address);
    expect(restored.syncBaseJson).toBe(JSON.stringify(restored.vault));

    // The local copy is a normal password vault: the usual unlock path opens it.
    const unlocked = await unlockVaultWithPassword(restored.payloadJson, PASSWORD, restored.kdfSaltHex);
    expect(unlocked.vault.entries).toHaveLength(1);
    expect(unlocked.vault.entries[0]?.password).toBe("Synthetic-Entry-Pass-1");
    expect(unlocked.masterKey).toEqual(restored.masterKey);
  }, 180_000);

  it("refuses another account instead of replacing the vault already here", () => {
    expect(() => decideAccountJoin(OTHER_KEY, ACCOUNT_KEY)).toThrow(AccountJoinError);
    try {
      decideAccountJoin(OTHER_KEY, ACCOUNT_KEY);
    } catch (e) {
      expect((e as AccountJoinError).reason).toBe("account_mismatch");
    }
    // Same account, or a device with nothing yet: the code is accepted.
    expect(decideAccountJoin(ACCOUNT_KEY, ACCOUNT_KEY).secretKey).toBe(ACCOUNT_KEY);
    expect(decideAccountJoin(null, ACCOUNT_KEY).secretKey).toBe(ACCOUNT_KEY);
  });

  it("does not overwrite when the payload belongs to another account", async () => {
    const vault = sampleVault(OTHER_KEY);
    const deps = await publishUnderAccountKey(ACCOUNT_KEY, vault);
    await expect(restoreAccountVault(ACCOUNT_KEY, PASSWORD, null, deps)).rejects.toMatchObject({
      reason: "account_mismatch"
    });
  }, 120_000);

  it("reports no_remote_vault when the account never published", async () => {
    await expect(
      readRemoteVault(ACCOUNT_KEY, PASSWORD, {
        fetchCid: async () => ({ cid: null, updatedAt: null }),
        download: async () => {
          throw new Error("should not be called");
        }
      })
    ).rejects.toMatchObject({ reason: "no_remote_vault" });
  }, 120_000);

  it("reports sync_failed when the payload cannot be downloaded or opened", async () => {
    await expect(
      readRemoteVault(ACCOUNT_KEY, PASSWORD, {
        fetchCid: async () => ({ cid: "bafyqa", updatedAt: 1 }),
        download: async () => {
          throw new Error("network");
        }
      })
    ).rejects.toMatchObject({ reason: "sync_failed" });

    const deps = await publishedRelay(OTHER_KEY, sampleVault(OTHER_KEY));
    await expect(readRemoteVault(ACCOUNT_KEY, PASSWORD, deps)).rejects.toMatchObject({
      reason: "sync_failed"
    });
  }, 180_000);

  it.each([
    ["standard lowercase hex", ACCOUNT_KEY],
    ["historical uppercase hex", "0123456789ABCDEF".repeat(4)],
    ["historical 32-character text", "x".repeat(32)],
    ["historical export JSON", '{"iv":"' + "A".repeat(24) + '","data":"' + "B".repeat(260) + '"}']
  ])(
    "first-time cross-device web code use with a %s account key resolves the same vault",
    async (_label, accountKey) => {
      const relay = joinRelay();
      const vault = sampleVault(accountKey);
      const built = await buildSyncPayload(accountKey, vault);
      let creatorAddress = "";
      const joinerDeps = {
        fetchCid: async (address: string) => {
          creatorAddress = address;
          return { cid: "bafyqa", updatedAt: 1_700_000_000 };
        },
        download: async () => built.payloadStr
      };
      const code = await createJoinCode(accountKey, relay.post, fastJoinKdf);
      expect(code.split("-")).toHaveLength(4);
      const received = await receiveJoinCode(code, relay.fetch, fastJoinKdf);
      expect(received).toEqual({ ok: true, secretKey: accountKey });
      if (!received.ok) return;
      const expectedAddress = (await getHiddenWalletFromSecretKey(accountKey)).address;
      const restored = await restoreAccountVault(received.secretKey, PASSWORD, null, joinerDeps);
      expect(creatorAddress).toBe(expectedAddress);
      expect(restored.identity.address).toBe(expectedAddress);
      expect(restored.vault.secretKey).toBe(accountKey);
      expect(restored.vault.entries[0]?.title).toBe("Synthetic entry");
      const unlocked = await unlockVaultWithPassword(restored.payloadJson, PASSWORD, restored.kdfSaltHex);
      expect(unlocked.vault.entries[0]?.password).toBe("Synthetic-Entry-Pass-1");
      // The code is single use.
      expect(await receiveJoinCode(code, relay.fetch, fastJoinKdf)).toEqual({ ok: false, reason: "not_found" });
    },
    180_000
  );
});
