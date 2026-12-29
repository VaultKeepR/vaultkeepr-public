import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    setupFiles: ["src/__tests__/setup.tsx"],
    // Use the threads pool instead of the default forks pool. With forks,
    // vitest 3.2.7's worker RPC times out ("Timeout calling onTaskUpdate")
    // on the CPU-heavy Argon2/crypto tests here, which fails the run
    // (exit 1) even though every test passes. Verified: 349 pass, exit 0.
    pool: "threads",
    // Cap workers under turbo concurrency so suites do not starve each other.
    maxWorkers: "50%"
  }
});