import { describe, it, expect } from "vitest";
import { getAddress } from "viem";
import { resolveFragmentContractAddress } from "../../../app/vault/screens/ShamirSetup";
import { DEFAULT_FRAGMENT_CONTRACT_ADDRESS } from "@vaultkeepr/core";

// VaultKeeperFragments v2 deployment on Base 8453 (receipt verified).
const ACTIVE_ADDRESS = "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E";

describe("resolveFragmentContractAddress (configuration)", () => {
  it("pins the default to the v2 deployment address", () => {
    expect(resolveFragmentContractAddress({})).toBe(ACTIVE_ADDRESS);
    expect(DEFAULT_FRAGMENT_CONTRACT_ADDRESS).toBe(ACTIVE_ADDRESS);
    expect(getAddress(resolveFragmentContractAddress({}).toLowerCase())).toBe(getAddress(ACTIVE_ADDRESS.toLowerCase()));
  });

  it("prioritizes the generic env over the _BASE env over the default", () => {
    const generic = `0x${"11".repeat(20)}`;
    const base = `0x${"22".repeat(20)}`;
    expect(
      resolveFragmentContractAddress({
        NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS: generic,
        NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_BASE: base
      })
    ).toBe(generic);
    expect(resolveFragmentContractAddress({ NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_BASE: base })).toBe(base);
    expect(resolveFragmentContractAddress({})).toBe(ACTIVE_ADDRESS);
  });

  it("ignores unrelated env vars", () => {
    expect(resolveFragmentContractAddress({ NEXT_PUBLIC_OTHER: "0x" + "33".repeat(20) })).toBe(ACTIVE_ADDRESS);
  });

  it("treats empty-string env vars as unset and falls through (T13d: || not ??)", () => {
    const base = `0x${"22".repeat(20)}`;
    expect(
      resolveFragmentContractAddress({
        NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS: "",
        NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_BASE: base
      })
    ).toBe(base);
    expect(
      resolveFragmentContractAddress({
        NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS: "",
        NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_BASE: ""
      })
    ).toBe(ACTIVE_ADDRESS);
    expect(resolveFragmentContractAddress({ NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS: "" })).toBe(ACTIVE_ADDRESS);
    expect(resolveFragmentContractAddress({ NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_BASE: "" })).toBe(ACTIVE_ADDRESS);
  });
});
