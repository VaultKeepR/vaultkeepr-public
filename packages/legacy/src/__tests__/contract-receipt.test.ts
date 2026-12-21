import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BaseError, type Address } from "viem";
import { UserOperationExecutionError } from "viem/account-abstraction";
import { registerEnvelopeStrictly } from "../arm";
import { revokeLegacyOnChain } from "../contract";

const CONTRACT = ("0x" + "cc".repeat(20)) as Address;
const HASH = ("0x" + "ab".repeat(32)) as `0x${string}`;
const CID = "sha256-" + "e".repeat(64);
const HEIR = ("0x" + "22".repeat(20)) as Address;

function smartAccount(success: boolean, throws = false) {
  return {
    address: CONTRACT,
    client: {
      sendUserOperation: async () => ("0x" + "01".repeat(32)) as `0x${string}`,
      waitForUserOperationReceipt: async () => {
        if (throws) throw new Error("Timed out while waiting for User Operation to be confirmed");
        return { success, receipt: { transactionHash: HASH, blockNumber: BigInt(123) } };
      },
    },
  };
}

describe("user operation receipt success", () => {
  const previous = process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS;
  beforeEach(() => {
    process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS = CONTRACT;
  });
  afterEach(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS;
    else process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS = previous;
  });

  it("treats an included UserOperation whose inner call reverted as a registration failure", async () => {
    const onOutcome = vi.fn();
    await expect(
      registerEnvelopeStrictly(smartAccount(false), CID, [HEIR], 30, 7, { onOutcome }),
    ).rejects.toThrow("legacyErrorActivation");
    expect(onOutcome).toHaveBeenCalledExactlyOnceWith({ kind: "confirmed-revert" });
  });

  it("reports cancellation before sending and never calls the bundler", async () => {
    const onOutcome = vi.fn();
    const account = smartAccount(true);
    const send = vi.spyOn(account.client, "sendUserOperation");
    await expect(registerEnvelopeStrictly(account, CID, [HEIR], 30, 7, {
      beforeSubmit: () => { throw new Error("account changed"); },
      onOutcome,
    })).rejects.toThrow("legacyErrorActivation");
    expect(send).not.toHaveBeenCalled();
    expect(onOutcome).toHaveBeenCalledExactlyOnceWith({ kind: "refused-before-submit" });
  });

  it("reports explicit bundler refusal separately from transport failure", async () => {
    const onOutcome = vi.fn();
    const account = smartAccount(true);
    const reason = new BaseError("Refused", { name: "UserOperationRejectedByPaymasterError" });
    const rejected = new UserOperationExecutionError(reason, {
      sender: CONTRACT,
      callData: "0x",
      signature: "0x",
      nonce: BigInt(0),
      callGasLimit: BigInt(1),
      verificationGasLimit: BigInt(1),
      preVerificationGas: BigInt(1),
      maxFeePerGas: BigInt(1),
      maxPriorityFeePerGas: BigInt(1),
    });
    vi.spyOn(account.client, "sendUserOperation")
      .mockRejectedValueOnce(rejected)
      .mockRejectedValueOnce(new Error("Transport timeout"));
    await expect(registerEnvelopeStrictly(account, CID, [HEIR], 30, 7, { onOutcome }))
      .rejects.toThrow("legacyErrorActivation");
    await expect(registerEnvelopeStrictly(account, CID, [HEIR], 30, 7, { onOutcome }))
      .rejects.toThrow("legacyErrorActivation");
    expect(onOutcome.mock.calls).toEqual([[{ kind: "refused-before-submit" }], [{ kind: "unknown" }]]);
  });

  it("returns no transaction hash when revoke reverted even if the outer transaction succeeded", async () => {
    await expect(revokeLegacyOnChain(smartAccount(false))).resolves.toBeNull();
  });

  it("returns the transaction hash only when the UserOperation succeeded", async () => {
    const onOutcome = vi.fn();
    await expect(
      registerEnvelopeStrictly(smartAccount(true), CID, [HEIR], 30, 7, { onOutcome }),
    ).resolves.toBe(HASH);
    expect(onOutcome).toHaveBeenCalledExactlyOnceWith({ kind: "confirmed", blockNumber: BigInt(123) });
    await expect(revokeLegacyOnChain(smartAccount(true))).resolves.toBe(HASH);
  });

  it("keeps returning no transaction hash when the receipt wait throws", async () => {
    await expect(revokeLegacyOnChain(smartAccount(true, true))).resolves.toBeNull();
  });

  it("keeps the submitted hash for strict registration when only the receipt wait times out", async () => {
    const onOutcome = vi.fn();
    await expect(
      registerEnvelopeStrictly(smartAccount(true, true), CID, [HEIR], 30, 7, { onOutcome }),
    ).resolves.toBe("0x" + "01".repeat(32));
    expect(onOutcome).toHaveBeenCalledExactlyOnceWith({ kind: "unknown" });
  });
});
