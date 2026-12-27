import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function read(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

describe("mobile import re-enrollment wiring (Android)", () => {
  it("shows the refreshed biometric notice after QR receive in both scanner and PairReceive", () => {
    const scanner = read("SyncScannerScreen.tsx");
    expect(scanner).toContain("resolvePostImportBiometricNotice");
    expect(scanner).toContain("postImportReenroll.titleBiometric");
    expect(scanner).toContain("postImportReenroll.action");
    const pairReceive = read("PairReceiveScreen.tsx");
    expect(pairReceive).toContain("resolvePostImportBiometricNotice");
    expect(pairReceive).toContain("postImportReenroll.titleBiometric");
    expect(pairReceive).toContain("postImportReenroll.action");
    expect(pairReceive).toContain("biometricNotice.message");
  });

  it("uses the re-enrollment wording after an encrypted file import on an empty device", () => {
    const lockCreate = read("../components/lock/LockCreate.tsx");
    expect(lockCreate).toContain('createVault(pwd, deriveKeyPwdViaWebView, importedEntries ?? undefined, undefined, "import")');
    expect(lockCreate).toContain("postImportReenroll.doneBiometric");
    const modal = read("../components/lock/ImportMethodModal.tsx");
    expect(modal).toContain("postImportReenroll.titleBiometric");
    expect(modal).toContain("postImportReenroll.bodyBiometric");
    expect(modal).toContain("postImportReenroll.action");
    const offer = read("../components/BiometricOfferPromptModal.tsx");
    expect(offer).toContain("getPendingBiometricOfferKind");
    expect(offer).toContain("postImportReenroll.titleBiometric");
    expect(offer).toContain("postImportReenroll.action");
    expect(offer).toContain("biometricOffer.title");
  });

  it("confirms that biometrics stays active when a file import merges into an existing vault", () => {
    const settings = read("./SettingsAdvancedScreen.tsx");
    expect(settings).toContain("biometricEnabled");
    expect(settings).toContain("postImportReenroll.staysActiveBiometric");
  });

  it("announces the refreshed biometric enrollment after encrypted file imports and code sync", () => {
    const sync = read("./SyncScreen.tsx");
    expect(sync).toContain("announcePostImportBiometric");
    expect((sync.match(/await announcePostImportBiometric\(\)/g) || []).length).toBe(3);
    expect(sync).toContain("resolvePostImportBiometricNotice");
    const hook = read("../hooks/useLoadFromIpfs.ts");
    expect(hook).toContain("resolvePostImportBiometricNotice");
    expect(hook).toContain("if (isLocked)");
    expect(hook).toContain("offerBiometric: true");
    expect(hook).toContain("postImportReenroll.titleBiometric");
  });
});
