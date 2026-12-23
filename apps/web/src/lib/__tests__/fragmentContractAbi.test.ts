import { describe, it, expect } from "vitest";
import { encodeFunctionData, decodeFunctionData, toFunctionSelector, bytesToHex, getAddress } from "viem";
import { FRAGMENT_RELAY_ABI } from "../fragmentContractAbi";

// Real viem encoding against the relay's ABI copy (no mocks): a mutant that
// drops the nonce input or renames the function changes the selector and
// fails here. packages/recovery pins its own copy the same way.
const lookupIdHash = bytesToHex(new Uint8Array(32).fill(0xab));
const owner = getAddress(bytesToHex(new Uint8Array(20).fill(0x11)));
const signature = bytesToHex(new Uint8Array(65).fill(0x22));

describe("FRAGMENT_RELAY_ABI shape (real viem encoding)", () => {
  it("storeFragmentMeta encodes with the canonical 5-arg selector including nonce", () => {
    const data = encodeFunctionData({
      abi: FRAGMENT_RELAY_ABI,
      functionName: "storeFragmentMeta",
      args: [lookupIdHash, "0xdeadbeef", owner, BigInt(0), signature]
    });
    expect(data.slice(0, 10)).toBe(toFunctionSelector("storeFragmentMeta(bytes32,bytes,address,uint256,bytes)"));
  });

  it("round-trips the encoded args through decodeFunctionData", () => {
    const data = encodeFunctionData({
      abi: FRAGMENT_RELAY_ABI,
      functionName: "storeFragmentMeta",
      args: [lookupIdHash, "0xdeadbeef", owner, BigInt(7), signature]
    });
    const decoded = decodeFunctionData({ abi: FRAGMENT_RELAY_ABI, data });
    expect(decoded.functionName).toBe("storeFragmentMeta");
    expect(decoded.args).toEqual([lookupIdHash, "0xdeadbeef", owner, BigInt(7), signature]);
  });
});
