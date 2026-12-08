import { describe, expect, it } from "vitest";

(globalThis as any).__DEV__ = true;

import {
  createEmptyVault,
  createVaultPayloadForMobile,
  bytesToHex,
  deriveKeyFromPasswordArgon2,
  dryRunRealVaultMigration,
  encryptVault,
  exportEncryptedVault,
  generateSaltArgon2,
  parseVault,
  isPqHybridWriteEnabled,
  serializeVault,
  setPqHybridWriteEnabled,
  type Vault
} from "@vaultkeepr/core";

import { unlockPastedPayload } from "./pqUnlockPayload";

const PASSWORD = "pq-unlock-test-password";

function buildVault(): Vault {
  const vault = createEmptyVault();
  const now = new Date().toISOString();
  vault.entries = [1, 2, 3].map((i) => ({
    id: `entry-${i}`,
    title: `Test PQ ${i}`,
    username: `user-${i}`,
    password: `secret-${i}`,
    url: "",
    notes: "",
    createdAt: now,
    updatedAt: now,
    tags: []
  }));
  return vault;
}

/** The payload `vault-sync.js` uploads: password-key, no envelope. */
async function buildSyncPayload(vaultJson: string): Promise<{ text: string; passwordKey: Uint8Array }> {
  const salt = generateSaltArgon2();
  const passwordKey = await deriveKeyFromPasswordArgon2(PASSWORD, salt);
  const encrypted = encryptVault(vaultJson, passwordKey, { wipeKeyAfterUse: false });
  return {
    text: JSON.stringify({
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
      salt: bytesToHex(salt),
      commitment: encrypted.commitment,
      version: 4
    }),
    passwordKey
  };
}

describe("unlockPastedPayload", () => {
  it("opens the extension sync payload (version 4, password-key)", async () => {
    const vault = buildVault();
    const vaultJson = serializeVault(vault);
    const { text } = await buildSyncPayload(vaultJson);

    const unlocked = await unlockPastedPayload(text, PASSWORD);
    expect(unlocked.vaultJson).toBe(vaultJson);
    expect(parseVault(unlocked.vaultJson).entries).toHaveLength(3);
  }, 120000);

  it("migrates the sync payload it just opened", async () => {
    const vaultJson = serializeVault(buildVault());
    const { text, passwordKey } = await buildSyncPayload(vaultJson);

    const unlocked = await unlockPastedPayload(text, PASSWORD);
    expect(bytesToHex(unlocked.passwordKey)).toBe(bytesToHex(passwordKey));
    const outcome = await dryRunRealVaultMigration(text, unlocked.vaultJson, unlocked.passwordKey);
    expect(outcome.ok).toBe(true);
    expect(outcome.from).toBe("password-key");
    expect(outcome.to).toBe("hybrid-envelope");
    expect(outcome.entries).toBe(3);
  }, 120000);

  it("unwraps the encrypted export (version 2, password-key)", async () => {
    const vault = buildVault();
    const exported = await exportEncryptedVault(vault, PASSWORD);

    const unlocked = await unlockPastedPayload(exported, PASSWORD);
    expect(parseVault(unlocked.vaultJson).entries).toHaveLength(3);

    const outcome = await dryRunRealVaultMigration(exported, unlocked.vaultJson, unlocked.passwordKey);
    expect(outcome.ok).toBe(true);
    expect(outcome.entries).toBe(3);
  }, 120000);

  it("opens a hybrid envelope payload (version 5)", async () => {
    const vaultJson = serializeVault(buildVault());
    const salt = generateSaltArgon2();
    const passwordKey = await deriveKeyFromPasswordArgon2(PASSWORD, salt);
    const previousFlag = isPqHybridWriteEnabled();
    setPqHybridWriteEnabled(true);
    let written: ReturnType<typeof createVaultPayloadForMobile>;
    try {
      written = createVaultPayloadForMobile(vaultJson, passwordKey, { mode: "hybrid-envelope" });
    } finally {
      setPqHybridWriteEnabled(previousFlag);
    }
    const text = JSON.stringify({ ...written.payload, saltHex: bytesToHex(salt) });

    const unlocked = await unlockPastedPayload(text, PASSWORD);
    expect(parseVault(unlocked.vaultJson).entries).toHaveLength(3);
  }, 120000);

  it("refuses a payload without a salt, or without any ciphertext", async () => {
    await expect(unlockPastedPayload('{"ciphertext":"aa","nonce":"bb"}', PASSWORD)).rejects.toThrow(
      "Payload sans sel"
    );
    await expect(unlockPastedPayload('{"saltHex":"0011","version":4}', PASSWORD)).rejects.toThrow(
      "Payload sans coffre chiffré"
    );
  });

  it("reports a wrong password instead of returning a vault", async () => {
    const { text } = await buildSyncPayload(serializeVault(buildVault()));
    await expect(unlockPastedPayload(text, "wrong-password")).rejects.toThrow();
  }, 120000);
});
