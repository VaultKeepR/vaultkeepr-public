import {describe, it, expect, vi} from "vitest";

const keyState = vi.hoisted(() => ({sk: "K" as string | null}));

vi.mock("../storage/secretKeyStorage", () => ({
  getStoredSecretKey: async () => keyState.sk,
}));

vi.mock("./keyIdentity", () => ({
  identityFromKey: async (sk: string | null) => {
    if (!sk) throw new Error("MissingKeyError");
    return {address: "0xabc", signMessage: async ({message}: {message: string}) => `sig(${message})`};
  },
}));

import {signCidUpdate} from "./cidPointer";

describe("signCidUpdate", () => {
  it("signs the dated CID update message the pointer endpoint verifies", async () => {
    keyState.sk = "K";
    const proof = await signCidUpdate("bafyCID");
    expect(proof.message).toMatch(/^VaultKeepR CID Update:bafyCID:\d+$/);
    expect(proof.signature).toBe(`sig(${proof.message})`);
  });

  it("refuses without a readable key: no fallback signature", async () => {
    keyState.sk = null;
    await expect(signCidUpdate("bafyCID")).rejects.toThrow();
  });
});
