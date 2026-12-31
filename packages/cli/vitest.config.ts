import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Argon2id derivations (payload seal/open) exceed the 5 s default.
    testTimeout: 120_000,
    // Vitest's default forks pool times out on CPU-heavy crypto suites.
    pool: "threads",
    // Isolate tests from the real OS keychain via an explicit passphrase.
    setupFiles: ["./src/__tests__/setup.ts"]
  }
});