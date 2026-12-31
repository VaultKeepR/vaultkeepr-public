import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

const source = readFileSync(path.resolve(process.cwd(), "build.js"), "utf8");
const root = "/mock/repo/apps/extension";
async function preflight(out: string, nonempty = false) {
  const removed: string[] = [];
  const created: string[] = [];
  const popupEnvs: Record<string, string>[] = [];
  let failure: string | null = null;
  const fs = {
    existsSync: (p: string) => p === path.join(root, "dist") || (nonempty && p === out),
    readdirSync: () => nonempty ? ["keep-existing.txt"] : [],
    rmSync: (p: string) => removed.push(p),
    mkdirSync: (p: string) => created.push(p)
  };
  await vm.runInNewContext(source, {
    __dirname: root,
    require: (name: string) => {
      if (name === "fs") return fs;
      if (name === "path") return path;
      if (name === "esbuild") return {};
      if (name === "./scripts/build-guards.js") return { stripRemoteOnnxWasmDefault: (code: string) => code, verifyDist: () => ({}) };
      if (name === "child_process") return { execSync: (_command: string, options: any) => { popupEnvs.push(options.env); throw new Error("fixture stops after preflight"); } };
      throw new Error("unexpected build dependency");
    },
    process: { argv: ["node", "build.js"], env: { EXTENSION_OUT_DIR: out }, exit: () => {} },
    console: { log() {}, warn() {}, error() {} }
  }).catch((error: Error) => { failure = error.message; });
  return { removed, created, popupEnvs, failure };
}

describe("non-destructive extension staging build", () => {
  it("writes popup and extension artifacts to an explicit fresh external directory", async () => {
    const out = "/mock/scratch/chrome";
    const result = await preflight(out);
    expect(result.removed).toEqual([]);
    expect(result.created).toContain(out);
    expect(result.popupEnvs[0].VITE_OUT_DIR).toBe(out);
  });

  it("rejects non-empty external output instead of deleting existing files", async () => {
    const result = await preflight("/mock/scratch/chrome", true);
    expect(result.removed).toEqual([]);
    expect(result.popupEnvs).toEqual([]);
    expect(result.failure).toMatch(/non-empty/i);
  });

  it("rejects custom output inside the synchronized repository", async () => {
    const result = await preflight("/mock/repo/apps/extension/content-src");
    expect(result.removed).toEqual([]);
    expect(result.popupEnvs).toEqual([]);
    expect(result.failure).toMatch(/outside/i);
  });
});
