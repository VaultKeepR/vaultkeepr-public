import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

const store = new Map<string, string>();
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: async (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: async (k: string) => {
      store.delete(k);
    }
  }
}));

import {
  markBiometricOfferPending,
  hasPendingBiometricOffer,
  clearPendingBiometricOffer,
  getPendingBiometricOfferKind
} from "./postCreateBiometricOffer";

beforeEach(() => {
  store.clear();
});

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

describe("post-create biometric offer", () => {
  it("marks, reads and clears the pending offer", async () => {
    expect(await hasPendingBiometricOffer()).toBe(false);
    markBiometricOfferPending();
    await Promise.resolve();
    expect(await hasPendingBiometricOffer()).toBe(true);
    expect(await getPendingBiometricOfferKind()).toBe("create");
    await clearPendingBiometricOffer();
    expect(await hasPendingBiometricOffer()).toBe(false);
  });

  it("keeps the import kind for the re-enrollment prompt", async () => {
    markBiometricOfferPending("import");
    await Promise.resolve();
    expect(await hasPendingBiometricOffer()).toBe(true);
    expect(await getPendingBiometricOfferKind()).toBe("import");
    await clearPendingBiometricOffer();
  });

  it("marks the offer only for a password-only vault creation, not a biometric creation", () => {
    const src = readFile("../context/VaultContext.tsx");
    expect(src).toContain("markBiometricOfferPending");
    expect(src).toMatch(/!bioEnabled && !backupPwd|!backupPwd/);
  });

  it("offers the prompt after an import/recovery unlocks a vault without an existing enrolment", () => {
    const src = readFile("../context/VaultContext.tsx");
    const start = src.indexOf("const unlockWithVault");
    const end = src.indexOf("const hasDeviceKey", start);
    const handler = src.slice(start, end);
    expect(handler).toContain("const bioEnabled = await isBiometricPrefEnabled()");
    expect(handler).toMatch(/if \(bioEnabled\)[\s\S]*?setBiometricPrefEnabled\(true, password\)[\s\S]*?else if \(opts\?\.offerBiometric\) \{\s*markBiometricOfferPending\("import"\);/);
    const tabs = readFile("../screens/MainTabsScreen.tsx");
    expect(tabs).toContain("backupPromptChecked, backupPromptVisible, biometricEnabled, vault");
  });

  it("offers the prompt from the unlocked screen after the backup prompt, with a Later action", () => {
    const screens = readFile("../screens/MainTabsScreen.tsx");
    expect(screens).toContain("hasPendingBiometricOffer");
    expect(screens).toContain("BiometricOfferPromptModal");
    expect(screens).toContain("backupPromptChecked");
    expect(screens).toContain("backupPromptVisible");
    expect(screens).toContain("getSupportedBiometryType");

    const modal = readFile("../components/BiometricOfferPromptModal.tsx");
    expect(modal).toContain("biometricOffer.later");
    expect(modal).toContain("clearPendingBiometricOffer");
    expect(modal).toContain("setBiometricEnabled(true, masterPassword)");
    expect(modal).toContain("onRequestClose");
  });
  it("does not arm the offer on ordinary password or device-key unlock", () => {
    const src = readFile("../context/VaultContext.tsx");
    const unlock = src.slice(src.indexOf("const unlock = useCallback"), src.indexOf("const unlockWithBackupPassword"));
    expect(unlock).not.toContain("markBiometricOfferPending");
    const deviceKey = src.slice(src.indexOf("const unlockWithDeviceKey"), src.indexOf("const lock"));
    expect(deviceKey).not.toContain("offerBiometric");
    expect(deviceKey).not.toContain("markBiometricOfferPending");
  });

  it("arms the offer only on file, pairing and Shamir import/recovery calls", () => {
    const pair = readFile("../screens/PairReceiveScreen.tsx");
    const scanner = readFile("../screens/SyncScannerScreen.tsx");
    const recovery = readFile("../screens/FragmentedRecoveryScreen.tsx");
    const sync = readFile("../screens/SyncScreen.tsx");
    expect(pair).toContain("offerBiometric: true");
    expect(scanner).toContain("offerBiometric: true");
    expect(recovery).toContain("offerBiometric: true");
    expect((sync.match(/offerBiometric: true/g) || []).length).toBe(3);
    const context = readFile("../context/VaultContext.tsx");
    expect((context.match(/offerBiometric: true/g) || []).length).toBe(0);
  });

});
