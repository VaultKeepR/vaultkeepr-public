import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  concatHex,
  encodeAbiParameters,
  encodeFunctionData,
  padHex,
  type Address,
} from "viem";
import { LEGACY_ABI } from "@vaultkeepr/legacy";

const state = vi.hoisted(() => ({
  premium: false,
  reads: [] as Array<{ functionName: string; args: readonly unknown[] }>,
  claimable: true,
  beneficiary: true,
}));

vi.mock("@/app/api/premium/checkPremium", () => ({
  isWalletPremium: () => state.premium,
}));

vi.mock("@/lib/legacyClaimSponsorship", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/legacyClaimSponsorship")>();
  return {
    ...actual,
    checkClaimSponsorship: (
      userOp: Parameters<typeof actual.checkClaimSponsorship>[0],
      deps?: Parameters<typeof actual.checkClaimSponsorship>[1]
    ) =>
      actual.checkClaimSponsorship(userOp, {
        ...deps,
        readContract: async (input) => {
          state.reads.push({ functionName: input.functionName, args: input.args });
          if (input.functionName === "isClaimable") return state.claimable;
          if (input.functionName === "isBeneficiary") return state.beneficiary;
          throw new Error(`unexpected read ${input.functionName}`);
        },
      }),
  };
});

import { POST } from "./route";

const LEGACY_CONTRACT = "0x3333333333333333333333333333333333333333" as Address;
const OTHER_CONTRACT = "0x4444444444444444444444444444444444444444" as Address;
const OWNER = "0x5555555555555555555555555555555555555555" as Address;

const EXECUTE_7579_ABI = [
  {
    type: "function",
    name: "execute",
    stateMutability: "payable",
    inputs: [
      { name: "execMode", type: "bytes32" },
      { name: "executionCalldata", type: "bytes" },
    ],
    outputs: [],
  },
] as const;

const MODE_CALL = ("0x00" + "0".repeat(62)) as `0x${string}`;
const MODE_BATCH = ("0x01" + "0".repeat(62)) as `0x${string}`;

function claimInnerData(owner: Address = OWNER): `0x${string}` {
  return encodeFunctionData({ abi: LEGACY_ABI, functionName: "claimLegacy", args: [owner] });
}

function singleCallData(
  target: Address = LEGACY_CONTRACT,
  data: `0x${string}` = claimInnerData(),
  value = BigInt(0)
): `0x${string}` {
  const executionCalldata = concatHex([target, padHex(`0x${value.toString(16)}`, { size: 32 }), data]);
  return encodeFunctionData({
    abi: EXECUTE_7579_ABI,
    functionName: "execute",
    args: [MODE_CALL, executionCalldata],
  });
}

function batchCallData(
  calls: Array<{ target: Address; value: bigint; callData: `0x${string}` }>
): `0x${string}` {
  const executionCalldata = encodeAbiParameters(
    [
      {
        name: "executionBatch",
        type: "tuple[]",
        components: [
          { name: "target", type: "address" },
          { name: "value", type: "uint256" },
          { name: "callData", type: "bytes" },
        ],
      },
    ],
    [calls]
  );
  return encodeFunctionData({
    abi: EXECUTE_7579_ABI,
    functionName: "execute",
    args: [MODE_BATCH, executionCalldata],
  });
}

let ipCounter = 0;
function nextIp(): string {
  ipCounter += 1;
  return `203.0.113.${ipCounter}`;
}

let senderCounter = 0;
function nextSender(): Address {
  senderCounter += 1;
  return (`0x${senderCounter.toString(16).padStart(40, "0")}`) as Address;
}

function rpcRequest(
  method: string,
  userOperation: { sender: Address; callData: `0x${string}` },
  ip = nextIp()
) {
  return new NextRequest("https://vaultkeepr.xyz/api/relay/bundler", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cf-connecting-ip": ip,
      "cf-ray": "test-ray",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: [userOperation, "0x0000000071727De22E5E9d8BAf0edAc6f37da032"],
    }),
  });
}

const upstreamCalls: string[] = [];
const upstreamFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
  const payload = JSON.parse(String(init?.body)) as { method: string };
  upstreamCalls.push(payload.method);
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0xok" }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});

beforeEach(() => {
  state.premium = false;
  state.reads = [];
  state.claimable = true;
  state.beneficiary = true;
  upstreamCalls.length = 0;
  upstreamFetch.mockClear();
  process.env.PIMLICO_API_KEY = "test-pimlico-key";
  process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS = LEGACY_CONTRACT;
  process.env.LEGACY_CONTRACT_ADDRESS = LEGACY_CONTRACT;
  vi.stubGlobal("fetch", upstreamFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.PIMLICO_API_KEY;
  delete process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS;
  delete process.env.LEGACY_CONTRACT_ADDRESS;
});

describe("bundler proxy — paid account sponsorship", () => {
  it("keeps sponsoring an active Premium account without reading the legacy contract", async () => {
    state.premium = true;
    const sender = nextSender();
    const res = await POST(rpcRequest("eth_sendUserOperation", { sender, callData: singleCallData() }));
    expect(res.status).toBe(200);
    expect(state.reads).toEqual([]);
    expect(upstreamCalls).toEqual(["eth_sendUserOperation"]);
  });
});

describe("bundler proxy — claim sponsorship for a non-Premium heir", () => {
  it("sponsors a beneficiary calling claimLegacy(owner) when the legacy is claimable", async () => {
    const sender = nextSender();
    const res = await POST(rpcRequest("eth_sendUserOperation", { sender, callData: singleCallData() }));
    expect(res.status).toBe(200);
    expect(state.reads).toEqual([
      { functionName: "isClaimable", args: [OWNER] },
      { functionName: "isBeneficiary", args: [OWNER, sender] },
    ]);
    expect(upstreamCalls).toEqual(["eth_sendUserOperation"]);
  });

  it("also sponsors a paymaster request whose userOperation carries the claim call", async () => {
    const sender = nextSender();
    const res = await POST(
      rpcRequest("pm_getPaymasterStubData", { sender, callData: singleCallData() })
    );
    expect(res.status).toBe(200);
    expect(upstreamCalls).toEqual(["pm_getPaymasterStubData"]);
  });

  it("refuses a non-beneficiary and a legacy that is not claimable", async () => {
    state.beneficiary = false;
    const sender = nextSender();
    const notBeneficiary = await POST(
      rpcRequest("eth_sendUserOperation", { sender, callData: singleCallData() })
    );
    expect(notBeneficiary.status).toBe(403);
    expect(upstreamCalls).toEqual([]);

    state.beneficiary = true;
    state.claimable = false;
    const sender2 = nextSender();
    const notClaimable = await POST(
      rpcRequest("eth_sendUserOperation", { sender: sender2, callData: singleCallData() })
    );
    expect(notClaimable.status).toBe(403);
    expect(upstreamCalls).toEqual([]);
  });

  it("refuses arbitrary calls, wrong targets, non-zero value and batched calls", async () => {
    const sender = nextSender();
    const wrongSelector = await POST(
      rpcRequest("eth_sendUserOperation", {
        sender,
        callData: singleCallData(LEGACY_CONTRACT, encodeFunctionData({ abi: LEGACY_ABI, functionName: "heartbeat", args: [] })),
      })
    );
    expect(wrongSelector.status).toBe(403);

    const wrongTarget = await POST(
      rpcRequest("eth_sendUserOperation", {
        sender,
        callData: singleCallData(OTHER_CONTRACT, claimInnerData()),
      })
    );
    expect(wrongTarget.status).toBe(403);

    const withValue = await POST(
      rpcRequest("eth_sendUserOperation", {
        sender,
        callData: singleCallData(LEGACY_CONTRACT, claimInnerData(), BigInt(1)),
      })
    );
    expect(withValue.status).toBe(403);

    const batched = await POST(
      rpcRequest("eth_sendUserOperation", {
        sender,
        callData: batchCallData([
          { target: LEGACY_CONTRACT, value: BigInt(0), callData: claimInnerData() },
          { target: OTHER_CONTRACT, value: BigInt(0), callData: "0x" },
        ]),
      })
    );
    expect(batched.status).toBe(403);
    expect(state.reads).toEqual([]);
    expect(upstreamCalls).toEqual([]);
  });

  it("refuses missing callData for a non-Premium account", async () => {
    const sender = nextSender();
    const res = await POST(
      rpcRequest("pm_getPaymasterData", { sender, callData: "0x" })
    );
    expect(res.status).toBe(403);
    expect(upstreamCalls).toEqual([]);
  });

  it("enforces the per-sender claim sponsorship quota", async () => {
    const sender = nextSender();
    const ip = nextIp();
    for (let i = 0; i < 8; i += 1) {
      const res = await POST(
        rpcRequest("pm_getPaymasterStubData", { sender, callData: singleCallData() }, ip)
      );
      expect(res.status).toBe(200);
    }
    const limited = await POST(
      rpcRequest("pm_getPaymasterStubData", { sender, callData: singleCallData() }, ip)
    );
    expect(limited.status).toBe(429);
    const body = (await limited.json()) as { error?: { message?: string } };
    expect(body.error?.message).toMatch(/quota/i);
    expect(upstreamCalls).toHaveLength(8);
  });
});
