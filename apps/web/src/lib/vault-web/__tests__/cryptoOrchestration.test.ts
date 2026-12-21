import { describe, it, expect } from "vitest";
import {
  createVaultWithPassword,
  importVaultFromPair,
  unlockVaultWithPassword,
  reEncryptVault
} from "../cryptoOrchestration";
import {
  addEntry,
  buildPairPayload,
  createEmptyVault,
  createHybridVaultPayload,
  deriveKeyFromPasswordArgon2,
  generateSaltArgon2,
  serializeVault,
  setPqHybridWriteEnabled,
  derivePairSecret,
  encryptForPair,
  generatePairKeypair,
  getHiddenWalletFromPassword,
  getHiddenWalletFromSecretKey,
  parseVault
} from "@vaultkeepr/core";

describe("cryptoOrchestration", () => {
  it("creates a vault whose payload unlocks with the same password", async () => {
    const created = await createVaultWithPassword("correct horse battery staple");
    expect(created.address).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(created.kdfSaltHex).toMatch(/^[0-9a-f]{32}$/);
    const parsed = JSON.parse(created.payloadJson);
    expect(parsed.ciphertext).toBeTruthy();
    expect(parsed.envelope.ephemeralPublicKey).toHaveLength(130);

    const unlocked = await unlockVaultWithPassword(
      created.payloadJson,
      "correct horse battery staple",
      created.kdfSaltHex
    );
    expect(unlocked.vault.entries).toEqual([]);
    expect(unlocked.masterKey).toEqual(created.masterKey);
  }, 60_000);

  it("unlocks a v5 hybrid payload with the same password path", async () => {
    // The read path is the same call: the algorithm label decides, so a v5
    // payload written behind the flag must open without a second code path.
    const secretKeyMaterial = "pq-hybrid-web-read";
    const kdfSalt = generateSaltArgon2();
    const material = deriveKeyFromPasswordArgon2(secretKeyMaterial, kdfSalt);
    const vault = addEntry(createEmptyVault(), {
      title: "pq",
      username: "u",
      password: "p",
      url: "https://example.com"
    });

    setPqHybridWriteEnabled(true);
    let payloadJson: string;
    try {
      const { payload } = createHybridVaultPayload(serializeVault(vault), {
        masterMaterial: material
      });
      payloadJson = JSON.stringify(payload);
    } finally {
      setPqHybridWriteEnabled(null);
    }

    const parsed = JSON.parse(payloadJson);
    expect(parsed.version).toBe(5);
    expect(parsed.envelope.alg).toBe("x25519-ml-kem-768-hkdf-sha256");
    expect(parsed.envelope.b.length).toBeGreaterThan(1500);

    const unlocked = await unlockVaultWithPassword(
      payloadJson,
      secretKeyMaterial,
      Buffer.from(kdfSalt).toString("hex")
    );
    expect(unlocked.vault.entries.map((entry) => entry.title)).toEqual(["pq"]);
  }, 60_000);

  it("generates a distinct kdf salt per create call", async () => {
    const first = await createVaultWithPassword("pw");
    const second = await createVaultWithPassword("pw");
    expect(first.kdfSaltHex).not.toBe(second.kdfSaltHex);
    expect(first.address).not.toBe(second.address);
  }, 60_000);

  it("rejects a wrong password", async () => {
    const created = await createVaultWithPassword("correct horse battery staple");
    await expect(
      unlockVaultWithPassword(created.payloadJson, "wrong", created.kdfSaltHex)
    ).rejects.toThrow();
  }, 60_000);

  it("rejects a wrong kdf salt", async () => {
    const created = await createVaultWithPassword("correct horse battery staple");
    await expect(
      unlockVaultWithPassword(created.payloadJson, "correct horse battery staple", "ff".repeat(16))
    ).rejects.toThrow();
  }, 60_000);

  it("reEncryptVault produces a payload that still unlocks and reflects mutations", async () => {
    const created = await createVaultWithPassword("pw");
    const mutated = addEntry(created.vault, {
      url: "https://github.com",
      title: "GitHub",
      username: "ada",
      password: "s3cret"
    });
    const current = JSON.parse(created.payloadJson);
    const next = reEncryptVault(mutated, created.masterKey, current);
    const unlocked = await unlockVaultWithPassword(JSON.stringify(next), "pw", created.kdfSaltHex);
    expect(unlocked.vault.entries).toHaveLength(1);
    expect(unlocked.vault.entries[0].title).toBe("GitHub");
    expect(parseVault(JSON.stringify(unlocked.vault)).entries).toHaveLength(1);
  }, 60_000);

  it("derives the create address from the shared hidden wallet contract and stores the secretKey in the vault", async () => {
    const created = await createVaultWithPassword("shared-contract-password");
    expect(created.secretKey).toMatch(/^[0-9a-f]{64}$/);
    expect(created.vault.secretKey).toBe(created.secretKey);
    const core = await getHiddenWalletFromSecretKey(created.secretKey);
    expect(created.address.toLowerCase()).toBe(core.address.toLowerCase());
    const parsed = parseVault(JSON.stringify(created.vault));
    expect(parsed.secretKey).toBe(created.secretKey);
  }, 60_000);

  it("does not reuse the same secretKey across create calls", async () => {
    const first = await createVaultWithPassword("sk-pw");
    const second = await createVaultWithPassword("sk-pw");
    expect(first.secretKey).not.toBe(second.secretKey);
    expect(first.address.toLowerCase()).not.toBe(second.address.toLowerCase());
  }, 60_000);
});

describe("importVaultFromPair", () => {
  it("imports a real-sender encrypted payload and unlocks with the transmitted password", async () => {
    const receiver = generatePairKeypair();
    const sender = generatePairKeypair();
    const vault = addEntry(createEmptyVault(), {
      url: "https://example.com",
      title: "Example",
      username: "bob",
      password: "hunter2"
    });
    const owner = await getHiddenWalletFromPassword("pair-test-pw");
    const pairPayload = buildPairPayload(vault, "pair-test-pw", "password", owner.address);
    const secret = derivePairSecret(sender.privateKey, receiver.publicKeyHex);
    const encHex = encryptForPair(JSON.stringify(pairPayload), secret);

    const imported = await importVaultFromPair(receiver, encHex, sender.publicKeyHex);

    expect(imported.vault.entries).toHaveLength(1);
    expect(imported.vault.entries[0].title).toBe("Example");
    expect(imported.pairWalletAddress).toBe(owner.address);
    expect(imported.kdfSaltHex).toMatch(/^[0-9a-f]{32}$/);

    const unlocked = await unlockVaultWithPassword(
      imported.payloadJson,
      "pair-test-pw",
      imported.kdfSaltHex
    );
    expect(unlocked.vault.entries).toHaveLength(1);
    expect(unlocked.vault.entries[0].password).toBe("hunter2");
    expect(unlocked.masterKey).toEqual(imported.masterKey);
  }, 60_000);

  it("adopts the sender secretKey into the sealed vault so this device syncs under the same key", async () => {
    const receiver = generatePairKeypair();
    const sender = generatePairKeypair();
    const secretKey = "ef".repeat(32);
    const vault = addEntry(createEmptyVault(), {
      url: "https://example.com",
      title: "Example",
      username: "bob",
      password: "hunter2"
    });
    const owner = await getHiddenWalletFromPassword("pair-test-pw");
    const pairPayload = buildPairPayload(vault, "pair-test-pw", "password", owner.address, undefined, secretKey);
    const secret = derivePairSecret(sender.privateKey, receiver.publicKeyHex);
    const encHex = encryptForPair(JSON.stringify(pairPayload), secret);

    const imported = await importVaultFromPair(receiver, encHex, sender.publicKeyHex);

    expect(imported.vault.secretKey).toBe(secretKey);
    const unlocked = await unlockVaultWithPassword(imported.payloadJson, "pair-test-pw", imported.kdfSaltHex);
    expect(unlocked.vault.secretKey).toBe(secretKey);
  }, 90_000);

  it("returns null pairWalletAddress when the payload omits it", async () => {
    const receiver = generatePairKeypair();
    const sender = generatePairKeypair();
    const pairPayload = buildPairPayload(createEmptyVault(), "pair-test-pw", "passkey");
    const secret = derivePairSecret(sender.privateKey, receiver.publicKeyHex);
    const encHex = encryptForPair(JSON.stringify(pairPayload), secret);

    const imported = await importVaultFromPair(receiver, encHex, sender.publicKeyHex);
    expect(imported.pairWalletAddress).toBeNull();
    const unlocked = await unlockVaultWithPassword(imported.payloadJson, "pair-test-pw", imported.kdfSaltHex);
    expect(unlocked.vault.entries).toEqual([]);
  }, 60_000);

  it("re-encrypts an override merged vault under the transmitted password and keeps the sender wallet", async () => {
    const receiver = generatePairKeypair();
    const sender = generatePairKeypair();
    const senderSecretKey = "ab".repeat(32);
    const senderVault = addEntry({ ...createEmptyVault(), secretKey: senderSecretKey }, {
      url: "https://sender.example",
      title: "SenderEntry",
      username: "bob",
      password: "hunter2"
    });
    const localVault = addEntry(createEmptyVault(), {
      url: "https://local.example",
      title: "LocalEntry",
      username: "ada",
      password: "local-pass"
    });
    const merged: typeof localVault = {
      ...localVault,
      entries: [...localVault.entries, ...senderVault.entries],
      secretKey: senderSecretKey
    };
    const owner = await getHiddenWalletFromPassword("pair-test-pw");
    const pairPayload = buildPairPayload(senderVault, "pair-test-pw", "password", owner.address);
    const secret = derivePairSecret(sender.privateKey, receiver.publicKeyHex);
    const encHex = encryptForPair(JSON.stringify(pairPayload), secret);

    const imported = await importVaultFromPair(receiver, encHex, sender.publicKeyHex, merged);

    expect(imported.pairWalletAddress).toBe(owner.address);
    const unlocked = await unlockVaultWithPassword(imported.payloadJson, "pair-test-pw", imported.kdfSaltHex);
    expect(unlocked.vault.entries.map((e) => e.title).sort()).toEqual(["LocalEntry", "SenderEntry"]);
    expect(unlocked.vault.secretKey).toBe(senderSecretKey);
    expect(unlocked.masterKey).toEqual(imported.masterKey);
  }, 60_000);
});