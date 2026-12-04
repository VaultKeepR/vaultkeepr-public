import { rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_DIST } from "./demo-dirs.mjs";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// build.js refuses a non-empty EXTENSION_OUT_DIR; wipe the previous demo dist.
rmSync(DEMO_DIST, { recursive: true, force: true });
console.log(`[demo-build] VK_DEMO_BUILD extension -> ${DEMO_DIST}`);
const res = spawnSync("node", ["build.js"], {
  cwd: appDir,
  stdio: "inherit",
  // NODE_ENV=development keeps the popup's demo branch alive: vite folds
  // process.env.NODE_ENV to the build mode, and "production" lets the minifier
  // drop DEMO_ENTRIES and IS_DEMO_URL from the bundle.
  env: { ...process.env, VK_DEMO_BUILD: "1", EXTENSION_OUT_DIR: DEMO_DIST, NODE_ENV: "development" }
});
process.exit(res.status ?? 1);
