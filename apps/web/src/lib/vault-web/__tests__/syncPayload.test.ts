import { describe, it, expect } from "vitest";
import { buildSyncPayload, decryptSyncPayload } from "../syncPayload";
import {
  addEntry,
  bytesToHex,
  createEmptyVault,
  deriveKeyFromPasswordAndSignatureArgon2,
  encryptVault,
  generateSaltArgon2,
  serializeVault
} from "@vaultkeepr/core";

describe("syncPayload", () => {
  it("produces a v3 payload the server validation accepts and round-trips", async () => {
    const vault = addEntry(createEmptyVault(), {
      url: "https://github.com",
      title: "GitHub",
      username: "ada",
      password: "s3cret"
    });
    const { payloadStr, updatedAt } = await buildSyncPayload("pw", vault);
    const parsed = JSON.parse(payloadStr);
    expect(parsed.ciphertext).toMatch(/^[0-9a-fA-F]{64,}$/);
    expect(parsed.nonce).toMatch(/^[0-9a-fA-F]{48}$/);
    expect(parsed.salt).toMatch(/^[0-9a-fA-F]{32,}$/);
    expect(parsed.version).toBeGreaterThanOrEqual(3);
    expect(typeof updatedAt).toBe("number");

    const back = await decryptSyncPayload("pw", payloadStr);
    expect(back.vault.entries).toHaveLength(1);
    expect(back.vault.entries[0].username).toBe("ada");
    expect(back.updatedAt).toBe(updatedAt);
  }, 30_000);

  it("rejects the wrong secret", async () => {
    const { payloadStr } = await buildSyncPayload("pw", createEmptyVault());
    await expect(decryptSyncPayload("wrong", payloadStr)).rejects.toThrow();
  }, 30_000);

  it("uses a fresh salt per build (two payloads differ)", async () => {
    const a = await buildSyncPayload("pw", createEmptyVault());
    const b = await buildSyncPayload("pw", createEmptyVault());
    expect(JSON.parse(a.payloadStr).salt).not.toBe(JSON.parse(b.payloadStr).salt);
  }, 30_000);

  it("encrypts with the vault secretKey when present, like the extension and mobile apps", async () => {
    const secretKey = "ab".repeat(32);
    const vault = addEntry({ ...createEmptyVault(), secretKey }, {
      url: "https://example.com",
      title: "Example",
      username: "ada",
      password: "s3cret"
    });
    const { payloadStr } = await buildSyncPayload("master-password-unused", vault);
    // The password alone no longer opens it; the stable vault key does.
    await expect(decryptSyncPayload("master-password-unused", payloadStr)).rejects.toThrow();
    const back = await decryptSyncPayload("another-password", payloadStr, secretKey);
    expect(back.vault.secretKey).toBe(secretKey);
    expect(back.vault.entries[0]?.username).toBe("ada");
  }, 90_000);

  it("falls back to the V3 secret+signature scheme (extension-published payloads)", async () => {
    // Simule un payload publié par l'extension avec délégation (V3) :
    // clé = Argon2(secret, signature normalisée sur 128 hex, salt).
    const vault = addEntry(createEmptyVault(), {
      url: "https://example.com",
      title: "Example",
      username: "bob",
      password: "hunter2"
    });
    const sig = "0x" + "ab".repeat(65);
    const salt = generateSaltArgon2();
    const key = deriveKeyFromPasswordAndSignatureArgon2("pw", "0x" + sig.replace(/^0x/, "").toLowerCase().slice(0, 128), salt);
    const encrypted = encryptVault(serializeVault(vault), key, { wipeKeyAfterUse: false });
    const payloadStr = JSON.stringify({
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
      salt: bytesToHex(salt),
      commitment: encrypted.commitment,
      version: 3,
      updatedAt: Date.now()
    });
    const back = await decryptSyncPayload("pw", payloadStr, null, sig);
    expect(back.vault.entries).toHaveLength(1);
    expect(back.vault.entries[0].username).toBe("bob");
  }, 60_000);

  it("H1: an existing account without vault.secretKey seals under the join-code key, not the session secret", async () => {
    const accountKey = "cd".repeat(32);
    const password = "Synthetic-Master-Password-H1";
    const legacyVault = addEntry(createEmptyVault(), {
      url: "https://example.test",
      title: "Synthetic legacy account",
      username: "ada",
      password: "Synthetic-Entry-H1"
    });
    // Legacy web sync: no account key passed, so the payload is sealed with the session secret.
    const legacy = await buildSyncPayload(password, legacyVault);
    // Joined devices hold pairSecretKey and derive Argon2(pairSecretKey, salt): they fail on it.
    await expect(decryptSyncPayload(accountKey, legacy.payloadStr)).rejects.toThrow();

    // Next web sync after the fix passes the transform's 100% (the account key carried by the code).
    const repaired = await buildSyncPayload(password, legacyVault, accountKey);
    const joiner = await decryptSyncPayload(accountKey, repaired.payloadStr);
    expect(joiner.vault.entries[0]?.username).toBe("ada");
    expect(joiner.vault.entries[0]?.password).toBe("Synthetic-Entry-H1");

    // The web unlock still reads the repaired payload with the session secret plus the account-key candidate.
    const webRead = await decryptSyncPayload(password, repaired.payloadStr, accountKey);
    expect(webRead.vault.entries[0]?.password).toBe("Synthetic-Entry-H1");
  }, 180_000);

  it("keeps vault.secretKey as the sync key when an account key is also supplied (heir/envelope path)", async () => {
    const vaultKey = "11".repeat(32);
    const otherKey = "22".repeat(32);
    const vault = addEntry({ ...createEmptyVault(), secretKey: vaultKey }, {
      url: "https://example.test",
      title: "Heir entry",
      username: "ada",
      password: "Synthetic-Heir"
    });
    const { payloadStr } = await buildSyncPayload("master-password", vault, otherKey);
    const back = await decryptSyncPayload(vaultKey, payloadStr);
    expect(back.vault.secretKey).toBe(vaultKey);
    await expect(decryptSyncPayload(otherKey, payloadStr)).rejects.toThrow();
  }, 180_000);
});