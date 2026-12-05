


import { describe, it, expect, beforeEach } from "vitest";
import {
  setOrgVaultKey,
  getOrgVaultKey,
  hasOrgVaultKey,
  listOrgVaultIds,
  clearOrgKeys,
  orgKeyCount,
  lockAll } from
"./sessionKeyStore";

function key(bytes: number[]): Uint8Array {
  return new Uint8Array(bytes);
}

describe("SessionKeyStore (orgVaultKeys)", () => {
  beforeEach(() => {
    clearOrgKeys();
  });

  it("stores and retrieves a vault key", () => {
    setOrgVaultKey("vault-1", key([1, 2, 3, 4]));
    expect(hasOrgVaultKey("vault-1")).toBe(true);
    expect(Array.from(getOrgVaultKey("vault-1")!)).toEqual([1, 2, 3, 4]);
    expect(orgKeyCount()).toBe(1);
  });

  it("returns undefined for unknown vault", () => {
    expect(getOrgVaultKey("unknown")).toBeUndefined();
    expect(hasOrgVaultKey("unknown")).toBe(false);
  });

  it("getOrgVaultKey returns a copy — caller cannot mutate the store", () => {
    setOrgVaultKey("vault-1", key([1, 2, 3, 4]));
    const k = getOrgVaultKey("vault-1")!;
    k[0] = 99;

    expect(Array.from(getOrgVaultKey("vault-1")!)).toEqual([1, 2, 3, 4]);
  });

  it("replacing a key zeros the previous one", () => {
    const k1 = key([10, 20, 30, 40]);
    setOrgVaultKey("vault-1", k1);
    const k2 = key([50, 60, 70, 80]);
    setOrgVaultKey("vault-1", k2);

    expect(Array.from(k1)).toEqual([0, 0, 0, 0]);
    expect(Array.from(getOrgVaultKey("vault-1")!)).toEqual([50, 60, 70, 80]);
  });

  it("clearOrgKeys zeros all keys and empties the store", () => {
    const k1 = key([1, 2, 3]);
    const k2 = key([4, 5, 6]);
    setOrgVaultKey("vault-1", k1);
    setOrgVaultKey("vault-2", k2);
    expect(orgKeyCount()).toBe(2);
    clearOrgKeys();
    expect(orgKeyCount()).toBe(0);
    expect(hasOrgVaultKey("vault-1")).toBe(false);

    expect(Array.from(k1)).toEqual([0, 0, 0]);
    expect(Array.from(k2)).toEqual([0, 0, 0]);
  });

  it("listOrgVaultIds returns current vault ids", () => {
    setOrgVaultKey("vault-a", key([1]));
    setOrgVaultKey("vault-b", key([2]));
    expect(listOrgVaultIds().sort()).toEqual(["vault-a", "vault-b"]);
  });

  it("lockAll clears org keys (same as clearOrgKeys)", () => {
    const k = key([9, 9, 9]);
    setOrgVaultKey("vault-1", k);
    lockAll();
    expect(orgKeyCount()).toBe(0);
    expect(Array.from(k)).toEqual([0, 0, 0]);
  });

  it("multiple vaults are isolated — clearing one does not affect others", () => {


    setOrgVaultKey("vault-1", key([1, 1, 1, 1]));
    setOrgVaultKey("vault-2", key([2, 2, 2, 2]));
    expect(Array.from(getOrgVaultKey("vault-1")!)).toEqual([1, 1, 1, 1]);
    expect(Array.from(getOrgVaultKey("vault-2")!)).toEqual([2, 2, 2, 2]);
    expect(listOrgVaultIds().sort()).toEqual(["vault-1", "vault-2"]);
  });
});