import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";

const readContract = vi.hoisted(() => vi.fn());
vi.mock("viem", async (importOriginal) => {
  const actual = await importOriginal<typeof import("viem")>();
  return {
    ...actual,
    createPublicClient: () => ({ readContract }),
  };
});

import { GET } from "./route";

const CONTRACT = "0x3333333333333333333333333333333333333333";
const OWNER = "0x1111111111111111111111111111111111111111";
const CANDIDATE = "0x2222222222222222222222222222222222222222";
const CID = "sha256-" + "a".repeat(64);

function request() {
  return GET(
    new NextRequest(
      `http://localhost/api/legacy/claim-info?owner=${OWNER}&address=${CANDIDATE}`,
    ),
  );
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS = CONTRACT;
  readContract.mockReset();
});

afterEach(() => {
  delete process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS;
});

describe("legacy claim-info", () => {
  it("uses the contract's isClaimable state instead of a local clock when the legacy is already claimed", async () => {
    const now = BigInt(Math.floor(Date.now() / 1000));
    readContract.mockImplementation(async ({ functionName }: { functionName: string }) => {
      if (functionName === "getLegacy") {
        const day = BigInt(86400);
        return [
          CID,
          BigInt(30) * day,
          BigInt(7) * day,
          now - BigInt(40) * day,
          now - BigInt(40) * day,
          true,
          true,
          CANDIDATE,
          BigInt(1),
        ];
      }
      if (functionName === "isBeneficiary") return true;
      if (functionName === "isClaimable") return false;
      throw new Error(`unexpected ${functionName}`);
    });
    const res = await request();
    expect(res.status).toBe(200);
    const data = (await res.json()) as { claimed: boolean; isClaimable: boolean };
    expect(data.claimed).toBe(true);
    expect(data.isClaimable).toBe(false);
  });

  it("does not expose an internal RPC error message to the caller", async () => {
    readContract.mockRejectedValue(new Error("https://rpc.internal.example/secret-key"));
    const res = await request();
    expect(res.status).toBe(502);
    const data = (await res.json()) as { error?: string };
    expect(data.error).toBe("lecture impossible");
    expect(JSON.stringify(data)).not.toContain("rpc.internal.example");
  });
});
