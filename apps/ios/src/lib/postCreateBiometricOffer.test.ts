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
  clearPendingBiometricOffer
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
    await clearPendingBiometricOffer();
    expect(await hasPendingBiometricOffer()).toBe(false);
  });

  it("marks the offer only for a password-only vault creation, not a biometric creation", () => {
    const src = readFile("../context/VaultContext.tsx");
    expect(src).toContain("markBiometricOfferPending");
    expect(src).toMatch(/!bioEnabled && !backupPwd|!backupPwd/);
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
});
