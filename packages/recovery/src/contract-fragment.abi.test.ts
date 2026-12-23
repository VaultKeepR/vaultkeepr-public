import { describe, it, expect } from "vitest";
import { encodeFunctionData, decodeFunctionResult, toFunctionSelector, bytesToHex, getAddress, toHex, encodeAbiParameters } from "viem";
import { FRAGMENT_CONTRACT_ABI } from "./contract-fragment";

// Real viem encoding against the exported ABI (no mocks): a mutant that
// renames a function, drops the nonce input or changes an output type changes
// the selector or the decoded result and fails here.
const lookupIdHash = bytesToHex(new Uint8Array(32).fill(0xab));
const owner = getAddress(bytesToHex(new Uint8Array(20).fill(0x11)));
const signature = bytesToHex(new Uint8Array(65).fill(0x22));

describe("FRAGMENT_CONTRACT_ABI shape (real viem encoding)", () => {
  it("storeFragmentMeta encodes with the canonical 5-arg selector including nonce", () => {
    const data = encodeFunctionData({
      abi: FRAGMENT_CONTRACT_ABI,
      functionName: "storeFragmentMeta",
      args: [lookupIdHash, "0xdeadbeef", owner, BigInt(0), signature]
    });
    expect(data.slice(0, 10)).toBe(toFunctionSelector("storeFragmentMeta(bytes32,bytes,address,uint256,bytes)"));
  });

  it("storeFragment keeps the canonical 2-arg selector (direct path)", () => {
    const data = encodeFunctionData({
      abi: FRAGMENT_CONTRACT_ABI,
      functionName: "storeFragment",
      args: [lookupIdHash, "0xdeadbeef"]
    });
    expect(data.slice(0, 10)).toBe(toFunctionSelector("storeFragment(bytes32,bytes)"));
  });

  it("fragmentNonce encodes with the canonical selector", () => {
    const data = encodeFunctionData({
      abi: FRAGMENT_CONTRACT_ABI,
      functionName: "fragmentNonce",
      args: [lookupIdHash]
    });
    expect(data.slice(0, 10)).toBe(toFunctionSelector("fragmentNonce(bytes32)"));
  });

  it("fragmentNonce decodes its result as a bigint (uint256 output type)", () => {
    const result = decodeFunctionResult({
      abi: FRAGMENT_CONTRACT_ABI,
      functionName: "fragmentNonce",
      data: toHex(BigInt(5), { size: 32 })
    });
    expect(typeof result).toBe("bigint");
    expect(result).toBe(BigInt(5));
  });

  it("getFragmentOwner decodes its result as an address", () => {
    const result = decodeFunctionResult({
      abi: FRAGMENT_CONTRACT_ABI,
      functionName: "getFragmentOwner",
      data: encodeAbiParameters([{ type: "address" }], [owner])
    });
    expect(result).toBe(owner);
  });
});
