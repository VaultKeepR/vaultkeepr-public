/**
 * Passage state of a key-less device, read at unlock (keyPassage.ts). Read-only: one GET of the
 * legacy pointer, with the password identity's delegation.
 */
import {
  createPassageIO,
  identityState,
  type IdentityState,
  type LegacyPointer,
  type PassageEnv,
  type PointerState } from
"@vaultkeepr/smart-account";
import { setCachedPointerState } from "../sync/passageWriteGuard";

/** Same mapping as readPassageState (passageClient.ts). */
export function pointerFromLegacy(legacy: Pick<LegacyPointer, "cid" | "moved">): PointerState {
  return legacy.moved ? "moved" : legacy.cid ? "active" : "none";
}

/**
 * Reads the legacy pointer, caches it for the write guard and returns the identity state.
 * The cache is unknown until the read succeeds: a failed read throws and leaves it unknown.
 */
export async function refreshKeylessPassageState(env: PassageEnv): Promise<IdentityState> {
  setCachedPointerState(null);
  const legacy = await createPassageIO(env).readLegacyPointer();
  const pointer = pointerFromLegacy(legacy);
  setCachedPointerState(pointer);
  return identityState({ hasSecretKey: false, pointer });
}
