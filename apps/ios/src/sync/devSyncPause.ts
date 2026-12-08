/**
 * Dev-only pause of the background vault sync.
 *
 * The devices run IPFS autosave (pull on mount, pull when the app becomes
 * active, push after a debounce, at the configured frequency). That work runs
 * on the JS thread and talks to the network, so while a development
 * measurement runs, it both skews the numbers and competes with the vault
 * writes that the measurement performs.
 *
 * The pause is a development aid:
 * - the setter does nothing when `__DEV__` is not true, so a release build can
 *   never be paused by a stray call;
 * - the reader also answers false outside a development build, so even a
 *   module-level `true` could not reach production;
 * - default is not paused, and nothing in the product calls the setter.
 */

declare const __DEV__: boolean | undefined;

let paused = false;

function inDevBuild(): boolean {
  return typeof __DEV__ === "boolean" && __DEV__;
}

/**
 * Pauses or resumes the background sync. Ignored outside a development build.
 * Returns the state that is actually in force.
 */
export function setDevSyncPaused(value: boolean): boolean {
  if (!inDevBuild()) return false;
  paused = value === true;
  return paused;
}

/** True only while a development build is paused on purpose. */
export function isDevSyncPaused(): boolean {
  return inDevBuild() && paused;
}
