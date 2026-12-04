// Bundle TS source in memory using the already installed build dependency.
// No dist write, no tsx download, and no claim that source replay is a package E2E.
import { build } from "esbuild";
import Module, { createRequire } from "node:module";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sha256 } from "./validation-snapshot.mjs";
const extension = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
let loaded;
export async function loadSourceDetector() {
  if (loaded) return loaded;
  const result = await build({
    stdin: { contents: 'export { detectFormIntent } from "./content-src/login-detect.ts"; export { resetDeepQueryCacheForTest } from "./content-src/dom-query.ts";', resolveDir: extension, loader: "ts", sourcefile: "validation-source-entry.ts" },
    bundle: true, platform: "node", format: "cjs", target: "node22", packages: "external", write: false,
    define: { "process.env.NODE_ENV": '"test"' }
  });
  const code = result.outputFiles[0].text;
  const filename = join(extension, "scripts/validation-source-replay.cjs");
  const compiled = new Module(filename);
  compiled.filename = filename;
  compiled.paths = Module._nodeModulePaths(dirname(filename));
  compiled.require = createRequire(filename);
  compiled._compile(code, filename);
  loaded = { ...compiled.exports, sourceBundleSha256: sha256(code), provenance: "in-memory-current-source-bundle" };
  return loaded;
}
