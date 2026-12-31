import { createJsArgon2Provider, hasArgon2Provider, setArgon2Provider } from "@vaultkeepr/core";

/**
 * The web tab has no native Argon2, so it registers the repo's own Argon2id
 * explicitly. Core refuses to derive without a provider, which keeps the
 * fallback a deliberate choice of this runtime instead of a silent one.
 */
if (!hasArgon2Provider()) {
  setArgon2Provider(createJsArgon2Provider());
}
