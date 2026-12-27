import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { shouldShowPostImportNotice, shouldShowPostImportOffer } from "../postImportNotice";

describe("shouldShowPostImportNotice", () => {
  const prfBlob = { blob: "wrapped-password", credentialId: "cred-1" };

  it("shows the notice after a successful import without an enrolled passkey", () => {
    expect(shouldShowPostImportNotice(null, true)).toBe(true);
    expect(shouldShowPostImportNotice({ prfBlob: null }, true)).toBe(true);
    expect(shouldShowPostImportNotice({}, true)).toBe(true);
  });

  it("shows the notice after a password-only vault creation", () => {
    expect(shouldShowPostImportNotice({ kdfMode: "password", prfBlob: null }, true)).toBe(true);
  });

  it("hides the notice when a passkey is already enrolled on the blob", () => {
    expect(shouldShowPostImportNotice({ prfBlob }, true)).toBe(false);
  });

  it("shows the notice when only a passkey record for another vault exists", () => {
    expect(shouldShowPostImportNotice({ prfBlob: null, prfCredentials: [{ credentialId: "cred-1" }] }, true)).toBe(true);
  });

  it("hides the notice for a vault created directly with a passkey", () => {
    expect(shouldShowPostImportNotice({ kdfMode: "prf", prfBlob: null }, true)).toBe(false);
  });

  it("hides the notice when the import did not succeed", () => {
    expect(shouldShowPostImportNotice(null, false)).toBe(false);
    expect(shouldShowPostImportNotice({ prfBlob: null }, false)).toBe(false);
    expect(shouldShowPostImportNotice({ prfBlob }, false)).toBe(false);
  });
});

describe("shouldShowPostImportOffer", () => {
  it("only offers a passkey when the browser supports WebAuthn creation", () => {
    expect(shouldShowPostImportOffer(null, true)).toBe(false);
    const original = (globalThis as { window?: unknown }).window;
    const fakeWindow = { PublicKeyCredential: function PublicKeyCredential() {}, dispatchEvent() {} };
    (globalThis as { window?: unknown }).window = fakeWindow;
    const originalCredentials = Object.getOwnPropertyDescriptor(globalThis.navigator, "credentials");
    Object.defineProperty(globalThis.navigator, "credentials", {
      value: { create: async () => null },
      configurable: true
    });
    try {
      expect(shouldShowPostImportOffer(null, true)).toBe(true);
      expect(shouldShowPostImportOffer({ prfBlob: null, prfCredentials: [{ credentialId: "c1" }] }, true)).toBe(true);
      expect(shouldShowPostImportOffer({ prfBlob: { blob: "wrapped", credentialId: "c1" } }, true)).toBe(false);
    } finally {
      (globalThis as { window?: unknown }).window = original;
      if (originalCredentials) Object.defineProperty(globalThis.navigator, "credentials", originalCredentials);
    }
  });

  it("requests the offer after Shamir adoption and recovery-file import", () => {
    const root = resolve(import.meta.dirname, "../../../app/vault/screens");
    const shamir = readFileSync(resolve(root, "ShamirRecovery.tsx"), "utf-8");
    expect(shamir).toContain('requestPostImportOffer("postImportNoticeCreated")');
    const data = readFileSync(resolve(root, "DataSection.tsx"), "utf-8");
    expect(data).toContain('requestPostImportOffer("postImportNoticeImported")');
  });
  it("does not request the offer on an ordinary unlock transition", () => {
    const app = readFileSync(resolve(import.meta.dirname, "../../../app/vault/VaultApp.tsx"), "utf-8");
    const transition = app.slice(app.indexOf("const fromPairing"), app.indexOf("prevStatusRef.current = state.status"));
    expect(transition).toContain('prevStatusRef.current === "pairing"');
    expect(transition).toContain('prevStatusRef.current === "no-vault"');
    expect(transition).not.toMatch(/prevStatusRef\.current === "locked"/);
    expect(transition).toContain('if ((fromPairing || createdLocally) && state.status === "unlocked")');
  });

});
