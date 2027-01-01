/**
 * Node tests derive the hidden wallet directly, so they opt into the pure-JS
 * Argon2id here. The app itself registers its WebView implementation instead.
 */
import { createJsArgon2Provider, hasArgon2Provider, setArgon2Provider } from "@vaultkeepr/core";

if (!hasArgon2Provider()) {
  setArgon2Provider(createJsArgon2Provider());
}
