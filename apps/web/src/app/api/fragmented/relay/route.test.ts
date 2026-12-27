vi.mock("@/app/api/premium/checkPremium", () => ({
  getWalletTier: () => "premium",
  isWalletPremium: () => true,
  isAnyWalletPremium: () => true,
}));
import { describe, it, expect, vi, beforeEach } from "vitest";

const simulateContractMock = vi.fn();
const writeContractMock = vi.fn();

vi.mock("next/server", () => ({
  NextRequest: class {},
  NextResponse: {
    json: (body: unknown, init?: { status?: number }) => ({ body, status: init?.status ?? 200 })
  }
}));
vi.mock("viem", () => ({
  createWalletClient: () => ({ writeContract: writeContractMock }),
  createPublicClient: () => ({ simulateContract: simulateContractMock }),
  http: () => ({})
}));
vi.mock("viem/accounts", () => ({
  privateKeyToAccount: () => ({ address: `0x${"11".repeat(20)}` })
}));
vi.mock("viem/chains", () => ({ base: { id: 8453 }, baseSepolia: { id: 84532 } }));
vi.mock("@/lib/rateLimit", () => ({
  checkRateLimit: () => ({ allowed: true }),
  getClientIp: () => "127.0.0.1",
  rateLimitResponse: () => ({ status: 429 })
}));
vi.mock("@/lib/cors", () => ({
  getCorsHeaders: () => ({}),
  normalizeAndValidateAddress: (address: string) => address
}));

import { POST } from "./route";
import { FRAGMENT_RELAY_ABI } from "@/lib/fragmentContractAbi";

const lookupIdHash = `0x${"ab".repeat(32)}`;
const owner = `0x${"11".repeat(20)}`;
const signature = `0x${"22".repeat(65)}`;

function request(body: Record<string, unknown>) {
  return { headers: new Headers(), json: async () => body } as never;
}

function validBody(extra: Record<string, unknown> = {}) {
  return { lookupIdHash, encryptedPayload: "0xdeadbeef", owner, signature, chainId: 8453, ...extra };
}

// Real viem error objects (not hand-made mocks): built through viem's own error
// classes so the route must handle the shape viem actually produces. With the
// error item in the ABI viem decodes error.cause.data.errorName; without it only
// the raw selector 0x756688fe is visible.
async function realRevertError(withAbiErrorItem: boolean) {
  const viem = await vi.importActual<typeof import("viem")>("viem");
  const { FRAGMENT_RELAY_ABI } = await import("@/lib/fragmentContractAbi");
  const abi = withAbiErrorItem ? FRAGMENT_RELAY_ABI : FRAGMENT_RELAY_ABI.filter((item) => item.type !== "error");
  const reverted = new viem.ContractFunctionRevertedError({ abi, functionName: "storeFragmentMeta", data: "0x756688fe" });
  return new viem.ContractFunctionExecutionError(reverted, { abi, args: [], functionName: "storeFragmentMeta" });
}

// Real viem revert with a decoded reason string (Error(string)), the shape a
// Pausable pause produces on chain. viem decodes it natively to
// cause.data.errorName = "Error": it must NOT be mapped to 409.
async function realReasonRevertError(reason: string) {
  const viem = await vi.importActual<typeof import("viem")>("viem");
  const { FRAGMENT_RELAY_ABI } = await import("@/lib/fragmentContractAbi");
  const data = viem.encodeErrorResult({
    abi: [{ type: "error", name: "Error", inputs: [{ name: "message", type: "string" }] }],
    errorName: "Error",
    args: [reason]
  });
  const reverted = new viem.ContractFunctionRevertedError({ abi: FRAGMENT_RELAY_ABI, functionName: "storeFragmentMeta", data });
  return new viem.ContractFunctionExecutionError(reverted, { abi: FRAGMENT_RELAY_ABI, args: [], functionName: "storeFragmentMeta" });
}

// Real viem revert decoding to a custom error with a different name.
async function realOtherCustomErrorRevert() {
  const viem = await vi.importActual<typeof import("viem")>("viem");
  const { FRAGMENT_RELAY_ABI } = await import("@/lib/fragmentContractAbi");
  const abi = [...FRAGMENT_RELAY_ABI, { type: "error", name: "Unauthorized", inputs: [] } as const];
  const selector = viem.keccak256(viem.toHex("Unauthorized()")).slice(0, 10);
  const reverted = new viem.ContractFunctionRevertedError({ abi, functionName: "storeFragmentMeta", data: selector as `0x${string}` });
  return new viem.ContractFunctionExecutionError(reverted, { abi, args: [], functionName: "storeFragmentMeta" });
}

const DEPLOYED_ADDRESS = "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E";
const ADDRESS_ENV_VARS = [
  "NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS",
  "NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_BASE",
  "NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_SEPOLIA",
  "NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_LEGACY"
] as const;

function lastSimulatedCall(): { address: string; abi: unknown; functionName: string; args: unknown[] } {
  const calls = simulateContractMock.mock.calls;
  expect(calls.length).toBeGreaterThan(0);
  return calls[calls.length - 1][0] as { address: string; abi: unknown; functionName: string; args: unknown[] };
}

function lastSimulatedAddress(): string {
  return lastSimulatedCall().address;
}

describe("fragment relay route nonce handling", () => {
  beforeEach(() => {
    simulateContractMock.mockReset();
    writeContractMock.mockReset();
    process.env.RELAYER_PRIVATE_KEY = `0x${"12".repeat(32)}`;
    for (const name of ADDRESS_ENV_VARS) delete process.env[name];
    simulateContractMock.mockResolvedValue({ request: {} });
    writeContractMock.mockResolvedValue("0xabc");
  });

  it("rejects old relay clients without nonce with 400 before relayer or chain interaction", async () => {
    const res = await POST(request(validBody()));
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Missing required parameters" });
    expect(simulateContractMock).not.toHaveBeenCalled();
    expect(writeContractMock).not.toHaveBeenCalled();
  });

  it("rejects a no-nonce Base Sepolia request with the same 400 guard", async () => {
    const res = await POST(request(validBody({ chainId: 84532 })));
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Missing required parameters" });
    expect(simulateContractMock).not.toHaveBeenCalled();
    expect(writeContractMock).not.toHaveBeenCalled();
  });

  it("rejects non-string nonces with 400", async () => {
    for (const bad of [7, true, false, null, [], ["5"], {}, 1.5]) {
      const res = await POST(request(validBody({ nonce: bad })));
      expect(res.status).toBe(400);
    }
    expect(simulateContractMock).not.toHaveBeenCalled();
  });

  it("rejects malformed nonce strings with 400", async () => {
    for (const bad of ["", " ", " 5 ", "5 ", "0x10", "1.5", "1e3", "-1", "+5", "007", "5.0", "abc"]) {
      const res = await POST(request(validBody({ nonce: bad })));
      expect(res.status).toBe(400);
    }
    expect(simulateContractMock).not.toHaveBeenCalled();
  });

  it("rejects uint256 overflow with 400", async () => {
    const twoPow256 = (BigInt(2) ** BigInt(256)).toString();
    const huge = "1" + "0".repeat(400);
    for (const bad of [twoPow256, huge]) {
      const res = await POST(request(validBody({ nonce: bad })));
      expect(res.status).toBe(400);
    }
    expect(simulateContractMock).not.toHaveBeenCalled();
  });

  it("rejects an invalid nonce with 400 before the relay-disabled check", async () => {
    delete process.env.RELAYER_PRIVATE_KEY;
    const res = await POST(request(validBody({ nonce: "not-a-number" })));
    expect(res.status).toBe(400);
  });

  it("forwards the parsed nonce to the active v2 contract with the 5-arg ABI", async () => {
    const res = await POST(request(validBody({ nonce: "3" })));
    expect(res.status).toBe(200);
    const call = lastSimulatedCall();
    expect(call.address).toBe(DEPLOYED_ADDRESS);
    expect(call.abi).toBe(FRAGMENT_RELAY_ABI);
    expect(call.functionName).toBe("storeFragmentMeta");
    expect(call.args).toEqual([lookupIdHash, "0xdeadbeef", owner, BigInt(3), signature]);
  });

  it("accepts the uint256 maximum nonce", async () => {
    const max = ((BigInt(1) << BigInt(256)) - BigInt(1)).toString();
    const res = await POST(request(validBody({ nonce: max })));
    expect(res.status).toBe(200);
    expect(simulateContractMock).toHaveBeenCalledWith(
      expect.objectContaining({
        args: [lookupIdHash, "0xdeadbeef", owner, BigInt(max), signature]
      })
    );
  });

  it("accepts an unprefixed lookupIdHash (app convention) and forwards it prefixed", async () => {
    const unprefixed = "ab".repeat(32);
    const res = await POST(request(validBody({ lookupIdHash: unprefixed, nonce: "3" })));
    expect(res.status).toBe(200);
    expect(simulateContractMock).toHaveBeenCalledWith(
      expect.objectContaining({
        functionName: "storeFragmentMeta",
        args: [`0x${unprefixed}`, "0xdeadbeef", owner, BigInt(3), signature]
      })
    );
  });

  it("maps a contract InvalidNonce revert to 409 without leaking error details (real viem error, ABI-decoded)", async () => {
    simulateContractMock.mockRejectedValue(await realRevertError(true));
    const res = await POST(request(validBody({ nonce: "0" })));
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Stale fragment nonce" });
    expect(JSON.stringify(res.body)).not.toContain("InvalidNonce");
    expect(JSON.stringify(res.body)).not.toContain("0x756688fe");
  });

  it("maps an InvalidNonce revert to 409 via the raw selector when the ABI cannot decode it (real viem error)", async () => {
    simulateContractMock.mockRejectedValue(await realRevertError(false));
    const res = await POST(request(validBody({ nonce: "0" })));
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Stale fragment nonce" });
  });

  it("keeps the generic 500 handling for unrelated failures", async () => {
    simulateContractMock.mockRejectedValue(new Error("rpc down"));
    const res = await POST(request(validBody({ nonce: "0" })));
    expect(res.status).toBe(500);
  });

  // False-positive protection (N05/N05b): real reverts that are NOT
  // InvalidNonce must keep the generic 500, never the 409 nonce mapping.
  it("returns generic 500 for a decoded Error(string) reason revert (Pausable pause shape)", async () => {
    simulateContractMock.mockRejectedValue(await realReasonRevertError("Pausable: paused"));
    const res = await POST(request(validBody({ nonce: "0" })));
    expect(res.status).toBe(500);
    expect(res.body).not.toEqual({ error: "Stale fragment nonce" });
  });

  it("returns generic 500 when the revert reason text mentions InvalidNonce", async () => {
    simulateContractMock.mockRejectedValue(await realReasonRevertError("InvalidNonce"));
    const res = await POST(request(validBody({ nonce: "0" })));
    expect(res.status).toBe(500);
    expect(res.body).not.toEqual({ error: "Stale fragment nonce" });
  });

  it("returns generic 500 for a decoded custom error with another name", async () => {
    simulateContractMock.mockRejectedValue(await realOtherCustomErrorRevert());
    const res = await POST(request(validBody({ nonce: "0" })));
    expect(res.status).toBe(500);
    expect(res.body).not.toEqual({ error: "Stale fragment nonce" });
  });

  it("returns generic 500 for another raw selector the ABI cannot decode", async () => {
    const viem = await vi.importActual<typeof import("viem")>("viem");
    const { FRAGMENT_RELAY_ABI } = await import("@/lib/fragmentContractAbi");
    const selector = viem.keccak256(viem.toHex("InvalidSignature()")).slice(0, 10);
    const reverted = new viem.ContractFunctionRevertedError({ abi: FRAGMENT_RELAY_ABI, functionName: "storeFragmentMeta", data: selector as `0x${string}` });
    simulateContractMock.mockRejectedValue(new viem.ContractFunctionExecutionError(reverted, { abi: FRAGMENT_RELAY_ABI, args: [], functionName: "storeFragmentMeta" }));
    const res = await POST(request(validBody({ nonce: "0" })));
    expect(res.status).toBe(500);
    expect(res.body).not.toEqual({ error: "Stale fragment nonce" });
  });

  // Relay configuration pinning (T12c/T13e/T13f): default address and env
  // priority generic > _BASE > default, with empty-string fall-through.
  it("pins the relay default contract address to the v2 deployment", async () => {
    const res = await POST(request(validBody({ nonce: "0" })));
    expect(res.status).toBe(200);
    expect(lastSimulatedAddress()).toBe(DEPLOYED_ADDRESS);
    expect(lastSimulatedCall().abi).toBe(FRAGMENT_RELAY_ABI);
  });

  it("ignores a legacy env var and always targets v2 for nonce requests", async () => {
    process.env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_LEGACY = `0x${"34".repeat(20)}`;
    const res = await POST(request(validBody({ nonce: "0" })));
    expect(res.status).toBe(200);
    expect(lastSimulatedAddress()).toBe(DEPLOYED_ADDRESS);
    expect(lastSimulatedCall().args).toEqual([lookupIdHash, "0xdeadbeef", owner, BigInt(0), signature]);
  });

  it("prefers the generic env over the _BASE env over the default", async () => {
    const generic = `0x${"31".repeat(20)}`;
    const baseEnv = `0x${"32".repeat(20)}`;
    process.env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS = generic;
    process.env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_BASE = baseEnv;
    await POST(request(validBody({ nonce: "0" })));
    expect(lastSimulatedAddress()).toBe(generic);

    delete process.env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS;
    await POST(request(validBody({ nonce: "0" })));
    expect(lastSimulatedAddress()).toBe(baseEnv);

    delete process.env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_BASE;
    await POST(request(validBody({ nonce: "0" })));
    expect(lastSimulatedAddress()).toBe(DEPLOYED_ADDRESS);
  });

  it("treats empty-string env vars as unset and falls through (fail-closed)", async () => {
    const baseEnv = `0x${"32".repeat(20)}`;
    process.env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS = "";
    process.env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_BASE = baseEnv;
    await POST(request(validBody({ nonce: "0" })));
    expect(lastSimulatedAddress()).toBe(baseEnv);

    process.env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_BASE = "";
    await POST(request(validBody({ nonce: "0" })));
    expect(lastSimulatedAddress()).toBe(DEPLOYED_ADDRESS);
  });

  // F5 strict matching: the selector is parsed from valid revert data only
  // (data/raw/signature properties), never from message text.
  async function rawDataRevertError(data: string) {
    const viem = await vi.importActual<typeof import("viem")>("viem");
    const { FRAGMENT_RELAY_ABI } = await import("@/lib/fragmentContractAbi");
    const abi = FRAGMENT_RELAY_ABI.filter((item) => item.type !== "error");
    const reverted = new viem.ContractFunctionRevertedError({ abi, functionName: "storeFragmentMeta", data: data as `0x${string}` });
    return new viem.ContractFunctionExecutionError(reverted, { abi, args: [], functionName: "storeFragmentMeta" });
  }

  it("maps genuine InvalidNonce revert data with trailing ABI argument bytes to 409 (real viem error)", async () => {
    simulateContractMock.mockRejectedValue(await rawDataRevertError(`0x756688fe${"00".repeat(32)}`));
    const res = await POST(request(validBody({ nonce: "0" })));
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Stale fragment nonce" });
  });

  it("maps an uppercase-hex InvalidNonce selector to 409 (deliberate case normalization)", async () => {
    simulateContractMock.mockRejectedValue(await rawDataRevertError("0x756688FE"));
    const res = await POST(request(validBody({ nonce: "0" })));
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Stale fragment nonce" });
  });

  it("returns generic 500 for Error('x 0x756688fe'): selector text inside a reason is not a nonce replay (F5)", async () => {
    simulateContractMock.mockRejectedValue(await realReasonRevertError("x 0x756688fe"));
    const res = await POST(request(validBody({ nonce: "0" })));
    expect(res.status).toBe(500);
    expect(res.body).not.toEqual({ error: "Stale fragment nonce" });
  });

  it("returns generic 500 for an off-by-one selector, a selector not at the start, and an empty revert", async () => {
    for (const data of ["0x756688ff", "0xdeadbeef756688fe", "0x"]) {
      simulateContractMock.mockRejectedValue(await rawDataRevertError(data));
      const res = await POST(request(validBody({ nonce: "0" })));
      expect(res.status).toBe(500);
      expect(res.body).not.toEqual({ error: "Stale fragment nonce" });
    }
  });
});
