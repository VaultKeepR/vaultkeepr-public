import { describe, it, expect, vi, beforeEach } from "vitest";
import { getHiddenWalletFromPassword, getHiddenWalletFromSecretKey, clearHiddenWalletCache } from "@vaultkeepr/core";
import type { LocalAccount } from "viem/accounts";

const aaMock = vi.hoisted(() => ({ throwOnNext: false }));

vi.mock("../../../../../../packages/smart-account/src/kernel", async () => {
  const { keccak256, toHex, getAddress } = await import("viem");
  return {
    computeSmartAccountAddress: async (account: { address: string }) => {
      if (aaMock.throwOnNext) throw new Error("rpc-unreachable");
      const hex = keccak256(toHex(`vaultkeepr-aa-v1:${account.address.toLowerCase()}`));
      return getAddress(`0x${hex.slice(26)}`);
    }
  };
});

import { deriveWebLocalIdentity, deriveWebLocalIdentityAccount, deriveWebLocalIdentityAccountFromSecretKey, generateVaultSecretKey, isValidVaultSecretKey } from "../webLocalIdentity";
import { resolvePairedIdentity } from "../syncIdentity";

describe("generateVaultSecretKey", () => {
  it("produces a 64-hex lowercase key without prefix", () => {
    const key = generateVaultSecretKey();
    expect(key).toMatch(/^[0-9a-f]{64}$/);
  });

  it("produces distinct keys per call", () => {
    const keys = new Set<string>();
    for (let i = 0; i < 16; i += 1) {
      keys.add(generateVaultSecretKey());
    }
    expect(keys.size).toBe(16);
  });

  it("matches the pair sender secretKey format", () => {
    const key = generateVaultSecretKey();
    expect(isValidVaultSecretKey(key)).toBe(true);
    expect(isValidVaultSecretKey(`0x${key}`)).toBe(false);
    expect(isValidVaultSecretKey(key.toUpperCase())).toBe(false);
  });
});

describe("deriveWebLocalIdentity parity with the shared contract", () => {
  beforeEach(() => {
    clearHiddenWalletCache();
    aaMock.throwOnNext = false;
  });

  it("derives the same owner address as core getHiddenWalletFromSecretKey for the same secretKey", async () => {
    const password = "cross-device-password";
    const secretKey = generateVaultSecretKey();
    const local = await deriveWebLocalIdentity(password, secretKey);
    const core = await getHiddenWalletFromSecretKey(secretKey);
    expect(local.ownerAddress.toLowerCase()).toBe(core.address.toLowerCase());
  }, 60_000);

  it("derives the same identity as resolvePairedIdentity uses for paired wallets", async () => {
    const password = "another-cross-device-password";
    const secretKey = generateVaultSecretKey();
    const core = await getHiddenWalletFromSecretKey(secretKey);
    const local = await deriveWebLocalIdentity(password, secretKey);
    const paired = await resolvePairedIdentity(password, secretKey, core.address);
    expect(paired.source).toBe("paired-secretkey");
    expect(local.ownerAddress.toLowerCase()).toBe(paired.address.toLowerCase());
  }, 60_000);

  it("differs from the legacy keccak derivation and from a different secretKey", async () => {
    const password = "parity-password";
    const secretKey = generateVaultSecretKey();
    const local = await deriveWebLocalIdentity(password, secretKey);
    const legacy = await getHiddenWalletFromPassword(password);
    const otherSk = await getHiddenWalletFromSecretKey(generateVaultSecretKey());
    expect(local.ownerAddress.toLowerCase()).not.toBe(legacy.address.toLowerCase());
    expect(local.ownerAddress.toLowerCase()).not.toBe(otherSk.address.toLowerCase());
  }, 60_000);

  it("returns a deterministic aaAddress derived from the owner account", async () => {
    const password = "aa-password";
    const secretKey = generateVaultSecretKey();
    const first = await deriveWebLocalIdentity(password, secretKey);
    const second = await deriveWebLocalIdentity(password, secretKey);
    expect(first.aaAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(first.aaAddress).toBe(second.aaAddress);
  }, 60_000);

  it("falls back to a null aaAddress when the smart account derivation fails", async () => {
    aaMock.throwOnNext = true;
    const identity = await deriveWebLocalIdentity("fallback-password", generateVaultSecretKey());
    expect(identity.aaAddress).toBeNull();
    expect(identity.ownerAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
  }, 60_000);

  it("account parity: same signing key bytes as the core derivation", async () => {
    const password = "signing-key-parity";
    const secretKey = generateVaultSecretKey();
    const account: LocalAccount = await deriveWebLocalIdentityAccount(password, secretKey);
    const core = await getHiddenWalletFromSecretKey(secretKey);
    expect(account.address.toLowerCase()).toBe(core.address.toLowerCase());
    const signature = await account.signMessage({ message: "VaultKeepR:parity" });
    const coreSignature = await core.signMessage({ message: "VaultKeepR:parity" });
    expect(signature).toBe(coreSignature);
  }, 60_000);

  it("accepts supported historical account-key formats with the exact core identity", async () => {
    const cases = [
      ["uppercaseHex", "0123456789ABCDEF".repeat(4)],
      ["text32", "x".repeat(32)],
      ["exportJson", '{"iv":"' + "A".repeat(24) + '","data":"' + "B".repeat(260) + '"}'],
      ["0xPrefixedText", "0x" + "ab".repeat(32)]
    ] as const;
    for (const [label, secretKey] of cases) {
      const fromSecretKey = await deriveWebLocalIdentityAccountFromSecretKey(secretKey);
      const core = await getHiddenWalletFromSecretKey(secretKey);
      expect(fromSecretKey.address.toLowerCase(), label).toBe(core.address.toLowerCase());
      const fromPassword = await deriveWebLocalIdentityAccount("ignored-password", secretKey);
      expect(fromPassword.address.toLowerCase(), label).toBe(core.address.toLowerCase());
    }
    // Exact string identity: uppercase hex is a different key from lowercase hex, never normalized.
    const lower = await getHiddenWalletFromSecretKey("0123456789abcdef".repeat(4));
    const upper = await getHiddenWalletFromSecretKey("0123456789ABCDEF".repeat(4));
    expect(upper.address).not.toBe(lower.address);
  }, 240_000);

  it("rejects keys refused by the core account-key contract", async () => {
    await expect(deriveWebLocalIdentityAccount("pw", "not-hex")).rejects.toThrow("web-local-identity-invalid-secret-key");
    await expect(
      deriveWebLocalIdentityAccount("pw", "-----BEGIN PGP MESSAGE-----" + "A".repeat(40))
    ).rejects.toThrow("web-local-identity-invalid-secret-key");
    await expect(
      deriveWebLocalIdentityAccount(
        "pw",
        '{"v":1,"iv":"' + "A".repeat(16) + '","ct":"' + "B".repeat(480) + '"}'
      )
    ).rejects.toThrow("web-local-identity-invalid-secret-key");
    await expect(deriveWebLocalIdentityAccount("pw", "x".repeat(4097))).rejects.toThrow(
      "web-local-identity-invalid-secret-key"
    );
  });
});