import {
  getIdentityOwner,
  readPassageState,
  type IdentityState,
  type PointerState
} from "@vaultkeepr/smart-account";
import { buildPassageEnv } from "./passageEnv";
import { setCachedPointerState } from "./writeGate";

/**
 * After a password unlock on a key-less device: reads the legacy state once (read-only) and
 * caches it for the write gate. A failed read leaves the state unknown, so writes stay refused.
 */
export async function refreshKeylessPassageState(): Promise<IdentityState | null> {
  const owner = getIdentityOwner();
  if (!owner) {
    setCachedPointerState(undefined);
    return null;
  }
  try {
    const state = await readPassageState(buildPassageEnv(owner), false);
    const pointer: PointerState =
      state.kind === "pass_to_key" ? "active" : state.kind === "pair_required" ? "moved" : "none";
    setCachedPointerState(pointer);
    return state;
  } catch {
    setCachedPointerState(undefined);
    return null;
  }
}
