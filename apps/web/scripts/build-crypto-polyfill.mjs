#!/usr/bin/env node




import * as esbuild from "esbuild";
import { copyFileSync, mkdirSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const out = join(__dirname, "..", "public", "crypto-polyfill.js");

const result = await esbuild.build({
  entryPoints: [join(__dirname, "crypto-polyfill-entry.js")],
  bundle: true,
  format: "iife",
  outfile: out,
  platform: "browser",
  target: "es2020",
  banner: {
    js: "(function(){"
  },
  footer: {
    js: "if(typeof window!=='undefined'&&(!window.crypto||!window.crypto.subtle)){try{const w=new __PECULIAR_CRYPTO__.Crypto();Object.defineProperty(window,'crypto',{value:w,configurable:true,writable:true});}catch(e){}}})();"
  },
  define: {
    "process.env.NODE_ENV": '"production"'
  }
});