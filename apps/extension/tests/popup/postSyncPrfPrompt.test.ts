import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import {
  shouldShowPostSyncPrfPrompt,
  markPostSyncPending,
  clearPostSyncPending
} from "../../popup-src/src/components/PostSyncPrfPrompt";

let mock: MockChrome;

function setPasskeySupport(supported: boolean): void {
  if (supported) {
    Object.defineProperty(window, "PublicKeyCredential", {
      value: function PublicKeyCredential() {},
      configurable: true,
      writable: true
    });
    Object.defineProperty(navigator, "credentials", {
      value: { create: async () => null },
      configurable: true
    });
  } else {
    Object.defineProperty(window, "PublicKeyCredential", {
      value: undefined,
      configurable: true,
      writable: true
    });
  }
}

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
  setPasskeySupport(true);
});

describe("automatic passkey offer after password-only vault creation", () => {
  it("shows the prompt after a local password vault creation without any sync", async () => {
    expect(await shouldShowPostSyncPrfPrompt()).toBe(false);
    await markPostSyncPending();
    expect(await shouldShowPostSyncPrfPrompt()).toBe(true);
  });

  it("does not show the prompt when no import marked it, even with an existing passkey", async () => {
    await mock.storage.local.set({
      vaultKeeperPrfCredentials: [{ credentialId: "cred-1" }]
    });
    expect(await shouldShowPostSyncPrfPrompt()).toBe(false);
  });

  it("clears the offer when the prompt is skipped or closed", async () => {
    await markPostSyncPending();
    await clearPostSyncPending();
    expect(await shouldShowPostSyncPrfPrompt()).toBe(false);
  });

  it("does not offer the prompt on a device without passkey support", async () => {
    setPasskeySupport(false);
    await markPostSyncPending();
    expect(mock.storage.local._store.vaultKeeperPasskeyOfferPending).toBeUndefined();
    expect(await shouldShowPostSyncPrfPrompt()).toBe(false);
  });

  it("survives a browser/extension update by keeping the pending offer in local storage", async () => {
    await markPostSyncPending();
    await mock.storage.session.clear();
    expect(await shouldShowPostSyncPrfPrompt()).toBe(true);
  });

  it("shows the prompt only once after it is dismissed", async () => {
    await markPostSyncPending();
    expect(await shouldShowPostSyncPrfPrompt()).toBe(true);
    await clearPostSyncPending();
    expect(await shouldShowPostSyncPrfPrompt()).toBe(false);
    await mock.storage.session.clear();
    expect(await shouldShowPostSyncPrfPrompt()).toBe(false);
  });

  it("never overwrites or clears vault data or an existing enrollment", async () => {
    const vault = {
      vaultKeeperExtensionBackup: "sealed-vault-ciphertext",
      vaultKeeperSecretKey: "sealed-account-key",
      vaultEntries: [{ id: "entry-1" }]
    };
    await mock.storage.local.set(vault);
    await markPostSyncPending();
    await clearPostSyncPending();
    expect(mock.storage.local._store.vaultKeeperExtensionBackup).toBe(vault.vaultKeeperExtensionBackup);
    expect(mock.storage.local._store.vaultKeeperSecretKey).toBe(vault.vaultKeeperSecretKey);
    expect(mock.storage.local._store.vaultEntries).toEqual(vault.vaultEntries);
    expect(mock.storage.local._store.vaultKeeperPasskeyOfferPending).toBeUndefined();

    const enrolled = [{ credentialId: "cred-existing", rpId: "chrome-extension://test-extension-id" }];
    await mock.storage.local.set({ vaultKeeperPrfCredentials: enrolled });
    await markPostSyncPending();
    expect(mock.storage.local._store.vaultKeeperPrfCredentials).toEqual(enrolled);
    expect(await shouldShowPostSyncPrfPrompt()).toBe(true);
    await clearPostSyncPending();
    expect(mock.storage.local._store.vaultKeeperPrfCredentials).toEqual(enrolled);
  });

  it("offers after QR import when only an unrelated passkey exists, preserving it", async () => {
    const unrelated = [{ credentialId: "credential-for-another-vault" }];
    await mock.storage.local.set({
      vaultKeeperPrfCredentials: unrelated,
      vaultKeeperPrfCachedPassword: "other-vault-password"
    });
    await markPostSyncPending();
    expect(await shouldShowPostSyncPrfPrompt()).toBe(true);
    expect(mock.storage.local._store.vaultKeeperPrfCredentials).toEqual(unrelated);
  });

  it("marks the offer on password-only creation and overwrite, not on passkey overwrite", () => {
    const src = readFileSync(
      resolve(import.meta.dirname, "../../popup-src/src/components/locked/CreateVaultScreen.tsx"),
      "utf-8"
    );
    const createFn = src.slice(
      src.indexOf("const handleCreateLocalVault"),
      src.indexOf("const handleExportEncrypted")
    );
    expect(createFn.indexOf("CREATE_LOCAL_VAULT")).toBeGreaterThan(-1);
    expect(createFn.indexOf("res?.ok")).toBeLessThan(createFn.indexOf("markPostSyncPending"));
    expect(createFn).toContain("await markPostSyncPending()");
    expect(src).toContain("} else {\n                      await markPostSyncPending();");
  });
});

describe("passkey offer after every import and recovery path", () => {
  const read = (rel: string) => readFileSync(resolve(import.meta.dirname, rel), "utf-8");

  it("marks before unlocking after joining with a pairing code", () => {
    const src = read("../../popup-src/src/components/locked/UnlockScreen.tsx");
    const join = src.slice(src.indexOf("const submitJoinPassword"), src.indexOf("const [unlockStatus"));
    const markAt = join.indexOf('await markPostSyncPending("reenroll")');
    expect(join).toContain('type: "UNLOCK_FROM_IPFS"');
    expect(markAt).toBeGreaterThan(join.indexOf("setEntries"));
    expect(markAt).toBeLessThan(join.indexOf("await setLocked(false)"));
    expect(join).toContain('toast.success(t("keyJoin.joined"))');
  });

  it("marks after QR pairing, local backup restore and Shamir recovery", () => {
    const src = read("../../popup-src/src/components/locked/UnlockScreen.tsx");
    const pair = src.slice(src.indexOf("const importPairedVault"), src.indexOf("const handleDeviceSync"));
    expect(pair.indexOf('await markPostSyncPending("reenroll")')).toBeGreaterThan(pair.indexOf("closeQrOverlay()"));
    expect(pair.indexOf('await markPostSyncPending("reenroll")')).toBeLessThan(pair.indexOf("await setLocked(false)"));
    const restore = src.slice(src.indexOf("const handleRestoreFromBackup"), src.indexOf("if (showFragmentedRecovery)"));
    expect(restore.indexOf('await markPostSyncPending("reenroll")')).toBeGreaterThan(restore.indexOf("setEntries"));
    expect(restore.indexOf('await markPostSyncPending("reenroll")')).toBeLessThan(restore.indexOf("await setLocked(false)"));
    const recovery = src.slice(src.indexOf("onRecovered={async"), src.indexOf("onBack={() => setShowFragmentedRecovery"));
    expect(recovery.indexOf('await markPostSyncPending("reenroll")')).toBeGreaterThan(recovery.indexOf("setEntries"));
    expect(recovery.indexOf('await markPostSyncPending("reenroll")')).toBeLessThan(recovery.indexOf("await setLocked(false)"));
  });

  it("marks after recovery-file, encrypted-export and plain import in the create screen", () => {
    const src = read("../../popup-src/src/components/locked/CreateVaultScreen.tsx");
    const importer = src.slice(src.indexOf("const handleImportFile"), src.indexOf("const createPwdStrength"));
    expect(importer.match(/await markPostSyncPending\("reenroll"\)/g)?.length).toBe(3);
  });

  it("marks after settings import and settings QR import", () => {
    const ctx = read("../../popup-src/src/context/VaultContext.tsx");
    const importFn = ctx.slice(ctx.indexOf("const importVaultFile"), ctx.indexOf("const deduplicateVault"));
    expect(importFn.match(/await markPostSyncPending\(\)/g)?.length).toBe(3);
    const settings = read("../../popup-src/src/components/SettingsView.tsx");
    const qr = settings.slice(settings.indexOf("onVaultReceived={async"), settings.indexOf('toast.error(e?.message || "Import failed")'));
    expect(qr).toContain("evaluatePairPrfCoverageFromStorage");
    expect(qr).toContain("if (covered)");
    expect(qr).toContain('await markPostSyncPending("reenroll")');
    expect(qr.indexOf("if (covered)")).toBeLessThan(qr.indexOf('await markPostSyncPending("reenroll")'));
    expect(qr.lastIndexOf('await markPostSyncPending("reenroll")')).toBeLessThan(qr.lastIndexOf("setSettingsOpen(false)"));
  });

  it("does not arm the offer on ordinary device-key or backup-password unlock", () => {
    const src = read("../../popup-src/src/components/locked/UnlockScreen.tsx");
    const deviceKey = src.slice(src.indexOf("const handleDeviceKeyUnlock"), src.indexOf("const handleUnlock"));
    expect(deviceKey).not.toContain("markPostSyncPending()");
    const fallbackStart = src.indexOf("if (hasBackupPassword && await handleBackupUnlock");
    const fallback = src.slice(fallbackStart, src.indexOf("setUnlockStatus(res.error)", fallbackStart));
    expect(fallback).not.toContain("markPostSyncPending()");
  });
});
