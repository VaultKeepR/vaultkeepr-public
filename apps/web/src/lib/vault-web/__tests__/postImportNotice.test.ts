import { describe, expect, it } from "vitest";
import { shouldShowPostImportNotice } from "../postImportNotice";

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

  it("hides the notice for a vault created directly with a passkey", () => {
    expect(shouldShowPostImportNotice({ kdfMode: "prf", prfBlob: null }, true)).toBe(false);
  });

  it("hides the notice when the import did not succeed", () => {
    expect(shouldShowPostImportNotice(null, false)).toBe(false);
    expect(shouldShowPostImportNotice({ prfBlob: null }, false)).toBe(false);
    expect(shouldShowPostImportNotice({ prfBlob }, false)).toBe(false);
  });
});
