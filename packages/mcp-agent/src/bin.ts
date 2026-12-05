#!/usr/bin/env node
import { startServer } from "./index.js";

startServer().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`vaultkeepr-mcp failed to start: ${message}\n`);
  process.exit(1);
});
