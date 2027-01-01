import { defineConfig } from "vitest/config";

// Android mirrors the iOS/extension test setup: source-level unit tests only
// (no native runtime), run in the node environment. CI invokes
// `npm run test --workspace=@vaultkeepr/android`.
export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    setupFiles: ["src/__tests__/setup.ts"],
    // See apps/ios/vitest.config.ts — the default forks pool makes vitest
    // 3.2.7's worker RPC time out ("Timeout calling onTaskUpdate") even when
    // every test passes, failing the run with exit 1.
    pool: "threads",
    // Cap workers so 5 s tests do not starve when other suites run concurrently.
    maxWorkers: "50%"
  }
});
