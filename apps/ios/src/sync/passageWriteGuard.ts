/**
 * Write guard for the account pointer, used by every sync upload path.
 *
 * Rule (keyPassage.ts): a device with the account key writes normally. A key-less device writes
 * only while the pointer its last passage read saw as "active" (the passage is still possible).
 * A pointer state that is unknown (not read this session, or the read failed) is refused: fail closed.
 */
import { canWritePointer, identityState, type PointerState } from "@vaultkeepr/smart-account";

/** Pointer state from the last passage read this session. null = unknown. */
let cachedPointer: PointerState | null = null;

export function setCachedPointerState(pointer: PointerState | null): void {
  cachedPointer = pointer;
}

export function getCachedPointerState(): PointerState | null {
  return cachedPointer;
}

export function pointerWriteAllowed(input: { hasSecretKey: boolean; pointer: PointerState | null }): boolean {
  // An unknown pointer is not "none": a key-less device without a state read is refused.
  if (!input.hasSecretKey && input.pointer === null) return false;
  return canWritePointer(identityState({ hasSecretKey: input.hasSecretKey, pointer: input.pointer ?? "none" }));
}

/** Thrown before a pointer write is attempted. No user-facing text here: the screens map it. */
export class PointerWriteRefusedError extends Error {
  constructor() {
    super("PointerWriteRefused");
    this.name = "PointerWriteRefusedError";
    Object.setPrototypeOf(this, PointerWriteRefusedError.prototype);
  }
}

export function assertPointerWriteAllowed(hasSecretKey: boolean): void {
  if (!pointerWriteAllowed({ hasSecretKey, pointer: cachedPointer })) throw new PointerWriteRefusedError();
}
