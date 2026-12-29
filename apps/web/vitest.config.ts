import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  esbuild: {
    jsx: "automatic"
  },
  test: {
    globals: true,
    include: [
    "src/**/__tests__/**/*.test.ts",
    "src/**/__tests__/**/*.test.tsx",
    "src/**/*.test.ts",
    "src/**/*.test.tsx"],

    environment: "node",
    setupFiles: [],
    testTimeout: 10000,
    // Half the cores keeps the web suite stable when other suites run concurrently.
    maxWorkers: "50%",
    // See apps/ios/vitest.config.ts — the default forks pool triggers a
    // vitest 3.2.7 worker RPC timeout ("Timeout calling onTaskUpdate") that
    // fails the run with exit 1 although every test passes.
    pool: "threads"
  },
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@vaultkeepr/core": path.resolve(__dirname, "../../packages/core/src"),
      "@vaultkeepr/wallet-messages": path.resolve(__dirname, "../../packages/wallet-messages/src"),
      "@vaultkeepr/ipfs": path.resolve(__dirname, "../../packages/ipfs/src"),
      "@vaultkeepr/sync": path.resolve(__dirname, "../../packages/sync/src"),
      "@vaultkeepr/smart-account": path.resolve(__dirname, "../../packages/smart-account/src"),
      "@vaultkeepr/logger": path.resolve(__dirname, "../../packages/logger/src"),
      "@vaultkeepr/premium": path.resolve(__dirname, "../../packages/premium/src/index.ts"),
      // Vitest 4 resolves the subpath prefix through the @vaultkeepr/i18n alias.
      // Keep the real fr dictionary under a distinct module id so tests that
      // vi.mock("@vaultkeepr/i18n/fr") do not collide with index.ts's "./fr" import.
      "@vaultkeepr/i18n/fr": path.resolve(__dirname, "../../packages/i18n/src/fr.ts") + "?i18n-fr",
      "@vaultkeepr/i18n": path.resolve(__dirname, "../../packages/i18n/src/index.ts"),
      "@vaultkeepr/ui": path.resolve(__dirname, "../../packages/ui/src/index.tsx"),
      "@vaultkeepr/site-icons": path.resolve(__dirname, "../../packages/site-icons/src/index.ts")
    }
  }
});