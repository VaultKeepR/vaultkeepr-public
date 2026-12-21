import { describe, it, expect, vi } from "vitest";
import { recoverMessageAddress } from "viem";
import { computeLookupIdHash } from "@vaultkeepr/recovery";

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

import {
  addressOnlyAccount,
  buildFragmentedSetupAuth,
  computeAaLookupIdHash,
  fragmentedLookupCandidates,
  resolveIdentityPair
} from "../syncIdentity";
import { maskWalletAddress, canonicalIdentityAddress } from "../../../app/vault/screens/SettingsPanel";
import { resolveLocalIdentity } from "../syncIdentity";

const OWNER_KEY = "0x1111111111111111111111111111111111111111111111111111111111111111";
const RID = "0123456789abcdef0123456789abcdef";

async function aaFor(address: string): Promise<string> {
  const { computeSmartAccountAddress } = await import("../../../../../../packages/smart-account/src/kernel");
  return computeSmartAccountAddress(addressOnlyAccount(address));
}

describe("resolveIdentityPair", () => {
  it("derives a deterministic aa address for the owner account", async () => {
    const identity = resolveLocalIdentity(OWNER_KEY);
    const first = await resolveIdentityPair(identity.account);
    const second = await resolveIdentityPair(identity.account);
    expect(first.ownerAddress).toBe(identity.address);
    expect(first.aaAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(first.aaAddress).toBe(second.aaAddress);
    expect(first.aaAddress).toBe(await aaFor(identity.address));
  });

  it("falls back to a null aaAddress when the recompute fails", async () => {
    const identity = resolveLocalIdentity(OWNER_KEY);
    aaMock.throwOnNext = true;
    const pair = await resolveIdentityPair(identity.account);
    aaMock.throwOnNext = false;
    expect(pair.ownerAddress).toBe(identity.address);
    expect(pair.aaAddress).toBeNull();
  });
});

describe("addressOnlyAccount", () => {
  it("keeps the address and refuses signing", async () => {
    const account = addressOnlyAccount("0x1234567890abcdef1234567890abcdef12345678");
    expect(account.address).toMatch(/^0x[0-9a-fA-F]{40}$/);
    await expect(account.signMessage({ message: "x" })).rejects.toThrow();
    await expect(account.signTypedData({} as never)).rejects.toThrow();
    await expect(account.signTransaction({} as never)).rejects.toThrow();
  });
});

describe("buildFragmentedSetupAuth", () => {
  it("sends the aa trio binding the lowercase aa address in the message when the pair resolves", async () => {
    const identity = resolveLocalIdentity(OWNER_KEY);
    const aaAddress = await aaFor(identity.address);
    const auth = await buildFragmentedSetupAuth(identity, aaAddress);
    expect(auth.walletAddress).toBe(aaAddress.toLowerCase());
    expect(auth.ownerAddress).toBe(identity.address);
    expect(auth.signature).toMatch(/^0x[0-9a-fA-F]{130}$/);
    const message = `VaultKeepR Fragmented Setup:${auth.walletAddress}`;
    expect(message).toBe(`VaultKeepR Fragmented Setup:${aaAddress.toLowerCase()}`);
    expect(message).toMatch(/^VaultKeepR Fragmented Setup:0x[0-9a-f]{40}$/);
    expect(await recoverMessageAddress({ message, signature: auth.signature as `0x${string}` })).toBe(identity.address);
  });

  it("sends the legacy eoa payload in server-canonical lowercase form when the aa derivation is unavailable", async () => {
    const identity = resolveLocalIdentity(OWNER_KEY);
    const auth = await buildFragmentedSetupAuth(identity, null);
    expect(auth.walletAddress).toBe(identity.address.toLowerCase());
    expect(auth.ownerAddress).toBeUndefined();
    const message = `VaultKeepR Fragmented Setup:${auth.walletAddress}`;
    expect(message).toMatch(/^VaultKeepR Fragmented Setup:0x[0-9a-f]{40}$/);
    expect(await recoverMessageAddress({ message, signature: auth.signature as `0x${string}` })).toBe(identity.address);
  });
});

describe("fragmentedLookupCandidates", () => {
  it("tries the aa keyed hash first and the legacy hash second", async () => {
    const identity = resolveLocalIdentity(OWNER_KEY);
    const aaAddress = await aaFor(identity.address);
    const candidates = fragmentedLookupCandidates(RID, aaAddress);
    expect(candidates).toHaveLength(2);
    expect(candidates[0]).toBe(computeAaLookupIdHash(RID, aaAddress));
    expect(candidates[1]).toBe(computeLookupIdHash(RID));
    expect(candidates[0]).not.toBe(candidates[1]);
  });

  it("falls back to the legacy hash only when the aa is unresolved", async () => {
    const candidates = fragmentedLookupCandidates(RID, null);
    expect(candidates).toEqual([computeLookupIdHash(RID)]);
  });
});

describe("computeAaLookupIdHash", () => {
  it("keys the lookup by the aa address deterministically", async () => {
    const identity = resolveLocalIdentity(OWNER_KEY);
    const aaAddress = await aaFor(identity.address);
    const first = computeAaLookupIdHash(RID, aaAddress);
    const second = computeAaLookupIdHash(RID, aaAddress.toLowerCase());
    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(first).toBe(second);
    expect(first).not.toBe(computeLookupIdHash(RID));
    const otherRid = computeAaLookupIdHash("ffffffffffffffffffffffffffffffff", aaAddress);
    expect(otherRid).toMatch(/^[a-f0-9]{64}$/);
    expect(first).not.toBe(otherRid);
  });
});

describe("canonical identity display", () => {
  it("shows the aa as canonical and the eoa as masked sub-label", async () => {
    const identity = resolveLocalIdentity(OWNER_KEY);
    const aaAddress = await aaFor(identity.address);
    expect(canonicalIdentityAddress(aaAddress, identity.address)).toBe(aaAddress);
    expect(canonicalIdentityAddress(null, identity.address)).toBe(identity.address);
    expect(maskWalletAddress(aaAddress)).toBe(`${aaAddress.slice(0, 6)}…${aaAddress.slice(-4)}`);
    expect(maskWalletAddress(identity.address)).toBe(`${identity.address.slice(0, 6)}…${identity.address.slice(-4)}`);
    expect(canonicalIdentityAddress(aaAddress, identity.address)).not.toBe(identity.address);
  });
});
