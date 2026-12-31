/**
 * Registers the extension's Argon2id explicitly.
 *
 * Core refuses to derive the hidden wallet without a provider, so the fallback
 * cannot happen by accident: the background has no native Argon2 and says so
 * here, once, instead of inside the derivation.
 */
import { createJsArgon2Provider, hasArgon2Provider, setArgon2Provider } from "@vaultkeepr/core";

if (!hasArgon2Provider()) {
  setArgon2Provider(createJsArgon2Provider());
}
