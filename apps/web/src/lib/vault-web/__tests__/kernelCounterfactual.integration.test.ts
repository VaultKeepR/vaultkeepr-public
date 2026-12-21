import { describe, expect, it } from "vitest";
import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";
import { computeSmartAccountAddress } from "../../../../../../packages/smart-account/src/kernel";
import { addressOnlyAccount } from "../syncIdentity";

const PUBLIC_BASE_RPC = "https://mainnet.base.org";
const OWNER_KEY =
  "0x3d2f4e8b9c1a7f65d0e4b2a9f8c7d6e5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9" as const;

async function isBaseRpcReachable(): Promise<boolean> {
  try {
    const probe = createPublicClient({
      chain: base,
      transport: http(PUBLIC_BASE_RPC, { timeout: 10_000, retryCount: 0 })
    });
    return (await probe.getChainId()) === base.id;
  } catch {
    return false;
  }
}

describe("computeSmartAccountAddress — real kernel counterfactual (network-dependent integration)", () => {
  it("derives the same deterministic counterfactual for a real local account and the address-only stub", async (ctx) => {
    if (!(await isBaseRpcReachable())) {
      ctx.skip();
      return;
    }
    const localAccount = privateKeyToAccount(OWNER_KEY);
    const first = await computeSmartAccountAddress(localAccount);
    const second = await computeSmartAccountAddress(localAccount);
    expect(first).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(second).toBe(first);
    const fromStub = await computeSmartAccountAddress(
      addressOnlyAccount(localAccount.address)
    );
    expect(fromStub).toBe(first);
  });
});