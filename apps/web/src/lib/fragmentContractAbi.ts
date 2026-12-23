// Canonical ABI copy for the VaultKeeperFragments contract as consumed by the
// fragmented relay route. Pinned by apps/web/src/lib/__tests__/fragmentContractAbi.test.ts
// against the canonical function selectors with real viem encoding (no mocks);
// packages/recovery keeps its own copy pinned the same way, so the copies
// cannot drift silently.
export const FRAGMENT_RELAY_ABI = [
{
  type: "function",
  name: "storeFragmentMeta",
  inputs: [
  { name: "lookupIdHash", type: "bytes32" },
  { name: "encryptedPayload", type: "bytes" },
  { name: "owner", type: "address" },
  { name: "nonce", type: "uint256" },
  { name: "signature", type: "bytes" }],

  outputs: [],
  stateMutability: "nonpayable"
},
{
  type: "error",
  name: "InvalidNonce",
  inputs: []
}] as const;
