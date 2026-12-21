
export const AUTOSAVE_DELEGATION_HUMAN_LINE =
"Authorize delegation to synchronize between your devices";

export function formatAutosaveDelegationMessage(sessionId, expiryTimestamp) {
  return `${AUTOSAVE_DELEGATION_HUMAN_LINE}\n${sessionId}\n${expiryTimestamp}`;
}