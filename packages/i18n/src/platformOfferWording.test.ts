import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { en } from "./translations";
import { fr } from "./fr";

const root = resolve(import.meta.dirname, "../../..");

function read(relPath: string): string {
  return readFileSync(resolve(root, relPath), "utf-8");
}

describe("i18n — passkey offer wording stays scoped to PRF platforms", () => {
  it("never promises passkey unlock in the mobile native biometric offer", () => {
    for (const locale of [en, fr]) {
      for (const value of Object.values(locale.biometricOffer)) {
        expect(value).not.toMatch(/passkey|clé d'accès/i);
      }
    }
  });

  it("keeps passkey wording for the extension PRF prompt", () => {
    for (const locale of [en, fr]) {
      expect(locale.postSyncPrf.body).toMatch(/passkey/i);
      expect(locale.postSyncPrf.body).toMatch(/extension/i);
      expect(locale.postSyncPrf.body).toMatch(/browser|navigateur/i);
    }
  });

  it("mobile offer components only use the native biometric strings", () => {
    for (const relPath of [
      "apps/ios/src/components/BiometricOfferPromptModal.tsx",
      "apps/android/src/components/BiometricOfferPromptModal.tsx",
      "apps/ios/src/screens/MainTabsScreen.tsx",
      "apps/android/src/screens/MainTabsScreen.tsx",
    ]) {
      const src = read(relPath);
      expect(src).not.toMatch(/postSyncPrf|postImportNotice/);
    }
    for (const relPath of [
      "apps/ios/src/components/BiometricOfferPromptModal.tsx",
      "apps/android/src/components/BiometricOfferPromptModal.tsx",
    ]) {
      const src = read(relPath);
      expect(src).toContain("biometricOffer.");
    }
  });
});
