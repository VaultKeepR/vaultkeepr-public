import { describe, expect, it } from "vitest";
import { decryptPasswordFromPrf, encryptPasswordForPrf, isPrfEncryptedBlob } from "../prfCrypto";

const PRF_KEY = "ab".repeat(32);
const CREDENTIAL_ID = "test-credential-id";
const MASTER_PASSWORD = "correct horse battery staple";

describe("prfCrypto password wrapping", () => {
  it("round-trips the master password through a fake prf key", async () => {
    const blob = await encryptPasswordForPrf(MASTER_PASSWORD, PRF_KEY, CREDENTIAL_ID);
    expect(await decryptPasswordFromPrf(blob, PRF_KEY, CREDENTIAL_ID)).toBe(MASTER_PASSWORD);
  });

  it("falls back to the blob kid when no credential id is passed", async () => {
    const blob = await encryptPasswordForPrf(MASTER_PASSWORD, PRF_KEY, CREDENTIAL_ID);
    expect(await decryptPasswordFromPrf(blob, PRF_KEY)).toBe(MASTER_PASSWORD);
  });

  it("emits the v2 blob format bound to the credential id", async () => {
    const blob = await encryptPasswordForPrf(MASTER_PASSWORD, PRF_KEY, CREDENTIAL_ID);
    const parsed = JSON.parse(blob) as { v: number; s: string; n: string; c: string; kid: string };
    expect(parsed.v).toBe(2);
    expect(parsed.kid).toBe(CREDENTIAL_ID);
    expect(isPrfEncryptedBlob(blob)).toBe(true);
  });

  it("rejects decryption with the wrong prf key", async () => {
    const blob = await encryptPasswordForPrf(MASTER_PASSWORD, PRF_KEY, CREDENTIAL_ID);
    await expect(decryptPasswordFromPrf(blob, "cd".repeat(32), CREDENTIAL_ID)).rejects.toThrow();
  });

  it("rejects decryption with the wrong credential id", async () => {
    const blob = await encryptPasswordForPrf(MASTER_PASSWORD, PRF_KEY, CREDENTIAL_ID);
    await expect(decryptPasswordFromPrf(blob, PRF_KEY, "other-credential")).rejects.toThrow();
  });

  it("classifies prf blobs", () => {
    expect(isPrfEncryptedBlob("not-json")).toBe(false);
    expect(isPrfEncryptedBlob("{}")).toBe(false);
    expect(isPrfEncryptedBlob(null)).toBe(false);
  });
});
