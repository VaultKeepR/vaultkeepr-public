import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import {
  createEmptyVault,
  createEntry,
  createExportPayload,
  encryptPgpContent,
  importFromPgp,
  isVaultKeeperEnvelope
} from "@vaultkeepr/core";

const PASSPHRASE = "paste-passphrase-123";

function readSource(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

function sampleExportPayload(): string {
  const vault = createEmptyVault();
  vault.entries.push(
    createEntry({
      url: "https://mail.example",
      username: "alice",
      password: "p@ss",
      folder: "identifiants"
    })
  );
  return createExportPayload(vault);
}

/**
 * Mirrors the decision `handleImportFromPaste` makes for pasted text, with the
 * same core helpers the screen imports. Running it against a payload that
 * `ExportSection` produced with a passphrase replays the real export → paste
 * round-trip without rendering the React Native screen.
 */
async function pasteImport(pasted: string, passphrase: string): Promise<number> {
  const content = pasted.trim();
  if (!content) throw new Error("empty paste");
  if (!(content.startsWith("-----BEGIN PGP ") || isVaultKeeperEnvelope(content))) {
    throw new Error("not routed to the encrypted-import path");
  }
  if (!passphrase) throw new Error("missing passphrase");
  const result = await importFromPgp(content, passphrase);
  return result.vault.entries.length;
}

describe("SyncScreen — pasted import (Android) routes VaultKeepR envelopes", () => {
  const src = readSource("./SyncScreen.tsx");

  it("uses the shared envelope check in handleImportFromPaste", () => {
    expect(src).toContain("isVaultKeeperEnvelope");
    const handler = src.slice(src.indexOf("const handleImportFromPaste"));
    expect(handler.slice(0, 1200)).toContain("isVaultKeeperEnvelope(content)");
  });

  it("asks for the passphrase when an envelope is pasted", () => {
    const marker = src.indexOf("sync.pasteJson");
    const tail = src.slice(marker);
    expect(tail).toContain("isVaultKeeperEnvelope(pasteJson)");
  });

  // Argon2 runs with production parameters here: about 6 s per derivation on this machine, which
  // is over the 5 s default. The timeout is raised for this test only, never globally.
  it(
    "imports the payload produced by the passphrase export",
    { timeout: 60000 },
    async () => {
    const exported = await encryptPgpContent(sampleExportPayload(), PASSPHRASE);
    expect(exported.startsWith("{")).toBe(true);
    expect(exported.includes("vault-keeper-envelope")).toBe(true);
    await expect(pasteImport(exported, PASSPHRASE)).resolves.toBe(1);
  });

  it("keeps armored OpenPGP and other managers' JSON on their own paths", async () => {
    const armored = "-----BEGIN PGP MESSAGE-----\n\nwcBMA0Fake\n-----END PGP MESSAGE-----";
    expect(isVaultKeeperEnvelope(armored)).toBe(false);
    await expect(pasteImport(armored, PASSPHRASE)).rejects.toThrow(
      "Format d'enveloppe chiffrée invalide"
    );
    const bitwarden =
      '{"encrypted":false,"folders":[],"items":[{"type":1,"name":"Mail","login":{"username":"a","password":"b"}}]}';
    await expect(pasteImport(bitwarden, PASSPHRASE)).rejects.toThrow(
      "not routed to the encrypted-import path"
    );
  });

  it("fails cleanly on a corrupted envelope", async () => {
    const torn = '{"version":1,"format":"vault-keeper-envelope","salt":"aabb","nonce":"ccdd"}';
    await expect(pasteImport(torn, PASSPHRASE)).rejects.toThrow(
      "Format d'enveloppe chiffrée invalide."
    );
  });

  it(
    "fails cleanly on a wrong passphrase",
    { timeout: 60000 },
    async () => {
    const exported = await encryptPgpContent(sampleExportPayload(), PASSPHRASE);
    await expect(pasteImport(exported, "wrong-passphrase")).rejects.toThrow(
      "Mot de passe incorrect ou données altérées."
    );
  });
});

describe("SyncScreen — PGP v3 import keeps the backup password working (Android)", () => {
  const src = readSource("./SyncScreen.tsx");

  it("re-seals the vault with the recovered password when importing a PGP payload", () => {
    const start = src.indexOf("const handleOpenPgpVaultKeeperImport");
    const end = src.indexOf("const handleOpenImportedVault");
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const handler = src.slice(start, end);
    expect(handler).toContain("importEncryptedVault(pendingPgpDecryptedContent, pwd)");
    expect(handler).toContain("unlockWithVault(result.vault, result.recoveredPassword ?? pwd");
    expect(handler).not.toContain("unlockWithVault(result.vault, pwd");
  });
});
