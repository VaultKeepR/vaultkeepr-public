import { defineConfig } from "tsup";

export default defineConfig({
  entry: { cli: "src/bin.ts", index: "src/index.ts" },
  format: ["esm"],
  target: "node20",
  dts: true,
  clean: true,
  // core is bundled from its dist build (its published entry points), so the
  // CLI carries no workspace dependency at runtime.
  noExternal: ["@vaultkeepr/core"]
});
