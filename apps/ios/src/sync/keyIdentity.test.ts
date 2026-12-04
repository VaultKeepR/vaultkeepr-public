import {describe, it, expect, vi} from "vitest";

vi.mock("@vaultkeepr/core", () => ({
  getHiddenWalletFromSecretKey: vi.fn(async (sk: string) => ({
    address: `0x${sk}`,
    signMessage: async () => "0xsig",
  })),
}));

import {identityFromKey, MissingKeyError} from "./keyIdentity";

describe("identityFromKey", () => {
  it("derives the identity from the secret key", async () => {
    const id = await identityFromKey("abc");
    expect(id.address).toBe("0xabc");
    expect(await id.signMessage({message: "m"})).toBe("0xsig");
  });

  it("refuses when no key is readable, instead of falling back to a password identity", async () => {
    await expect(identityFromKey(null)).rejects.toBeInstanceOf(MissingKeyError);
    await expect(identityFromKey("")).rejects.toBeInstanceOf(MissingKeyError);
  });
});
