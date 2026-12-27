import { describe, it, expect, vi } from "vitest";

vi.mock("../storage/secretKeyStorage", () => ({
  getStoredSecretKey: vi.fn(async () => null)
}));

import { buildFragmentedSetupAuth, formatFragmentedSetupMessage } from "./fragmentedSetupAuth";

const OWNER = "0x1234567890abcdef1234567890abcdef12345678";
const AA = "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd";

describe("fragmented setup auth (Android)", () => {
  const identity = {
    address: OWNER,
    signMessage: async ({ message }: { message: string }) => `sig:${message}`
  };

  it("signs the fixed setup message with the owner address when there is no smart account", async () => {
    const auth = await buildFragmentedSetupAuth(identity, null);
    expect(auth).toEqual({
      walletAddress: OWNER.toLowerCase(),
      signature: `sig:${formatFragmentedSetupMessage(OWNER)}`
    });
    expect(auth).not.toHaveProperty("ownerAddress");
  });

  it("uses the smart account as walletAddress and keeps the owner address for a smart account", async () => {
    const auth = await buildFragmentedSetupAuth(identity, AA);
    expect(auth.walletAddress).toBe(AA.toLowerCase());
    expect(auth.ownerAddress?.toLowerCase()).toBe(OWNER);
    expect(auth.signature).toBe(`sig:VaultKeepR Fragmented Setup:${AA.toLowerCase()}`);
  });
});
