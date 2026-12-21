import { beforeEach, describe, expect, it } from "vitest";
import { verifyMessage } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  assertMessageFormat,
  joinMessage,
  myVaultsMessage,
  resolveOrgSigner,
  signForOrg,
  tasksMessage,
  vaultAccessMessage
} from "../orgAuth";
import {
  clearOrgKeys,
  getOrgVaultKey,
  hasOrgVaultKey,
  orgKeyCount,
  setOrgVaultKey
} from "../orgSessionStore";
import { resolveLocalIdentity } from "../syncIdentity";
import { deriveWebLocalIdentityAccount, generateVaultSecretKey } from "../webLocalIdentity";
import type { StoredVaultBlob } from "../store";

describe("orgAuth message builders", () => {
  it("builds the my-vaults message byte-exact vs the server route", () => {
    const ts = 1726142400000;
    const eoa = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    expect(myVaultsMessage(eoa, ts)).toBe(`vaultkeepr-my-vaults:${eoa}:${ts}`);
    expect(myVaultsMessage("0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", ts)).toBe(
      `vaultkeepr-my-vaults:${eoa}:${ts}`
    );
  });

  it("builds the vault-access message byte-exact vs enterprise auth.ts", () => {
    const ts = 1726142400001;
    const vaultId = "vault-123";
    expect(vaultAccessMessage(vaultId, ts)).toBe(`vaultkeepr-vault-access:${vaultId}:${ts}`);
  });

  it("builds the join message byte-exact vs the server route with trimmed lowercase email", () => {
    const ts = 1726142400002;
    const aa = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    expect(joinMessage(aa, "  User.Name@Example.COM  ", ts)).toBe(
      `vaultkeepr-join:${aa}:user.name@example.com:${ts}`
    );
    expect(joinMessage(aa, "USER@EXAMPLE.COM", ts)).toBe(
      `vaultkeepr-join:${aa}:user@example.com:${ts}`
    );
    expect(joinMessage("0xBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB", "user@example.com", ts)).toBe(
      `vaultkeepr-join:${aa}:user@example.com:${ts}`
    );
  });

  it("builds the enterprise tasks message byte-exact vs the server route", () => {
    const ts = 1726142400003;
    const eoa = "0xcccccccccccccccccccccccccccccccccccccccc";
    expect(tasksMessage(eoa, ts)).toBe(`vaultkeepr-enterprise-tasks:${eoa}:${ts}`);
    expect(tasksMessage("0xCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC", ts)).toBe(
      `vaultkeepr-enterprise-tasks:${eoa}:${ts}`
    );
  });

  it("assertMessageFormat validates the prefix", () => {
    const msg = myVaultsMessage("0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", 1);
    expect(assertMessageFormat(msg, "vaultkeepr-my-vaults")).toBe(true);
    expect(assertMessageFormat(msg, "vaultkeepr-join")).toBe(false);
    expect(assertMessageFormat("vaultkeepr-my-vaults-no-colon", "vaultkeepr-my-vaults")).toBe(
      false
    );
    expect(assertMessageFormat("", "vaultkeepr-my-vaults")).toBe(false);
  });
});

describe("resolveOrgSigner", () => {
  function blobFixture(syncWalletAddress: string, kdfSaltHex: string | null): StoredVaultBlob {
    return {
      payloadJson: "{}",
      kdfMode: "password",
      prfCredentialId: null,
      prfSaltHex: null,
      kdfSaltHex,
      pairWalletAddress: null,
      syncWalletAddress,
      syncLastUpdatedAt: null,
      syncBaseJson: null,
      pairSecretKey: null,
      createdAt: 1,
      updatedAt: 1,
      cloudCid: null
    };
  }

  it("derives the org signer from the vault secretKey for shared-derivation vaults", async () => {
    const password = "org-signer-password";
    const secretKey = generateVaultSecretKey();
    const account = await deriveWebLocalIdentityAccount(password, secretKey);
    const signer = await resolveOrgSigner(
      password,
      blobFixture(account.address.toLowerCase(), "ab".repeat(16)),
      secretKey
    );
    expect(signer).not.toBeNull();
    expect(signer!.identity.address.toLowerCase()).toBe(account.address.toLowerCase());
    expect(signer!.identity.source).toBe("local");
    expect(privateKeyToAccount(signer!.ownerPrivateKeyHex as `0x${string}`).address.toLowerCase()).toBe(
      account.address.toLowerCase()
    );
    const ts = 1726142400004;
    const message = myVaultsMessage(account.address.toLowerCase(), ts);
    const signature = await signForOrg(signer!.identity.account, message);
    await expect(
      verifyMessage({ address: account.address, message, signature: signature as `0x${string}` })
    ).resolves.toBe(true);
  });

  it("returns null without a usable vault secretKey or kdfSaltHex", async () => {
    await expect(
      resolveOrgSigner("pw", blobFixture("0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", null), null)
    ).resolves.toBeNull();
    await expect(
      resolveOrgSigner("pw", blobFixture("0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", null), "not-hex")
    ).resolves.toBeNull();
  });
});

describe("signForOrg", () => {
  it("signs the exact org message with the identity account", async () => {
    const identity = resolveLocalIdentity(
      "0x1111111111111111111111111111111111111111111111111111111111111111"
    );
    const message = myVaultsMessage(identity.address, 1726142400000);
    const signature = await signForOrg(identity.account, message);
    expect(signature).toMatch(/^0x[0-9a-fA-F]{130}$/);
    const ok = await verifyMessage({
      address: identity.account.address,
      message,
      signature: signature as `0x${string}`
    });
    expect(ok).toBe(true);
  });
});

describe("orgSessionStore", () => {
  beforeEach(() => {
    clearOrgKeys();
  });

  it("returns undefined for an unknown vault and tracks presence", () => {
    expect(getOrgVaultKey("missing")).toBeUndefined();
    expect(hasOrgVaultKey("missing")).toBe(false);
    const key = new Uint8Array([1, 2, 3]);
    setOrgVaultKey("v1", key);
    expect(hasOrgVaultKey("v1")).toBe(true);
    expect(orgKeyCount()).toBe(1);
  });

  it("returns a copy on read, never the internal buffer", () => {
    const key = new Uint8Array([1, 2, 3, 4]);
    setOrgVaultKey("v1", key);
    const copy = getOrgVaultKey("v1");
    expect(copy).not.toBe(key);
    expect(copy).toEqual(new Uint8Array([1, 2, 3, 4]));
    copy?.fill(9);
    expect(getOrgVaultKey("v1")).toEqual(new Uint8Array([1, 2, 3, 4]));
  });

  it("zeroizes the previous key on replacement", () => {
    const first = new Uint8Array([1, 2, 3]);
    setOrgVaultKey("v1", first);
    setOrgVaultKey("v1", new Uint8Array([8, 8]));
    expect(Array.from(first)).toEqual([0, 0, 0]);
    expect(getOrgVaultKey("v1")).toEqual(new Uint8Array([8, 8]));
    expect(orgKeyCount()).toBe(1);
  });

  it("clearOrgKeys zero-fills every key before clearing", () => {
    const a = new Uint8Array([1, 1]);
    const b = new Uint8Array([2, 2, 2]);
    setOrgVaultKey("v1", a);
    setOrgVaultKey("v2", b);
    clearOrgKeys();
    expect(Array.from(a)).toEqual([0, 0]);
    expect(Array.from(b)).toEqual([0, 0, 0]);
    expect(hasOrgVaultKey("v1")).toBe(false);
    expect(hasOrgVaultKey("v2")).toBe(false);
    expect(orgKeyCount()).toBe(0);
  });
});
