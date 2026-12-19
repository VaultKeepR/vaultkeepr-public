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

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
});

describe("automatic passkey offer after password-only vault creation", () => {
  it("shows the prompt after a local password vault creation without any sync", async () => {
    expect(await shouldShowPostSyncPrfPrompt()).toBe(false);
    await markPostSyncPending();
    expect(await shouldShowPostSyncPrfPrompt()).toBe(true);
  });

  it("does not show the prompt when a passkey credential is already enrolled", async () => {
    await markPostSyncPending();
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
