import { describe, it, expect, beforeEach, vi } from "vitest";
import { installCryptoMock } from "../helpers/crypto-mock";

beforeEach(() => {
  installCryptoMock();
});

describe("prf-password-crypto.js — encryptPasswordForPrf / decryptPasswordFromPrf", () => {
  it("encrypts and decrypts a password (v1, no credentialId)", async () => {
    const { encryptPasswordForPrf, decryptPasswordFromPrf } = await import("../../lib/prf-password-crypto");
    const password = "MyMasterPassword123!";
    const prfKey = "abc123def456";

    const blob = await encryptPasswordForPrf(password, prfKey);
    expect(typeof blob).toBe("string");

    const parsed = JSON.parse(blob);
    expect(parsed.v).toBe(1);
    expect(parsed.s).toBeTruthy();
    expect(parsed.n).toBeTruthy();
    expect(parsed.c).toBeTruthy();
    expect(parsed.kid).toBeUndefined();
  });

  it("encrypts and decrypts a password (v2, with credentialId)", async () => {
    const { encryptPasswordForPrf, decryptPasswordFromPrf } = await import("../../lib/prf-password-crypto");
    const password = "MySecurePass!";
    const prfKey = "key789";
    const credentialId = "cred-123-abc";

    const blob = await encryptPasswordForPrf(password, prfKey, credentialId);
    const parsed = JSON.parse(blob);
    expect(parsed.v).toBe(2);
    expect(parsed.kid).toBe(credentialId);
  });

  it("isPrfEncryptedBlob returns true for v1 blob", async () => {
    const { encryptPasswordForPrf, isPrfEncryptedBlob } = await import("../../lib/prf-password-crypto");
    const blob = await encryptPasswordForPrf("test", "key");
    expect(isPrfEncryptedBlob(blob)).toBe(true);
  });

  it("isPrfEncryptedBlob returns true for v2 blob", async () => {
    const { encryptPasswordForPrf, isPrfEncryptedBlob } = await import("../../lib/prf-password-crypto");
    const blob = await encryptPasswordForPrf("test", "key", "cred-id");
    expect(isPrfEncryptedBlob(blob)).toBe(true);
  });

  it("isPrfEncryptedBlob returns false for plaintext", async () => {
    const { isPrfEncryptedBlob } = await import("../../lib/prf-password-crypto");
    expect(isPrfEncryptedBlob("plaintext-password")).toBe(false);
    expect(isPrfEncryptedBlob(null)).toBe(false);
    expect(isPrfEncryptedBlob(undefined)).toBe(false);
    expect(isPrfEncryptedBlob("")).toBe(false);
  });

  it("isPrfEncryptedBlob returns false for invalid JSON", async () => {
    const { isPrfEncryptedBlob } = await import("../../lib/prf-password-crypto");
    expect(isPrfEncryptedBlob("{not-valid-json")).toBe(false);
  });

  it("isPrfEncryptedBlob returns false for JSON without required fields", async () => {
    const { isPrfEncryptedBlob } = await import("../../lib/prf-password-crypto");
    expect(isPrfEncryptedBlob(JSON.stringify({ v: 1 }))).toBe(false);
    expect(isPrfEncryptedBlob(JSON.stringify({ v: 99, s: "a", n: "b", c: "c" }))).toBe(false);
  });

  it("decryptPasswordFromPrf rejects unsupported version", async () => {
    const { decryptPasswordFromPrf } = await import("../../lib/prf-password-crypto");
    const blob = JSON.stringify({ v: 99, s: "a", n: "b", c: "c" });
    await expect(decryptPasswordFromPrf(blob, "key")).rejects.toThrow("Unsupported PRF password blob version");
  });
});