// Owner proofs for the server: a signature made now, with the account key, over a message that names the
// account, the action and the time. The server (apps/web/src/lib/proofMessage.ts) parses this format and
// accepts it for five minutes. Nothing signed here is stored or reused.
export const PROOF_PREFIX = "VaultKeepR";

export function formatProofMessage(address, action, timestampMs) {
  return `${PROOF_PREFIX}:${address}:${action}:${timestampMs}`;
}

/** Signs one request's proof with the key (hw is the account wallet). Call it right before the request. */
export async function signOwnerProof(hw, action, nowMs = Date.now()) {
  const message = formatProofMessage(hw.address, action, nowMs);
  const signature = await hw.signMessage({ message });
  return { signature, message };
}
