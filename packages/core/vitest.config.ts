import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["./src/testSetup.ts"],
    // Align with packages/core public config and CI (Argon2id fixtures under parallel load).
    testTimeout: 60000,
    // Threads avoid the forks-pool worker RPC timeout seen on CPU-heavy crypto suites.
    pool: "threads",
    // Cap workers under turbo concurrency so crypto suites do not starve each other.
    maxWorkers: "50%",
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "lcov"],
      // Exclude build artifacts: once package exports point at dist/, vitest
      // counts the bundled dist/index.js in the denominator, collapsing the
      // ratio. Coverage belongs to the source the tests execute.
      exclude: ["dist/**"],
    },
  },
});
