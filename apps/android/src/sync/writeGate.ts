/**
 * Write gate for the sync upload paths (see packages/smart-account keyPassage.ts).
 *
 * A device with the account key writes normally. A key-less device writes only while the
 * legacy pointer is known not to have moved (state pass_to_key). An unknown state is refused.
 */
import { canWritePointer, identityState, type PointerState } from "@vaultkeepr/smart-account";

const READ_ONLY_MESSAGE = "Lecture seule : clé secrète absente sur cet appareil";

let lastPointer: PointerState | undefined;

/** Records the legacy pointer state read for this account in this session. */
export function setCachedPointerState(state: PointerState | undefined): void {
  lastPointer = state;
}

export function canWriteNow(hasSecretKey: boolean): boolean {
  if (hasSecretKey) return true;
  if (!lastPointer) return false; // unknown state: fail closed
  return canWritePointer(identityState({ hasSecretKey: false, pointer: lastPointer }));
}

export function assertCanWrite(hasSecretKey: boolean): void {
  if (!canWriteNow(hasSecretKey)) throw new Error(READ_ONLY_MESSAGE);
}
