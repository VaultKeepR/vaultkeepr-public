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

    setupFiles: ["tests/setup.ts"]
  }
});