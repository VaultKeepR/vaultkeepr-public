import { createJsArgon2Provider, hasArgon2Provider, setArgon2Provider } from "@vaultkeepr/core";

/**
 * The CLI runs on a desktop Node process where the pure-JS Argon2id is an
 * explicit choice, not a hidden fallback: core refuses to derive otherwise.
 */
if (!hasArgon2Provider()) {
  setArgon2Provider(createJsArgon2Provider());
}
