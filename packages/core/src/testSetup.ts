import { createJsArgon2Provider, hasArgon2Provider, setArgon2Provider } from "./hiddenWallet";

/**
 * Tests run in Node, where the pure-JS Argon2id is the explicit choice of this
 * runtime. Product code has no such default: it must register a provider.
 */
if (!hasArgon2Provider()) {
  setArgon2Provider(createJsArgon2Provider());
}
