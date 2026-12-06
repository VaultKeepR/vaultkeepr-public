import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  esbuild: {
    jsx: "automatic"
  },
  resolve: {
    alias: {
      "@vaultkeepr/premium": path.resolve(__dirname, "../../packages/premium/src/index.ts")
    }
  },
  test: {
    environment: "jsdom",
    globals: true,
    include: [
    "content-src/**/*.test.{ts,tsx}",
    "popup-src/src/**/*.test.{ts,tsx}",
    "popup-src/src/**/*-e2e.test.ts",
    "background-src/**/*.test.ts",
    "lib/**/*.test.ts",
    "tests/**/*.test.{ts,tsx}"],

    setupFiles: ["tests/setup.ts"],
    // The coverage run instruments every module, which pushes the Argon2id
    // setup hooks past the 10 s default; keep the same ceiling as the tests.
    hookTimeout: 120000,
    coverage: {
      provider: "v8",
      // Only files a test actually loaded are reported: the "untested files"
      // pass of the reporter globs with minimatch, and the workspace override
      // of brace-expansion (^5, ESM) breaks its CJS consumer here. Vitest 4
      // dropped `coverage.all` and made this the default, so there is no option
      // to set: `include` alone keeps the report to loaded files.
      reporter: ["text-summary", "lcov"],
      reportsDirectory: "coverage",
      include: [
        "content-src/**/*.{ts,tsx}",
        "background-src/**/*.ts",
        "popup-src/src/**/*.{ts,tsx}",
        "lib/**/*.ts"
      ],
      exclude: ["**/*.test.{ts,tsx}", "**/*.d.ts", "**/__mocks__/**", "**/types.ts"]
    }
  }
});