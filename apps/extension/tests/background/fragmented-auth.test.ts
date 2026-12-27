import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { fragmentedRecoveryAaAddress, fragmentedSetupAuth, formatFragmentedSetupMessage } from "../../background-src/fragmented-auth.js";

const OWNER = "0x1234567890abcdef1234567890abcdef12345678";
const AA = "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd";

describe("background fragmented setup auth", () => {
  const hw = {
    address: OWNER,
    signMessage: vi.fn(async ({ message }: { message: string }) => `sig:${message}`)
  };
  const signerFromKey = vi.fn(async () => hw);

  it("signs the fixed setup message with the owner address when there is no smart account", async () => {
    const auth = await fragmentedSetupAuth(
      async () => "secret",
      async () => null,
      signerFromKey
    );
    expect(auth).toEqual({
      ok: true,
      walletAddress: OWNER.toLowerCase(),
      signature: `sig:${formatFragmentedSetupMessage(OWNER)}`
    });
    expect(auth).not.toHaveProperty("ownerAddress");
  });

  it("uses the smart account as walletAddress and keeps the owner address for a smart account", async () => {
    const auth = await fragmentedSetupAuth(
      async () => "secret",
      async () => AA,
      signerFromKey
    );
    expect(auth).toEqual({
      ok: true,
      walletAddress: AA.toLowerCase(),
      ownerAddress: OWNER,
      signature: `sig:VaultKeepR Fragmented Setup:${AA.toLowerCase()}`
    });
  });

  it("refuses when no account key is readable", async () => {
    signerFromKey.mockClear();
    const auth = await fragmentedSetupAuth(async () => null, async () => AA, signerFromKey);
    expect(auth).toEqual({ ok: false, error: "locked" });
    expect(signerFromKey).not.toHaveBeenCalled();
  });

  it("wires the popup message through the background allowlist and handler", () => {
    const messaging = readFileSync(
      resolve(import.meta.dirname, "../../background-src/messaging.js"),
      "utf-8"
    );
    expect(messaging).toContain('"FRAGMENTED_SETUP_AUTH", "FRAGMENTED_RECOVERY_ADDRESS", "OWNER_PROOF"');
    expect(messaging).toContain('message.type === "FRAGMENTED_SETUP_AUTH"');
    expect(messaging).toContain('message.type === "FRAGMENTED_RECOVERY_ADDRESS"');
    expect(messaging).toContain("fragmentedSetupAuth(getStoredSecretKey, getSaAddress, getHiddenWalletFromSecretKey)");
    expect(messaging).toContain("fragmentedRecoveryAaAddress({");
  });
});

describe("background fragmented recovery AA address", () => {
  const hw = {
    address: OWNER,
    signMessage: vi.fn(async ({ message }: { message: string }) => `sig:${message}`)
  };
  const signerFromKey = vi.fn(async () => hw);

  it("prefers the unlocked identity smart account", async () => {
    const getStoredAaAddress = vi.fn(async () => null);
    const getSecretKey = vi.fn(async () => null);
    const result = await fragmentedRecoveryAaAddress({
      getSmartAccountAddress: vi.fn(async () => AA),
      getStoredAaAddress,
      getSecretKey,
      signerFromKey,
      computeSmartAccountAddress: vi.fn(async () => AA)
    });
    expect(result).toEqual({ ok: true, aaAddress: AA });
    expect(getStoredAaAddress).not.toHaveBeenCalled();
    expect(getSecretKey).not.toHaveBeenCalled();
  });

  it("falls back to the persisted account address", async () => {
    const getSecretKey = vi.fn(async () => null);
    const result = await fragmentedRecoveryAaAddress({
      getSmartAccountAddress: vi.fn(async () => null),
      getStoredAaAddress: vi.fn(async () => AA),
      getSecretKey,
      signerFromKey,
      computeSmartAccountAddress: vi.fn(async () => AA)
    });
    expect(result).toEqual({ ok: true, aaAddress: AA });
    expect(getSecretKey).not.toHaveBeenCalled();
  });

  it("derives the AA from the stored secret key when no address is cached", async () => {
    const getSecretKey = vi.fn(async () => "secret");
    const compute = vi.fn(async () => AA);
    const result = await fragmentedRecoveryAaAddress({
      getSmartAccountAddress: vi.fn(async () => null),
      getStoredAaAddress: vi.fn(async () => null),
      getSecretKey,
      signerFromKey,
      computeSmartAccountAddress: compute
    });
    expect(result).toEqual({ ok: true, aaAddress: AA });
    expect(signerFromKey).toHaveBeenCalledWith("secret");
    expect(compute).toHaveBeenCalledWith(hw);
  });

  it("returns no AA on a fresh extension without any key or cached address", async () => {
    const compute = vi.fn(async () => AA);
    const result = await fragmentedRecoveryAaAddress({
      getSmartAccountAddress: vi.fn(async () => null),
      getStoredAaAddress: vi.fn(async () => null),
      getSecretKey: vi.fn(async () => null),
      signerFromKey,
      computeSmartAccountAddress: compute
    });
    expect(result).toEqual({ ok: true, aaAddress: null });
    expect(compute).not.toHaveBeenCalled();
  });

  it("fails closed without throwing", async () => {
    const result = await fragmentedRecoveryAaAddress({
      getSmartAccountAddress: vi.fn(async () => { throw new Error("storage broken"); }),
      getStoredAaAddress: vi.fn(async () => null),
      getSecretKey: vi.fn(async () => null),
      signerFromKey,
      computeSmartAccountAddress: vi.fn(async () => AA)
    });
    expect(result).toEqual({ ok: false, aaAddress: null });
  });
});
