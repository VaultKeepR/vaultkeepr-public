/**
 * Passage of a legacy identity (EOA) to its Smart Account (SA).
 *
 * Once a legacy pointer is marked "moved", the server refuses writes to it. A device that still
 * holds the old identity can read, but cannot write. Nothing is deleted.
 * A move is only accepted when the Smart Account already holds a pointer (the copy). It binds the
 * legacy pointer to one target: a second, different target is refused.
 */
export type MovedTo = "sa";

export type LegacyWriteDecision =
  | { ok: true }
  | { ok: false; status: 409; error: string; moved: MovedTo };

export function legacyWriteDecision(moved: MovedTo | undefined): LegacyWriteDecision {
  if (moved) return { ok: false, status: 409, error: "identity moved", moved };
  return { ok: true };
}

export type MoveDecision =
  | { ok: true; alreadyMoved: boolean }
  | { ok: false; status: 404 | 409; error: string };

export function moveDecision(input: {
  hasLegacyPointer: boolean;
  alreadyMoved: boolean;
  movedTo?: string;
  target: string;
  smartAccountHasPointer: boolean;
}): MoveDecision {
  const target = input.target.toLowerCase();
  if (input.alreadyMoved) {
    // Idempotent for the same target. A moved pointer without a recorded target fails closed.
    if (!input.movedTo || input.movedTo.toLowerCase() !== target) {
      return { ok: false, status: 409, error: "identity moved to another smart account" };
    }
    return { ok: true, alreadyMoved: true };
  }
  if (!input.hasLegacyPointer) return { ok: false, status: 404, error: "no legacy pointer" };
  if (!input.smartAccountHasPointer) return { ok: false, status: 409, error: "smart account copy missing" };
  return { ok: true, alreadyMoved: false };
}
