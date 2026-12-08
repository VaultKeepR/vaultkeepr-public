import { beforeAll, describe, expect, it } from "vitest";
import {
  addEntry,
  applyVaultEnvelopeMigration,
  createEmptyVault,
  createVaultPayloadForMobile,
  decryptVault,
  deriveKeyFromPasswordArgon2,
  encryptVault,
  generateSaltArgon2,
  openVaultPayloadOnMobile,
  parseVault,
  serializeVault,
  setPqHybridWriteEnabled,
  type MobileWrittenPayload,
  type VaultPayload } from
"@vaultkeepr/core";
import { toPublishedPayloadJson } from "../lib/pqPayloadPublish";

/**
 * Regression guard for the dev-only iOS PQ migration uploads.
 *
 * The panel used to publish the payload exactly as iOS stores it, i.e. with
 * `saltHex` and without `salt`. The upload route refuses it
 * (`apps/web/src/app/api/ipfs/upload/route.ts:135-146`, "format de coffre
 * chiffre invalide") and so do the web and extension readers
 * (`apps/extension/background-src/vault-sync.js:398-402`).
 *
 * `toPublishedPayloadJson` adds `salt` (= `saltHex`) and keeps `saltHex`, so
 * the bytes stored and the bytes published are the same. These tests run that
 * payload through the route's gate, the readers' gate, and the real unlock
 * paths of the app (`storage/vaultStorage.ts` `loadVault`).
 *
 * Argon2id costs about a second per derivation here, hence the long timeouts.
 */
const PASSWORD = "un-mot-de-passe-de-test-2026";
const TIMEOUT = 120_000;

/** Mirror of the payload gate of the upload route (route.ts:130-141). */
function serverRefuses(payloadJson: string): boolean {
  const parsed = JSON.parse(payloadJson) as Record<string, unknown>;
  const isString = (v: unknown, minLen: number): boolean =>
  typeof v === "string" && v.length >= minLen && /^[0-9a-fA-F]+$/.test(v);
  return (
    !isString(parsed.ciphertext, 64) ||
    !isString(parsed.nonce, 48) ||
    !isString(parsed.salt, 32) ||
    typeof parsed.version !== "number" ||
    (parsed.version as number) < 3);

}

/** Mirror of the reader gate of the web/extension (vault-sync.js:398-402). */
function readerRefuses(payloadJson: string): boolean {
  const payload = JSON.parse(payloadJson) as Record<string, unknown>;
  return !payload?.ciphertext || !payload?.nonce || !payload?.salt;
}

/** `encryptVaultPayload`'s salt encoding. */
function hexOf(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function testVaultJson(): string {
  let vault = createEmptyVault();
  vault = addEntry(vault, {
    type: "login",
    title: "Exemple",
    username: "justin",
    password: "mot-de-passe",
    url: "https://example.com"
  } as Parameters<typeof addEntry>[1]);
  return serializeVault(vault);
}

// Built once: each Argon2id derivation costs about a second.
let saltHex = "";
let passwordKey: Uint8Array = new Uint8Array(0);
/** The payload the app stores today: `saltHex`, no `salt`, version 2. */
let stored = "";

beforeAll(async () => {
  const salt = generateSaltArgon2();
  saltHex = hexOf(salt);
  passwordKey = await deriveKeyFromPasswordArgon2(PASSWORD, salt);
  const written = createVaultPayloadForMobile(testVaultJson(), passwordKey, { mode: "password-key" });
  stored = JSON.stringify({ ...(written.payload as unknown as Record<string, unknown>), saltHex });
}, TIMEOUT);

describe("PQ migration upload payload", () => {
  it("reproduces the refusal: a stored payload without salt is refused", () => {
    expect(serverRefuses(stored)).toBe(true);
    expect(readerRefuses(stored)).toBe(true);
  }, TIMEOUT);

  it("A/ the stored legacy payload also fails on its version, not only on salt", () => {
    // iOS stores a version 2 password-key payload; the route wants 3 or more.
    // Adding `salt` alone therefore changes nothing for the rollback: this is
    // why `runRollback` re-seals the vault with `encryptVaultPayload`.
    const published = toPublishedPayloadJson(stored);
    expect((JSON.parse(published) as { version: number }).version).toBe(2);
    expect(serverRefuses(published)).toBe(true);
    // The readers' gate is about `salt` only, and that one is now satisfied.
    expect(readerRefuses(published)).toBe(false);
    expect(JSON.parse(published).salt).toBe(saltHex);
  }, TIMEOUT);

  it("B/ apply: the hybrid payload is accepted and the vault still opens", async () => {
    setPqHybridWriteEnabled(true);
    try {
      const migrated = applyVaultEnvelopeMigration(
        testVaultJson(),
        JSON.parse(stored) as MobileWrittenPayload,
        new Uint8Array(passwordKey)
      );
      expect(migrated.changed).toBe(true);
      expect(migrated.to).toBe("hybrid-envelope");
      expect(migrated.payload).toBeTruthy();

      // `runApply` passes the salt it read from the stored payload: the
      // migrated payload itself carries neither `salt` nor `saltHex`.
      const published = toPublishedPayloadJson(JSON.stringify(migrated.payload), saltHex);
      expect(serverRefuses(published)).toBe(false);
      expect(readerRefuses(published)).toBe(false);

      const parsed = JSON.parse(published) as VaultPayload & { salt: string; saltHex: string };
      expect(parsed.salt).toBe(saltHex);
      expect(parsed.saltHex).toBe(saltHex);
      expect(parsed.version).toBe(5);

      // Same path as `loadVault` for an envelope payload (vaultStorage.ts:152-158).
      const unlocked = await openVaultPayloadOnMobile(
        published,
        PASSWORD,
        parsed.saltHex,
        async (pwd, saltBytes) => deriveKeyFromPasswordArgon2(pwd, saltBytes)
      );
      expect(unlocked.vault.entries).toHaveLength(1);
      expect(unlocked.vault.entries[0].title).toBe("Exemple");
      expect(unlocked.algorithm).toContain("x25519");
    } finally {
      setPqHybridWriteEnabled(false);
    }
  }, TIMEOUT);

  it("B/ rollback: the stored v2 payload is refused by the route, so it is re-sealed first", async () => {
    setPqHybridWriteEnabled(true);
    let rollbackPayload: MobileWrittenPayload | undefined;
    try {
      const migrated = applyVaultEnvelopeMigration(
        testVaultJson(),
        JSON.parse(stored) as MobileWrittenPayload,
        new Uint8Array(passwordKey)
      );
      rollbackPayload = migrated.rollback?.previous;
    } finally {
      setPqHybridWriteEnabled(false);
    }
    expect(rollbackPayload).toBeTruthy();

    // Even with `salt` added, the stored form cannot go on the pointer: iOS
    // writes version 2 and the route requires 3 or more. That is why
    // `runRollback` republishes the autosave payload instead of the backup.
    const relabelled = toPublishedPayloadJson(JSON.stringify(rollbackPayload));
    expect((JSON.parse(relabelled) as { version: number }).version).toBe(2);
    expect(serverRefuses(relabelled)).toBe(true);

    // What `runRollback` publishes: `encryptVaultPayload`'s shape, rebuilt here
    // from the restored vault (version 4, fresh salt, no envelope).
    const restoredVault = parseVault(
      decryptVault(JSON.parse(relabelled) as any, passwordKey, { wipeKeyAfterUse: false }) as string
    );
    const salt = generateSaltArgon2();
    const resealKey = await deriveKeyFromPasswordArgon2(PASSWORD, salt);
    const encrypted = encryptVault(serializeVault(restoredVault), resealKey, { wipeKeyAfterUse: false });
    const published = JSON.stringify({
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
      salt: hexOf(salt),
      commitment: encrypted.commitment,
      version: 4,
      updatedAt: Date.now()
    });

    expect(serverRefuses(published)).toBe(false);
    expect(readerRefuses(published)).toBe(false);

    // Web read path (`syncPayload.decryptSyncPayload`): Argon2id(password, salt).
    const webKey = await deriveKeyFromPasswordArgon2(PASSWORD, salt);
    const webVault = parseVault(
      decryptVault(JSON.parse(published) as any, webKey, { wipeKeyAfterUse: false }) as string
    );
    expect(webVault.entries).toHaveLength(1);
    expect(webVault.entries[0].title).toBe("Exemple");
  }, TIMEOUT);

  it("is idempotent and refuses a payload with no usable salt", () => {
    const once = toPublishedPayloadJson(stored);
    expect(toPublishedPayloadJson(once)).toBe(once);

    expect(() => toPublishedPayloadJson(JSON.stringify({ ciphertext: "aa", nonce: "bb", version: 5 }))).
    toThrow(/sans sel/);
    expect(() => toPublishedPayloadJson(JSON.stringify({ salt: "zz", version: 5 }))).
    toThrow(/invalide/);
    // A rebuilt payload takes the salt the caller already knows.
    expect(JSON.parse(toPublishedPayloadJson(JSON.stringify({ ciphertext: "aa", nonce: "bb", version: 5 }), saltHex))).toMatchObject({ salt: saltHex, saltHex });
  }, TIMEOUT);
});
