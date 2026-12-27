import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import {
  shouldShowPostSyncPrfPrompt,
  markPostSyncPending,
  clearPostSyncPending,
  getPostSyncPrfPromptKind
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

const root = resolve(import.meta.dirname, "../../../..");
function read(relPath: string): string {
  return readFileSync(resolve(root, relPath), "utf-8");
}

describe("extension import re-enrollment triggers", () => {
  it("persists the re-enrollment kind in local storage even with existing credentials", async () => {
    await markPostSyncPending("reenroll");
    expect(await getPostSyncPrfPromptKind()).toBe("reenroll");
    await mock.storage.local.set({ vaultKeeperPrfCredentials: [{ credentialId: "old-cred" }] });
    await mock.storage.session.clear();
    expect(await shouldShowPostSyncPrfPrompt()).toBe(true);
    expect(await getPostSyncPrfPromptKind()).toBe("reenroll");
    await clearPostSyncPending();
    expect(await shouldShowPostSyncPrfPrompt()).toBe(false);
    expect(await getPostSyncPrfPromptKind()).toBe("create");
  });

  it("keeps the existing creation prompt and kind for a plain creation", async () => {
    await markPostSyncPending();
    expect(await getPostSyncPrfPromptKind()).toBe("create");
    expect(await shouldShowPostSyncPrfPrompt()).toBe(true);
    await clearPostSyncPending();
  });

  it("marks encrypted file imports for re-enrollment after reload", () => {
    const src = read("apps/extension/popup-src/src/components/locked/CreateVaultScreen.tsx");
    expect((src.match(/await markPostSyncPending\("reenroll"\)/g) || []).length).toBeGreaterThanOrEqual(3);
    const createFn = src.slice(
      src.indexOf("const handleCreateLocalVault"),
      src.indexOf("const handleExportEncrypted")
    );
    expect(createFn).toContain("await markPostSyncPending()");
  });

  it("handles the locked-device QR import and join code through PRF coverage and a re-enrollment prompt", () => {
    const src = read("apps/extension/popup-src/src/components/locked/UnlockScreen.tsx");
    expect(src).toContain("evaluatePairPrfCoverageFromStorage");
    expect((src.match(/await markPostSyncPending\("reenroll"\)/g) || []).length).toBeGreaterThanOrEqual(3);
    expect(src).toContain('t("postImportReenroll.staysActivePasskey")');
  });

  it("uses the modal re-enrollment flow in Settings after an uncovered QR import", () => {
    const src = read("apps/extension/popup-src/src/components/SettingsView.tsx");
    expect(src).toContain("evaluatePairPrfCoverageFromStorage");
    expect(src).toContain('toast.info(pairPrfCoveredText(t))');
    expect(src).toContain('t("postImportReenroll.staysActivePasskey")');
    expect(src).toContain('await markPostSyncPending("reenroll")');
    expect(src).not.toContain("pair-prf-notice");
  });

  it("uses the re-enrollment wording in the post-sync prompt only for re-enrollment and preserves additive enrollment", () => {
    const src = read("apps/extension/popup-src/src/components/PostSyncPrfPrompt.tsx");
    expect(src).toContain("postImportReenroll.titlePasskey");
    expect(src).toContain("postImportReenroll.bodyPasskey");
    expect(src).toContain("postImportReenroll.action");
    expect(src).toContain("postSyncPrf.title");
    expect(src).toContain("postSyncPrf.body");
    expect(src).toContain("allowExistingCredentials: true");
    expect(src).not.toContain("replaceCredentialIds");
  });

  it("confirms that an existing passkey stays active after a file merge into an existing vault", () => {
    const src = read("apps/extension/popup-src/src/context/VaultContext.tsx");
    expect(src).toContain("hasActivePasskeyUnlock");
    expect(src).toContain("getCachedPassword");
    expect(src).toContain("evaluatePairPrfCoverageFromStorage");
    expect((src.match(/postImportReenroll\.staysActivePasskey/g) || []).length).toBeGreaterThanOrEqual(3);
  });
});
