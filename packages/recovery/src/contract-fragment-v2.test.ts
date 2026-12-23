import { beforeEach, describe, expect, it, vi } from "vitest";

const readContractMock = vi.fn();

vi.mock("viem", async (importOriginal) => {
  const actual = await importOriginal<typeof import("viem")>();
  return {
    ...actual,
    createPublicClient: () => ({ readContract: readContractMock }),
    http: () => ({})
  };
});

import { createEmptyVault, createEntry } from "@vaultkeepr/core";
import { getFragmentFromChain, getStoreFragmentTxParams } from "./contract-fragment";
import {
  combineFragmentsAndDecrypt,
  createFragmentedVault,
  decryptFragment,
  encryptFragmentsForStorage
} from "./fragmented-vault";

const ACTIVE = "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E";
const config = { contractAddress: ACTIVE };
const lookupHash = `0x${"ab".repeat(32)}`;

function hexPayload(value: string): `0x${string}` {
  return `0x${Buffer.from(value, "utf8").toString("hex")}`;
}

beforeEach(() => {
  readContractMock.mockReset();
});

describe("VaultKeeperFragments v2 client path", () => {
  async function syntheticVault() {
    const vault = {
      ...createEmptyVault(),
      entries: [createEntry({ url: "https://synthetic.example", username: "u", password: "p" })]
    };
    const recoveryId = "0123456789abcdef0123456789abcdef";
    const result = await createFragmentedVault(vault, recoveryId);
    const encrypted = encryptFragmentsForStorage(
      result.fragments,
      recoveryId,
      [result.config.distribution.smartcontract]
    )[0];
    const payloadJson = JSON.stringify(encrypted);
    return { recoveryId, result, payloadJson, payloadHex: hexPayload(payloadJson) };
  }

  it("recovers a synthetic v2 on-chain record through the active contract", async () => {
    const { recoveryId, result, payloadJson, payloadHex } = await syntheticVault();
    readContractMock.mockResolvedValue(payloadHex);

    const stored = await getFragmentFromChain(result.lookupIdHash, config);
    expect(stored).toBe(payloadJson);
    expect(readContractMock).toHaveBeenCalledTimes(1);
    expect(readContractMock.mock.calls[0][0]).toMatchObject({ address: ACTIVE, functionName: "getFragment" });

    const decrypted = decryptFragment(JSON.parse(stored!), recoveryId);
    const recovered = await combineFragmentsAndDecrypt(
      [result.fragments[0], result.fragments[1], decrypted],
      result.encryptedVault,
      3
    );
    expect(recovered.entries[0]?.password).toBe("p");
  });

  it("writes storeFragment transactions to the v2 contract", () => {
    const tx = getStoreFragmentTxParams(lookupHash, "synthetic-payload", config);
    expect(tx.to).toBe(ACTIVE);
    expect(tx.chainId).toBe(8453);
    expect(tx.data.slice(0, 10)).toBe("0xfb99c5f1");
  });

  it("returns null when the v2 contract has no record and queries no other address", async () => {
    readContractMock.mockResolvedValue("0x");
    await expect(getFragmentFromChain(lookupHash, config)).resolves.toBeNull();
    expect(readContractMock).toHaveBeenCalledTimes(1);
    expect(readContractMock.mock.calls[0][0]).toMatchObject({ address: ACTIVE, functionName: "getFragment" });
  });
});
