import { defineConfig } from "tsup";

export default defineConfig({
  entry: { cli: "src/bin.ts", index: "src/index.ts" },
  format: ["esm"],
  target: "node20",
  dts: true,
  clean: true,
  // Workspace deps are bundled: sync and ipfs resolve to their src/ trees and
  // core to its dist build — a node runtime cannot import TypeScript sources.
  noExternal: ["@vaultkeepr/core", "@vaultkeepr/sync", "@vaultkeepr/ipfs"],
  // Automerge ships a CJS wasm-bindgen loader that locates its .wasm next to
  // itself (`__dirname`): bundling it into ESM breaks that lookup and leaves
  // the binary out of dist. Keep it external, like every other client does.
  external: ["@automerge/automerge"]
});