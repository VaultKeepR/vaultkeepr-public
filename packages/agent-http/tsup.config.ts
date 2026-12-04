import { defineConfig } from "tsup";

export default defineConfig({
  entry: { cli: "src/bin.ts", index: "src/index.ts" },
  format: ["esm"],
  target: "node20",
  dts: true,
  clean: true,
  // `@vaultkeepr/core` resolves to its dist build and is inlined.
  // `@vaultkeepr/agent-cli` stays external: it is a runtime sibling resolved
  // from node_modules (inlining it would drag its own deps, e.g. qrcode-terminal,
  // into the wrapper bundle).
  noExternal: ["@vaultkeepr/core"]
});
