import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { createEmptyVault } from "@vaultkeepr/core";
import { resolvePostImportNoticeVariant } from "../postImportNotice";
import { initialVaultState, vaultReducer } from "../state";

const root = resolve(import.meta.dirname, "../../../../../..");

function read(relPath: string): string {
  return readFileSync(resolve(root, relPath), "utf-8");
}

const prfBlob = { blob: "wrapped-password", credentialId: "cred-1" };

describe("web post-import trigger", () => {
  it("keeps the creation wording for a plain password vault creation", () => {
    expect(resolvePostImportNoticeVariant("created", { kdfMode: "password", prfBlob: null })).toBe("create");
  });

  it("asks to re-enroll the passkey after a pairing or join-code import", () => {
    expect(resolvePostImportNoticeVariant("pair-import", { kdfMode: "password", prfBlob: null })).toBe("import-passkey");
    expect(resolvePostImportNoticeVariant("join-code", { kdfMode: "password", prfBlob: null })).toBe("import-passkey");
  });

  it("never claims a re-enrollment when the vault already has a passkey or nothing was imported", () => {
    expect(resolvePostImportNoticeVariant("pair-import", { prfBlob, kdfMode: "password" })).toBeNull();
    expect(resolvePostImportNoticeVariant("join-code", { prfBlob, kdfMode: "password" })).toBeNull();
    expect(resolvePostImportNoticeVariant("created", { prfBlob, kdfMode: "prf" })).toBeNull();
    expect(resolvePostImportNoticeVariant("unlocked", { kdfMode: "password", prfBlob: null })).toBeNull();
  });

  it("records how the vault was opened in the reducer", () => {
    const vault = createEmptyVault();
    const fresh = vaultReducer(initialVaultState(), { type: "BOOT_DONE", hasVault: false });
    expect(vaultReducer(fresh, { type: "VAULT_CREATED", vault }).entryKind).toBe("created");
    expect(vaultReducer(fresh, { type: "VAULT_IMPORTED", vault }).entryKind).toBe("pair-import");
    expect(vaultReducer(fresh, { type: "VAULT_IMPORTED", vault, source: "join-code" }).entryKind).toBe("join-code");
    expect(vaultReducer(fresh, { type: "UNLOCKED", vault }).entryKind).toBe("unlocked");
  });
});

describe("web post-import re-enrollment wording and usage", () => {
  const i18n = read("apps/web/src/app/vault/i18n.tsx");

  it("contains the French re-enrollment title, body and action", () => {
    expect(i18n).toContain('postImportReenrollTitlePasskey: "Réactivez votre passkey après l\'import"');
    expect(i18n).toContain("postImportReenrollBodyPasskey: \"Cet import demande un réenrôlement de votre passkey dans ce navigateur : c'est un simple rafraîchissement après l'import. Votre mot de passe maître ouvre toujours le coffre.\"");
    expect(i18n).toContain('postImportReenrollAction: "Réenrôler"');
    expect(i18n).toContain('postImportReenrollStaysActivePasskey: "Import terminé. Votre passkey reste active pour ce coffre."');
  });

  it("uses the import variant in the modal and keeps the creation variant intact", () => {
    const modal = read("apps/web/src/app/vault/screens/PostImportNoticeModal.tsx");
    expect(modal).toContain("postImportReenrollTitlePasskey");
    expect(modal).toContain("postImportReenrollBodyPasskey");
    expect(modal).toContain("postImportReenrollAction");
    expect(modal).toContain("postImportNoticeCreated");
    expect(modal).toContain("postImportNoticeEnroll");
  });

  it("opens the re-enrollment modal after pairing, join-code and pair merge, and confirms a valid passkey stays active after file merge", () => {
    const vaultApp = read("apps/web/src/app/vault/VaultApp.tsx");
    expect(vaultApp).toContain("resolvePostImportNoticeVariant(entryKind, blob)");
    const pairScreen = read("apps/web/src/app/vault/screens/PairScreen.tsx");
    expect(pairScreen).toContain('variant: "import-passkey"');
    expect(pairScreen).toContain("pair-merge-passkey-active");
    const provider = read("apps/web/src/lib/vault-web/VaultProvider.tsx");
    expect(provider).toContain('source: "join-code"');
    const dataSection = read("apps/web/src/app/vault/screens/DataSection.tsx");
    expect(dataSection).toContain("if (passkeyUnlock)");
    expect(dataSection).toContain('push(t("postImportReenrollStaysActivePasskey"), "success")');
  });
});
