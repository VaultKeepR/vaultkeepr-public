import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

function fnSource(src: string, fnName: string): string {
  const start = src.indexOf(fnName);
  if (start === -1) return "";
  return src.slice(start, start + 2500);
}

describe("LockCreate — Android", () => {
  const src = readFile("./LockCreate.tsx");

  it("runs the biometric probe before vault creation", () => {
    const fn = fnSource(src, "handleBiometricCreate");
    const probePos = fn.indexOf("probeBiometricAuthentication");
    const createPos = fn.indexOf("createVault(");
    expect(probePos).toBeGreaterThan(-1);
    expect(createPos).toBeGreaterThan(-1);
    expect(probePos).toBeLessThan(createPos);
  });

  it("runs the biometric probe before import vault creation", () => {
    const fn = fnSource(src, "handleImportBiometric");
    const probePos = fn.indexOf("probeBiometricAuthentication");
    const createPos = fn.indexOf("createVault(");
    expect(probePos).toBeGreaterThan(-1);
    expect(createPos).toBeGreaterThan(-1);
    expect(probePos).toBeLessThan(createPos);
  });

  it("aborts creation when probe is refused", () => {
    expect(src).toContain("if (!(await probeBiometricAuthentication");
  });
});