#!/usr/bin/env node
const esbuild = require("esbuild");
const path = require("path");

(async () => {
  const rootDir = __dirname;
  const distDir = path.join(rootDir, "dist");

  try {
    await esbuild.build({
      entryPoints: [path.join(rootDir, "content-src/main.ts")],
      bundle: true,
      outfile: path.join(distDir, "content.js"),
      format: "iife",
      target: "es2020",
      platform: "browser",
      define: {
        "process.env.NODE_ENV": JSON.stringify("production")
      }
    });
    console.log("Built content.js successfully");
  } catch (err) {
    console.error("Build failed:", err);
    process.exit(1);
  }
})();