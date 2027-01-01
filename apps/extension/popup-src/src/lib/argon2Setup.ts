import { createJsArgon2Provider, hasArgon2Provider, setArgon2Provider } from "@vaultkeepr/core";

/**
 * The popup has no native Argon2: it registers the repo's Argon2id explicitly.
 * Core refuses to derive without a provider, so no runtime falls back silently.
 */
if (!hasArgon2Provider()) {
  setArgon2Provider(createJsArgon2Provider());
}
