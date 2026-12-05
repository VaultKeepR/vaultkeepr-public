import { homedir } from "node:os";
import path from "node:path";

// Demo builds stay outside the synchronized repo: build.js refuses a non-empty
// EXTENSION_OUT_DIR, and an in-tree dist would churn the Mutagen sync for nothing.
export const DEMO_DIST = path.resolve(homedir(), ".vk-demo-builds", "extension");
