import { describe, it, expect } from "vitest";
import {
  encryptPasswordForPrf,
  decryptPasswordFromPrf,
  isPrfEncryptedBlob } from
"../lib/prf-password-crypto";

describe("PRF password crypto (AES-256-GCM)", () => {
  describe("v1 (no AAD)", () => {
    it("encrypts and decrypts a master password", async () => {
      const password = "MyS3cretP@ssword!";
      const prfKey = "a]b3f7e9c1d4a8b2e5f0c3d6a9b1e4f7a0d3c6b9";

      const blob = await encryptPasswordForPrf(password, prfKey);
      const decrypted = await decryptPasswordFromPrf(blob, prfKey);

      expect(decrypted).toBe(password);
    });

    it("v1 blob has version 1 and no kid field", async () => {
      const blob = await encryptPasswordForPrf("pass", "key");
      const parsed = JSON.parse(blob);

      expect(parsed.v).toBe(1);
      expect(parsed.kid).toBeUndefined();
      expect(parsed.s).toBeDefined();
      expect(parsed.n).toBeDefined();
      expect(parsed.c).toBeDefined();
    });

    it("wrong PRF key fails to decrypt", async () => {
      const blob = await encryptPasswordForPrf("secret", "right-key");

      await expect(decryptPasswordFromPrf(blob, "wrong-key")).rejects.toThrow();
    });
  });

  describe("v2 (with credentialId as AAD)", () => {
    it("encrypts and decrypts with credentialId", async () => {
      const password = "VaultM@ster2024!";
      const prfKey = "f47ac10b58cc4372a5629e45f54157aa";
      const credentialId = "cred-abc-123-xyz";

      const blob = await encryptPasswordForPrf(password, prfKey, credentialId);
      const decrypted = await decryptPasswordFromPrf(blob, prfKey, credentialId);

      expect(decrypted).toBe(password);
    });

    it("v2 blob has version 2 and kid field", async () => {
      const blob = await encryptPasswordForPrf("pass", "key", "my-cred-id");
      const parsed = JSON.parse(blob);

      expect(parsed.v).toBe(2);
      expect(parsed.kid).toBe("my-cred-id");
    });

    it("wrong credentialId fails to decrypt v2 blob", async () => {
      const blob = await encryptPasswordForPrf("secret", "key", "cred-1");

      await expect(
        decryptPasswordFromPrf(blob, "key", "cred-2")
      ).rejects.toThrow();
    });

    it("v2 without explicit credentialId uses stored kid", async () => {
      const credentialId = "stored-cred-id";
      const blob = await encryptPasswordForPrf("pass", "key", credentialId);


      const decrypted = await decryptPasswordFromPrf(blob, "key");
      expect(decrypted).toBe("pass");
    });
  });

  describe("isPrfEncryptedBlob", () => {
    it("detects v1 blob", () => {
      const blob = JSON.stringify({ v: 1, s: "abc", n: "def", c: "ghi" });
      expect(isPrfEncryptedBlob(blob)).toBe(true);
    });

    it("detects v2 blob", () => {
      const blob = JSON.stringify({ v: 2, s: "abc", n: "def", c: "ghi", kid: "id" });
      expect(isPrfEncryptedBlob(blob)).toBe(true);
    });

    it("rejects legacy plaintext password", () => {
      expect(isPrfEncryptedBlob("plaintext-password")).toBe(false);
    });

    it("rejects empty/null values", () => {
      expect(isPrfEncryptedBlob(null)).toBe(false);
      expect(isPrfEncryptedBlob(undefined)).toBe(false);
      expect(isPrfEncryptedBlob("")).toBe(false);
    });

    it("rejects JSON with missing fields", () => {
      const blob = JSON.stringify({ v: 1, s: "abc" });
      expect(isPrfEncryptedBlob(blob)).toBe(false);
    });
  });

  describe("Security: blob format", () => {
    it("different passwords produce different ciphertexts", async () => {
      const blob1 = await encryptPasswordForPrf("pass1", "key");
      const blob2 = await encryptPasswordForPrf("pass2", "key");

      const c1 = JSON.parse(blob1).c;
      const c2 = JSON.parse(blob2).c;
      expect(c1).not.toBe(c2);
    });

    it("different PRF keys produce different ciphertexts", async () => {
      const blob1 = await encryptPasswordForPrf("pass", "key1");
      const blob2 = await encryptPasswordForPrf("pass", "key2");

      const c1 = JSON.parse(blob1).c;
      const c2 = JSON.parse(blob2).c;
      expect(c1).not.toBe(c2);
    });
  });
});