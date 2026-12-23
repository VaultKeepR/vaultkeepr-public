// Detection of the VaultKeeperFragments InvalidNonce() custom error in real
// viem error objects (viem 2.56).
//
// Strict matching, two accepted signals only:
//  1. the exact, case-sensitive decoded error name "InvalidNonce" carried in
//     a `data` object (viem decodes errors declared in the ABI into
//     error.data = { errorName, args, abiItem }, on the
//     ContractFunctionRevertedError wrapped inside the execution error);
//  2. the exact 4-byte selector 0x756688fe parsed from valid revert data: a
//     0x-prefixed hex string of whole bytes (at least 4 bytes) carried in a
//     `data`, `raw` or `signature` property. viem keeps the full raw revert
//     data in error.raw and the selector in error.signature when the ABI
//     cannot decode the error. The selector is compared at the START of the
//     data; following ABI argument bytes are allowed. Hex letter case is
//     normalized; the decoded error name stays case-sensitive.
//
// Everything else returns false: other decoded error names (Error(string)
// reasons, Panic, other custom errors), other selectors, a selector that is
// not at the start of the data, malformed hex, and any selector text inside
// a reason or shortMessage (messages are never matched: no substring
// matching anywhere, so Error("x 0x756688fe") is NOT a nonce replay).
// Non-object inputs return false. The cause chain is walked iteratively with
// an identity-based visited set, so cyclic chains terminate. Every property
// read is guarded: an unreadable property (throwing getter, Proxy trap,
// revoked Proxy) fails closed to false instead of rethrowing or matching.

// keccak256("InvalidNonce()")[0..4]
export const INVALID_NONCE_SELECTOR = "0x756688fe";

// Valid revert data: 0x-prefixed hex, whole bytes (even length), at least
// 4 bytes. The prefix case is accepted either way and normalized away.
const REVERT_DATA_HEX = /^0[xX](?:[0-9a-fA-F]{2}){4,}$/;

// Normalized 4-byte selector at the start of valid revert data, or null when
// the value is not well-formed revert data.
function revertSelector(value: unknown): string | null {
  if (typeof value !== "string" || !REVERT_DATA_HEX.test(value)) return null;
  return value.slice(0, 10).toLowerCase();
}

export function isInvalidNonceRevert(error: unknown): boolean {
  const seen = new Set<unknown>();
  if (error === null || typeof error !== "object") return false;
  let current: unknown = error;
  while (current !== null && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    try {
      const record = current as Record<string, unknown>;
      // Signal 1: exact decoded error name (case-sensitive).
      const data = record.data;
      if (data !== null && typeof data === "object" && (data as Record<string, unknown>).errorName === "InvalidNonce") {
        return true;
      }
      // Signal 2: exact selector parsed from valid revert data carried in
      // `data`, `raw` or `signature` on this record. Deeper records are
      // reached by the walk itself, so only this record's own properties are
      // read here.
      for (const candidate of [record.data, record.raw, record.signature]) {
        if (revertSelector(candidate) === INVALID_NONCE_SELECTOR) return true;
      }
      current = record.cause;
    } catch {
      // Fail closed: an unreadable property (throwing getter, Proxy trap,
      // revoked Proxy) means "not an InvalidNonce revert".
      return false;
    }
  }
  return false;
}
