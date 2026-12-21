import { describe, it, expect } from "vitest";
import { resolveLocalIdentity, resolvePairedIdentity, signSyncMessage } from "../syncIdentity";
import { getHiddenWalletFromPassword, getHiddenWalletFromSecretKey } from "@vaultkeepr/core";

describe("resolveLocalIdentity", () => {
  it("builds an identity from a private key hex", () => {
    const id = resolveLocalIdentity(
      "0x1111111111111111111111111111111111111111111111111111111111111111"
    );
    expect(id.source).toBe("local");
    expect(id.address).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(id.account.address.toLowerCase()).toBe(id.address.toLowerCase());
  });
});

describe("resolvePairedIdentity", () => {
  it("prefers the secret-key-only path when it matches the pair address", async () => {
    const hw = await getHiddenWalletFromSecretKey("sk-value");
    const id = await resolvePairedIdentity("pw", "sk-value", hw.address);
    expect(id.source).toBe("paired-secretkey");
    expect(id.address.toLowerCase()).toBe(hw.address.toLowerCase());
  }, 30_000);

  it("still accepts the Argon2id derivation for senders that use it", async () => {
    const hw = await getHiddenWalletFromPassword("pw", "sk-value");
    const id = await resolvePairedIdentity("pw", "sk-value", hw.address);
    expect(id.source).toBe("paired-argon2id");
    expect(id.address.toLowerCase()).toBe(hw.address.toLowerCase());
  }, 30_000);

  it("falls back to legacy keccak when it matches the pair address", async () => {
    const hw = await getHiddenWalletFromPassword("pw");
    const id = await resolvePairedIdentity("pw", null, hw.address);
    expect(id.source).toBe("paired-legacy");
    expect(id.address.toLowerCase()).toBe(hw.address.toLowerCase());
  }, 30_000);

  it("falls back to the local private key when nothing matches", async () => {
    const id = await resolvePairedIdentity(
      "0x2222222222222222222222222222222222222222222222222222222222222222",
      "other-sk",
      "0x9999999999999999999999999999999999999999"
    );
    expect(id.source).toBe("local");
    expect(id.address).toMatch(/^0x[0-9a-fA-F]{40}$/);
  }, 30_000);

  it("throws sync-identity-invalid when nothing matches and the secret is not a private key", async () => {
    await expect(
      resolvePairedIdentity("pw", "other-sk", "0x9999999999999999999999999999999999999999")
    ).rejects.toThrow("sync-identity-invalid");
  }, 30_000);
});

describe("signSyncMessage", () => {
  it("signs VaultKeepR + checksum address", async () => {
    const id = resolveLocalIdentity(
      "0x1111111111111111111111111111111111111111111111111111111111111111"
    );
    const { signature, message } = await signSyncMessage(id);
    expect(message).toMatch(/^VaultKeepR:0x[0-9a-fA-F]{40}$/);
    expect(signature).toMatch(/^0x[0-9a-fA-F]{130}$/);
  });
});