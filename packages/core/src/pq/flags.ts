/**
 * Write-side flags of the post-quantum migration.
 *
 * Publishing a hybrid payload is only safe when every client that can meet it
 * reads it. The rule of the migration is therefore: readers first, writers
 * later, and the writer stays off until the owner says otherwise.
 *
 * Default: off. Nothing in the product turns it on by itself. Two ways to turn
 * it on, both explicit and both local to one process:
 *
 * - `VK_PQ_HYBRID_WRITE=1` in the environment (CLI, scripts, bench runs);
 * - `setPqHybridWriteEnabled(true)` from a dev screen.
 *
 * Both are transient: a restart goes back to v4. Both are also refused by a
 * release or production build (`isHybridWriteBuildAllowed`): the switch exists
 * to exercise the format on development builds, not to ship it.
 *
 * Reading is the mirror image: a v5 payload is read by default, because reading
 * cannot strand anybody, but a kill switch (`VK_PQ_HYBRID_READ=0`, or
 * `setPqHybridReadEnabled(false)` from a shell) makes the readers refuse v5
 * again. That way a fleet can be pulled back to "v4 only" without publishing a
 * new build: the kill switch ships ahead of the feature.
 */

/** React Native injects it; a release bundle compiles it to `false`. */
declare const __DEV__: boolean | undefined;

let runtimeOverride: boolean | null = null;
let readRuntimeOverride: boolean | null = null;

/**
 * Whether this build may serve as a hybrid writer at all.
 *
 * - React Native (iOS, Android): only `__DEV__`, so a release or TestFlight /
 *   production bundle can never publish v5, whatever the environment says.
 * - Node and web tooling: any `NODE_ENV` other than `production`.
 * - No detectable environment: refused, because the safe answer is no.
 */
export function isHybridWriteBuildAllowed(): boolean {
  const reactNativeDev = typeof __DEV__ === "boolean" ? __DEV__ : null;
  if (reactNativeDev !== null) return reactNativeDev;

  try {
    const env =
    typeof process !== "undefined" && process !== null ? process.env : undefined;
    if (!env) return false;
    return env.NODE_ENV !== "production";
  } catch {
    return false;
  }
}

/** True when this process may publish v5 hybrid payloads. */
export function isPqHybridWriteEnabled(): boolean {
  if (!isHybridWriteBuildAllowed()) return false;
  if (runtimeOverride !== null) return runtimeOverride;

  try {
    const env =
    typeof process !== "undefined" && process !== null ? process.env : undefined;
    return env?.VK_PQ_HYBRID_WRITE === "1";
  } catch {
    return false;
  }
}

/**
 * Dev-only switch. Used by the on-device benchmark and by tests; never called
 * from shipped UI code. Refused in a release or production build instead of
 * being silently ignored, so a mistake there surfaces immediately.
 */
export function setPqHybridWriteEnabled(enabled: boolean | null): void {
  if (enabled === true && !isHybridWriteBuildAllowed()) {
    throw new Error(
      "Hybrid writes cannot be enabled in a release or production build"
    );
  }
  runtimeOverride = enabled;
}

/**
 * Whether this process may open a v5 hybrid payload at all.
 *
 * Default: yes. Reading never strands another client, so the capability ships
 * on; the kill switch exists for the opposite case, when the fleet has to be
 * pulled back to v4 without shipping a new build. It is deliberately not tied
 * to `isHybridWriteBuildAllowed`: a release build must still open a v5 vault a
 * development build wrote, otherwise the owner would lose access to it.
 *
 * `VK_PQ_HYBRID_READ=0` turns it off for one process; `=1` or unset keeps it
 * on. `setPqHybridReadEnabled` lets a shell wire its own persistent switch
 * (a settings screen, a remote config) to the same gate.
 */
export function isPqHybridReadEnabled(): boolean {
  if (readRuntimeOverride !== null) return readRuntimeOverride;

  try {
    const env =
    typeof process !== "undefined" && process !== null ? process.env : undefined;
    if (!env) return true;
    return env.VK_PQ_HYBRID_READ !== "0";
  } catch {
    return true;
  }
}

/**
 * Read-side kill switch. `false` makes every reader refuse a v5 payload with an
 * explicit error instead of opening it; `null` goes back to the default.
 */
export function setPqHybridReadEnabled(enabled: boolean | null): void {
  readRuntimeOverride = enabled;
}

/**
 * Whether every shipped client can actually open a v5 payload. Kept as data so
 * the write gate is checked mechanically instead of by memory.
 *
 * - web: unlock goes through `openVaultPayloadMasterKey`, both constructions.
 * - extension: bundles `@vaultkeepr/core`, same dispatch available.
 * - cli: uses the core API (`vk pq-bench` exercises the hybrid path).
 * - ios / android: Step 2a gave them a real envelope read path
 *   (`pq/mobileUnlock.ts`), unit-tested on both platforms. They stay false
 *   until that path has run on real hardware: ML-KEM-768 has never executed
 *   under Hermes on a device for this code, and the on-device benchmark is the
 *   pending step. Until then the write gate stays closed.
 */
export const PQ_HYBRID_READERS: Readonly<Record<string, boolean>> = {
  web: true,
  extension: true,
  cli: true,
  ios: false,
  android: false
};

export function allPqHybridReadersReady(): boolean {
  return Object.values(PQ_HYBRID_READERS).every(Boolean);
}
