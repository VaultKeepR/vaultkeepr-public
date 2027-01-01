import {
  createPublicClient,
  decodeAbiParameters,
  decodeFunctionData,
  getAddress,
  http,
  isAddress,
  size,
  slice,
  type Address,
} from "viem";
import { base } from "viem/chains";
import { LEGACY_ABI } from "@vaultkeepr/legacy";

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

const KERNEL_V2_EXECUTE_ABI = [
  {
    type: "function",
    name: "execute",
    stateMutability: "payable",
    inputs: [
      { name: "to", type: "address" },
      { name: "value", type: "uint256" },
      { name: "data", type: "bytes" },
      { name: "operation", type: "uint8" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "executeBatch",
    stateMutability: "payable",
    inputs: [
      {
        name: "calls",
        type: "tuple[]",
        components: [
          { name: "to", type: "address" },
          { name: "value", type: "uint256" },
          { name: "data", type: "bytes" },
        ],
      },
    ],
    outputs: [],
  },
] as const;

export interface UserOperationCall {
  to: Address;
  value: bigint;
  data: `0x${string}`;
}

export interface ExtractedUserOperation {
  sender: Address;
  callData: `0x${string}`;
}

export function extractUserOperation(params: unknown[] | undefined): ExtractedUserOperation | null {
  if (!Array.isArray(params)) return null;
  const first = params[0] as Record<string, unknown> | null | undefined;
  if (!first || typeof first !== "object") return null;
  const sender = typeof first.sender === "string" ? first.sender.toLowerCase() : "";
  const callData = typeof first.callData === "string" ? first.callData : "";
  if (!/^0x[0-9a-f]{40}$/.test(sender)) return null;
  if (!/^0x[0-9a-fA-F]*$/.test(callData) || callData.length < 10) return null;
  return { sender: sender as Address, callData: callData as `0x${string}` };
}

function decode7579Calls(callData: `0x${string}`): UserOperationCall[] | null {
  let decoded: { functionName?: string; args?: readonly unknown[] };
  try {
    decoded = decodeFunctionData({ abi: EXECUTE_7579_ABI, data: callData }) as {
      functionName?: string;
      args?: readonly unknown[];
    };
  } catch {
    return null;
  }
  if (decoded.functionName !== "execute" || !decoded.args || decoded.args.length < 2) return null;
  const mode = decoded.args[0] as `0x${string}`;
  const executionCalldata = decoded.args[1] as `0x${string}`;
  const modeHex = mode.slice(2);
  const callTypeByte = modeHex.slice(0, 2);
  if (callTypeByte !== "00" && callTypeByte !== "01") return null;
  if (modeHex.slice(2) !== "0".repeat(62)) return null;

  if (callTypeByte === "01") {
    try {
      const [calls] = decodeAbiParameters(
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
        executionCalldata
      ) as unknown as [Array<{ target: Address; value: bigint; callData: `0x${string}` }>];
      return calls.map((call) => ({
        to: getAddress(call.target),
        value: call.value,
        data: call.callData,
      }));
    } catch {
      return null;
    }
  }

  try {
    if (size(executionCalldata) < 52) return null;
    const to = getAddress(slice(executionCalldata, 0, 20));
    const value = BigInt(slice(executionCalldata, 20, 52));
    const data = size(executionCalldata) > 52 ? slice(executionCalldata, 52) : "0x";
    return [{ to, value, data }];
  } catch {
    return null;
  }
}

function decodeKernelV2Calls(callData: `0x${string}`): UserOperationCall[] | null {
  try {
    const decoded = decodeFunctionData({ abi: KERNEL_V2_EXECUTE_ABI, data: callData }) as {
      functionName?: string;
      args?: readonly unknown[];
    };
    if (!decoded.args) return null;
    if (decoded.functionName === "execute") {
      return [
        {
          to: getAddress(decoded.args[0] as Address),
          value: decoded.args[1] as bigint,
          data: (decoded.args[2] as `0x${string}`) ?? "0x",
        },
      ];
    }
    if (decoded.functionName === "executeBatch") {
      const calls = decoded.args[0] as Array<{ to: Address; value: bigint; data: `0x${string}` }>;
      return calls.map((call) => ({
        to: getAddress(call.to),
        value: call.value,
        data: call.data,
      }));
    }
  } catch {}
  return null;
}

export function decodeUserOperationCalls(callData: `0x${string}`): UserOperationCall[] | null {
  return decode7579Calls(callData) ?? decodeKernelV2Calls(callData);
}

export function extractClaimRequest(
  userOp: ExtractedUserOperation,
  legacyContract: Address
): { sender: Address; owner: Address } | null {
  const calls = decodeUserOperationCalls(userOp.callData);
  if (!calls || calls.length !== 1) return null;
  const call = calls[0];
  if (call.to.toLowerCase() !== legacyContract.toLowerCase()) return null;
  if (call.value !== BigInt(0)) return null;
  try {
    const decoded = decodeFunctionData({ abi: LEGACY_ABI, data: call.data }) as {
      functionName?: string;
      args?: readonly unknown[];
    };
    if (decoded.functionName !== "claimLegacy" || !decoded.args || decoded.args.length !== 1) return null;
    const owner = decoded.args[0];
    if (typeof owner !== "string" || !isAddress(owner)) return null;
    return { sender: userOp.sender, owner: getAddress(owner) };
  } catch {
    return null;
  }
}

function legacyContractAddress(): Address | null {
  const candidate = process.env.LEGACY_CONTRACT_ADDRESS || process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS || "";
  return isAddress(candidate) ? (candidate as Address) : null;
}

function rpcUrl(): string | undefined {
  const url = process.env.CRYPTO_RPC_BASE || process.env.NEXT_PUBLIC_CRYPTO_RPC_BASE || "";
  return url || undefined;
}

export interface ClaimSponsorshipCheck {
  allowed: boolean;
  owner?: Address;
  reason?: "invalid-contract" | "invalid-call" | "not-claimable" | "not-beneficiary" | "rpc-error";
}

export async function checkClaimSponsorship(
  userOp: ExtractedUserOperation,
  deps?: {
    readContract?: (input: {
      address: Address;
      abi: typeof LEGACY_ABI;
      functionName: "isClaimable" | "isBeneficiary";
      args: readonly unknown[];
    }) => Promise<unknown>;
    contractAddress?: Address | null;
  }
): Promise<ClaimSponsorshipCheck> {
  const contract = deps?.contractAddress ?? legacyContractAddress();
  if (!contract) return { allowed: false, reason: "invalid-contract" };
  const claim = extractClaimRequest(userOp, contract);
  if (!claim) return { allowed: false, reason: "invalid-call" };

  const read =
    deps?.readContract ??
    ((input) =>
      createPublicClient({ chain: base, transport: http(rpcUrl()) }).readContract(
        input as never
      ) as Promise<unknown>);
  try {
    const claimable = await read({
      address: contract,
      abi: LEGACY_ABI,
      functionName: "isClaimable",
      args: [claim.owner],
    });
    if (!claimable) return { allowed: false, owner: claim.owner, reason: "not-claimable" };
    const beneficiary = await read({
      address: contract,
      abi: LEGACY_ABI,
      functionName: "isBeneficiary",
      args: [claim.owner, claim.sender],
    });
    if (!beneficiary) return { allowed: false, owner: claim.owner, reason: "not-beneficiary" };
    return { allowed: true, owner: claim.owner };
  } catch {
    return { allowed: false, owner: claim.owner, reason: "rpc-error" };
  }
}
