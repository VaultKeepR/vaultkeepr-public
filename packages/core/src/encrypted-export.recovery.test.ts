// Argon2id runs at production parameters here (t=3, m=64 MiB), like the sibling export suite.
import { vi as __vitestConfig } from "vitest";
__vitestConfig.setConfig({ testTimeout: 120_000 });
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MIN_BACKUP_PASSWORD_LENGTH,
  RECOVERY_ENTRY_ID,
  attachRecoveryEnvelope,
  buildRecoveryEnvelope,
  exportEncryptedVault,
  hasRecoverySlot,
  importEncryptedVault,
  readRecoverySlotEnvelope,
  isBackupPasswordLongEnough,
  readRecoverySecret,
  validateBackupPassword
} from "./encrypted-export";
import { deriveKeyFromPasswordArgon2 } from "./kdf-argon2";
import { hexToBytes } from "@noble/hashes/utils.js";
import { createEmptyVault, createEntry } from "./vault";
import type { Vault } from "./types";

const VAULT_PASSWORD = "vault-password-that-unlocks-everything";
const BACKUP_PASSWORD = "backup-password-long-enough";
const SECRET_KEY = "ab".repeat(32);

// Argon2 runs synchronously in WASM; yield to the event loop between cases so Vitest worker
// RPC messages (onTaskUpdate) are handled instead of timing out after 60 s of blocked macrotasks.
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
});

function sampleVault(): Vault {
  const vault = createEmptyVault();
  vault.folders.push("Travail");
  const entry = createEntry({
    url: "https://vaultkeepr.xyz",
    username: "justin",
    password: "SuperSecretPassword123!",
    totpSecret: "JBSWY3DPEHPK3PXP",
    notes: "Compte de test"
  });
  entry.folder = "Travail";
  vault.entries.push(entry);
  return vault;
}

async function buildBackupFile(): Promise<string> {
  const envelope = await buildRecoveryEnvelope(VAULT_PASSWORD, BACKUP_PASSWORD, SECRET_KEY);
  const payload = await exportEncryptedVault(sampleVault(), VAULT_PASSWORD, SECRET_KEY);
  return attachRecoveryEnvelope(payload, envelope);
}

function tamperCiphertext(json: string): string {
  const payload = JSON.parse(json);
  const hex: string = payload.ciphertext;
  const last = hex.slice(-1);
  payload.ciphertext = hex.slice(0, -1) + (last === "0" ? "1" : "0");
  return JSON.stringify(payload);
}

describe("recovery slot envelope", () => {
  it("returns the backup-password envelope carried by a version 3 file", async () => {
    const file = await buildBackupFile();
    const envelope = readRecoverySlotEnvelope(file);
    expect(typeof envelope).toBe("string");
    const recovered = await readRecoverySecret(envelope as string, BACKUP_PASSWORD);
    expect(recovered.secret).toBe(VAULT_PASSWORD);
  });

  it("returns null for a version 2 file or a slot that is not an envelope", async () => {
    const plain = await exportEncryptedVault(sampleVault(), VAULT_PASSWORD, SECRET_KEY);
    expect(readRecoverySlotEnvelope(plain)).toBeNull();
    const tampered = JSON.parse(await buildBackupFile());
    tampered.recovery.envelope = "not-an-envelope";
    expect(readRecoverySlotEnvelope(JSON.stringify(tampered))).toBeNull();
  });
});

describe("backup password rule", () => {
  it("requires 12 characters for a new backup password", () => {
    expect(MIN_BACKUP_PASSWORD_LENGTH).toBe(12);
    expect(isBackupPasswordLongEnough("a".repeat(11))).toBe(false);
    expect(isBackupPasswordLongEnough("a".repeat(12))).toBe(true);
    expect(() => validateBackupPassword("a".repeat(11))).toThrow(/12/);
    expect(() => validateBackupPassword("   " + "a".repeat(11) + "  ")).toThrow(/12/);
    expect(() => validateBackupPassword("  " + "a".repeat(12) + "  ")).not.toThrow();
  });

  it("refuses to build an envelope for a too short new backup password", async () => {
    await expect(buildRecoveryEnvelope(VAULT_PASSWORD, "short-pwd")).rejects.toThrow(/12/);
  });

  it("still reads an envelope built earlier with a shorter password", async () => {
    // What an existing user's device holds today: the same construction, 8 characters.
    const legacyEnvelope = await exportEncryptedVault(
      {
        version: 1,
        createdAt: new Date().toISOString(),
        entries: [{ id: RECOVERY_ENTRY_ID, username: RECOVERY_ENTRY_ID, password: VAULT_PASSWORD, url: "" }],
        folders: []
      },
      "legacy88"
    );
    const recovered = await readRecoverySecret(legacyEnvelope, "legacy88");
    expect(recovered.secret).toBe(VAULT_PASSWORD);
  });
});

describe("version 3 backup file", () => {
  it("carries the recovery slot next to the untouched vault ciphertext", async () => {
    const plain = await exportEncryptedVault(sampleVault(), VAULT_PASSWORD, SECRET_KEY);
    const envelope = await buildRecoveryEnvelope(VAULT_PASSWORD, BACKUP_PASSWORD, SECRET_KEY);
    const file = attachRecoveryEnvelope(plain, envelope);

    const before = JSON.parse(plain);
    const after = JSON.parse(file);
    expect(before.version).toBe(2);
    expect(after.version).toBe(3);
    expect(after.format).toBe("vault-keeper-encrypted");
    expect(after.recovery.format).toBe("vault-keeper-recovery");
    expect(after.recovery.version).toBe(1);
    expect(after.recovery.envelope).toBe(envelope);
    // Same ciphertext, salt and KDF: the file still opens with the password it was written for.
    expect(after.ciphertext).toBe(before.ciphertext);
    expect(after.salt).toBe(before.salt);
    expect(after.kdf).toEqual(before.kdf);
    expect(hasRecoverySlot(file)).toBe(true);
    expect(hasRecoverySlot(plain)).toBe(false);
  });

  it("tells the caller which password opened the vault", async () => {
    const file = await buildBackupFile();
    // The vault password opens the file itself: nothing to override.
    expect((await importEncryptedVault(file, VAULT_PASSWORD)).recoveredPassword).toBeUndefined();
    // The backup password reaches the vault through the recovery slot.
    const viaBackup = await importEncryptedVault(file, BACKUP_PASSWORD);
    expect(viaBackup.recoveredPassword).toBe(VAULT_PASSWORD);
    expect(viaBackup.secretKey).toBe(SECRET_KEY);
  });

  it("imports with the vault password alone, exactly like version 2", async () => {
    const file = await buildBackupFile();
    const result = await importEncryptedVault(file, VAULT_PASSWORD);
    expect(result.vault.entries).toHaveLength(1);
    expect(result.vault.entries[0].password).toBe("SuperSecretPassword123!");
    expect(result.vault.folders).toContain("Travail");
    expect(result.secretKey).toBe(SECRET_KEY);
  });

  it("imports on a fresh device with the backup password alone", async () => {
    const file = await buildBackupFile();
    const result = await importEncryptedVault(file, BACKUP_PASSWORD);
    expect(result.vault.entries).toHaveLength(1);
    expect(result.vault.entries[0].username).toBe("justin");
    // The recovery slot must also bring back the sync identity.
    expect(result.secretKey).toBe(SECRET_KEY);
  });

  it("keeps importing older version 2 files unchanged", async () => {
    const plain = await exportEncryptedVault(sampleVault(), VAULT_PASSWORD, SECRET_KEY);
    expect(JSON.parse(plain).version).toBe(2);
    const result = await importEncryptedVault(plain, VAULT_PASSWORD);
    expect(result.vault.entries).toHaveLength(1);
    expect(result.secretKey).toBe(SECRET_KEY);
  });

  it("refuses a version this build does not know", async () => {
    const payload = JSON.parse(await exportEncryptedVault(sampleVault(), VAULT_PASSWORD));
    payload.version = 4;
    await expect(importEncryptedVault(JSON.stringify(payload), VAULT_PASSWORD)).rejects.toThrow(
      /Version d'export chiffré non supportée/
    );
  });
});

describe("mobile precomputed key path", () => {
  // The mobile apps run the KDF once in a WebView and pass the key, because the JS KDF blocks the
  // UI. That key belongs to the typed password: the recovery fallback has to derive on its own.
  it("opens a version 3 file with the backup password when a precomputed key is supplied", async () => {
    const file = await buildBackupFile();
    const payload = JSON.parse(file);
    const salt = hexToBytes(payload.salt);
    const backupKey = await deriveKeyFromPasswordArgon2(BACKUP_PASSWORD, salt, {
      t: payload.kdf.t,
      m: payload.kdf.m,
      p: payload.kdf.p,
      dkLen: payload.kdf.dkLen
    });
    const result = await importEncryptedVault(file, BACKUP_PASSWORD, undefined, {
      key: backupKey,
      salt
    });
    expect(result.recoveredPassword).toBe(VAULT_PASSWORD);
    expect(result.vault.entries[0].password).toBe("SuperSecretPassword123!");
    expect(result.secretKey).toBe(SECRET_KEY);
  });

  it("still opens with the vault password on the precomputed key path", async () => {
    const file = await buildBackupFile();
    const payload = JSON.parse(file);
    const salt = hexToBytes(payload.salt);
    const vaultKey = await deriveKeyFromPasswordArgon2(VAULT_PASSWORD, salt, {
      t: payload.kdf.t,
      m: payload.kdf.m,
      p: payload.kdf.p,
      dkLen: payload.kdf.dkLen
    });
    const result = await importEncryptedVault(file, VAULT_PASSWORD, undefined, {
      key: vaultKey,
      salt
    });
    expect(result.recoveredPassword).toBeUndefined();
    expect(result.vault.entries).toHaveLength(1);
  });
});

describe("wrong password and tampered files fail closed", () => {
  it("rejects a wrong password on a version 2 file", async () => {
    const plain = await exportEncryptedVault(sampleVault(), VAULT_PASSWORD);
    await expect(importEncryptedVault(plain, "not-the-password")).rejects.toThrow();
  });

  it("rejects a password that is neither the vault nor the backup password", async () => {
    const file = await buildBackupFile();
    await expect(importEncryptedVault(file, "neither-of-them-12")).rejects.toThrow();
  });

  it("rejects a tampered vault ciphertext even with the right passwords", async () => {
    const file = tamperCiphertext(await buildBackupFile());
    await expect(importEncryptedVault(file, VAULT_PASSWORD)).rejects.toThrow();
    await expect(importEncryptedVault(file, BACKUP_PASSWORD)).rejects.toThrow();
  });

  it("rejects a tampered recovery slot instead of restoring a partial vault", async () => {
    const file = JSON.parse(await buildBackupFile());
    const slot = JSON.parse(file.recovery.envelope);
    const hex: string = slot.ciphertext;
    slot.ciphertext = hex.slice(0, -1) + (hex.endsWith("0") ? "1" : "0");
    file.recovery.envelope = JSON.stringify(slot);
    const tampered = JSON.stringify(file);

    // The vault itself is intact, so its own password still opens it.
    const viaVault = await importEncryptedVault(tampered, VAULT_PASSWORD);
    expect(viaVault.vault.entries).toHaveLength(1);
    // The broken slot must not produce a vault, and must not fall back to anything.
    await expect(importEncryptedVault(tampered, BACKUP_PASSWORD)).rejects.toThrow();
  });

  it("refuses a file whose recovery slot is not a readable payload", async () => {
    const plain = await exportEncryptedVault(sampleVault(), VAULT_PASSWORD);
    expect(() => attachRecoveryEnvelope(plain, "")).toThrow(/récupération/);
    expect(() => attachRecoveryEnvelope(plain, "not json")).toThrow(/récupération/);
    expect(() => attachRecoveryEnvelope(plain, JSON.stringify({ format: "other" }))).toThrow(/récupération/);
  });

  it("refuses a recovery slot that is itself an unsupported version", async () => {
    const plain = await exportEncryptedVault(sampleVault(), VAULT_PASSWORD);
    const envelope = JSON.parse(await buildRecoveryEnvelope(VAULT_PASSWORD, BACKUP_PASSWORD));
    envelope.version = 9;
    expect(() => attachRecoveryEnvelope(plain, JSON.stringify(envelope))).toThrow(/récupération/);
  });

  it("does not trust a slot of the wrong format on import", async () => {
    const file = JSON.parse(await buildBackupFile());
    file.recovery.format = "vault-keeper-something";
    await expect(importEncryptedVault(JSON.stringify(file), BACKUP_PASSWORD)).rejects.toThrow();
  });
});

describe("no secret reaches logs on the envelope write path", () => {
  let spies: Array<ReturnType<typeof vi.spyOn>> = [];

  const capture = (spy: ReturnType<typeof vi.spyOn>) => {
    spies.push(spy);
  };

  beforeEach(() => {
    spies = [];
    for (const method of ["log", "info", "warn", "error", "debug", "trace"] as const) {
      capture(vi.spyOn(console, method).mockImplementation(() => undefined));
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("never logs the vault password, the backup password or the secret key", async () => {
    const file = await buildBackupFile();
    await importEncryptedVault(file, BACKUP_PASSWORD);
    await importEncryptedVault(file, VAULT_PASSWORD);
    const payload = JSON.parse(file);
    const envelope = JSON.parse(payload.recovery.envelope);

    const logged = spies.
    flatMap((spy) => spy.mock.calls).
    flatMap((call) => call).
    map((arg) => {
      try {
        return typeof arg === "string" ? arg : JSON.stringify(arg) ?? "";
      } catch {
        return String(arg);
      }
    }).
    join("\n");

    expect(logged).not.toContain(VAULT_PASSWORD);
    expect(logged).not.toContain(BACKUP_PASSWORD);
    expect(logged).not.toContain(SECRET_KEY);
    // The ciphertext itself is not a secret that may appear in a log either.
    expect(logged).not.toContain(payload.ciphertext.slice(0, 32));
    expect(logged).not.toContain(envelope.ciphertext.slice(0, 32));
  });

  it("never puts the backup password inside the file", async () => {
    const file = await buildBackupFile();
    expect(file).not.toContain(BACKUP_PASSWORD);
    expect(file).not.toContain(VAULT_PASSWORD);
  });
});
