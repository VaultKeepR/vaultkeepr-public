import { describe, it, expect } from "vitest";
import {
  encryptPgpContent,
  decryptPgpContent,
  importFromPgp,
  isVaultKeeperEnvelope,
} from "./import";
import { createExportPayload, createEmptyVault, createEntry } from "./vault";

const PASSPHRASE = "paste-import-passphrase";

function sampleVault() {
  const vault = createEmptyVault();
  vault.entries.push(
    createEntry({ url: "https://example.com", username: "alice", password: "s3cret" })
  );
  return vault;
}

function encoder(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

describe("isVaultKeeperEnvelope — routing of a pasted/imported payload", () => {
  it("recognises a real VaultKeepR envelope produced by encryptPgpContent", async () => {
    const envelope = await encryptPgpContent(createExportPayload(sampleVault()), PASSPHRASE);
    expect(isVaultKeeperEnvelope(envelope)).toBe(true);
  });

  it("recognises the same envelope as bytes, with leading whitespace or a BOM", async () => {
    const envelope = await encryptPgpContent(createExportPayload(sampleVault()), PASSPHRASE);
    expect(isVaultKeeperEnvelope(encoder(envelope))).toBe(true);
    expect(isVaultKeeperEnvelope("  \n\t" + envelope + "\n\n")).toBe(true);
    expect(isVaultKeeperEnvelope("\uFEFF" + envelope)).toBe(true);
    expect(isVaultKeeperEnvelope(encoder("\uFEFF" + envelope))).toBe(true);
  });

  it("ignores non-envelope input", async () => {
    expect(isVaultKeeperEnvelope("")).toBe(false);
    expect(isVaultKeeperEnvelope("   ")).toBe(false);
    expect(isVaultKeeperEnvelope("not json at all")).toBe(false);
    expect(isVaultKeeperEnvelope("{")).toBe(false);
    expect(isVaultKeeperEnvelope(encoder("not json at all"))).toBe(false);
    // Control bytes that are not valid UTF-8 must not be treated as an envelope.
    expect(isVaultKeeperEnvelope(new Uint8Array([0xff, 0xfe, 0x00, 0x81]))).toBe(false);
  });

  it("does not claim authentic OpenPGP armor, which keeps its own path", async () => {
    const armored = "-----BEGIN PGP MESSAGE-----\n\nwcBMA0FakeFake\n-----END PGP MESSAGE-----";
    expect(isVaultKeeperEnvelope(armored)).toBe(false);
    expect(isVaultKeeperEnvelope(encoder(armored))).toBe(false);
  });

  it("does not claim the JSON of other password managers", () => {
    // Bitwarden unencrypted JSON export shape.
    const bitwarden =
      '{"encrypted":false,"folders":[],"items":[{"type":1,"name":"Mail","login":{"username":"a","password":"b"}}]}';
    expect(isVaultKeeperEnvelope(bitwarden)).toBe(false);
    // Bitwarden password-protected JSON export shape.
    const bitwardenEncrypted =
      '{"encrypted":true,"passwordProtected":true,"salt":"aa","kdfType":0,"kdfIterations":600000,"data":"bb"}';
    expect(isVaultKeeperEnvelope(bitwardenEncrypted)).toBe(false);
    // A VaultKeepR encrypted (not envelope) export: different format tag.
    const vkEncrypted =
      '{"version":1,"format":"vault-keeper-encrypted","salt":"aa","nonce":"bb","ciphertext":"cc"}';
    expect(isVaultKeeperEnvelope(vkEncrypted)).toBe(false);
    // Import CSV is never an envelope.
    expect(isVaultKeeperEnvelope("name,url,username,password\nMail,https://a.example,alice,s3cret")).toBe(
      false
    );
  });

  it("treats a torn envelope as an envelope and fails cleanly on decrypt", async () => {
    const torn = '{"version":1,"format":"vault-keeper-envelope","salt":"aabb","nonce":"ccdd"}';
    expect(isVaultKeeperEnvelope(torn)).toBe(true);
    await expect(decryptPgpContent(torn, PASSPHRASE)).rejects.toThrow(
      "Format d'enveloppe chiffrée invalide."
    );
    await expect(importFromPgp(torn, PASSPHRASE)).rejects.toThrow(
      "Format d'enveloppe chiffrée invalide."
    );
  });

  it("still refuses a foreign or corrupt payload through the passphrase path", async () => {
    const foreign = '{"version":1,"format":"vault-keeper-encrypted","salt":"aa","nonce":"bb","ciphertext":"cc"}';
    await expect(importFromPgp(foreign, PASSPHRASE)).rejects.toThrow(
      "Format d'enveloppe chiffrée invalide"
    );
    const armored = "-----BEGIN PGP MESSAGE-----\n\nwcBMA0FakeFake\n-----END PGP MESSAGE-----";
    await expect(importFromPgp(armored, PASSPHRASE)).rejects.toThrow(
      "Format d'enveloppe chiffrée invalide"
    );
  });
});
