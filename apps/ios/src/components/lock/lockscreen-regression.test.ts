import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

const LOCK_DIR = resolve(import.meta.dirname, ".");

function readLockFile(name: string): string {
  return readFileSync(resolve(LOCK_DIR, name), "utf-8");
}

describe("LockLanding - IPFS load flow contract", () => {
  const src = readLockFile("LockLanding.tsx");

  it("exposes the 'Load from IPFS' entry (flow lives in LockUnlock)", () => {
    expect(src).toContain("sync.loadFromIpfs");
  });

  it("still has Device Sync link", () => {
    expect(src).toContain("landingDeviceSync");
  });

  it("still has Fragmented Recovery link", () => {
    expect(src).toContain("FragmentedRecovery");
  });

  it("still has Settings navigation", () => {
    expect(src).toContain("Settings");
  });
});

describe("LockUnlock - IPFS load flow contract", () => {
  const src = readLockFile("LockUnlock.tsx");

  it("imports useLoadFromIpfs", () => {
    expect(src).toContain("useLoadFromIpfs");
  });

  it("has showIpfsFlow state", () => {
    expect(src).toContain("showIpfsFlow");
  });

  it("has ipfsPassword state", () => {
    expect(src).toContain("ipfsPassword");
  });

  it("has handleLoadFromIpfsPress", () => {
    expect(src).toContain("handleLoadFromIpfsPress");
  });

  it("has handleShowIpfsFlow", () => {
    expect(src).toContain("handleShowIpfsFlow");
  });

  it("has handleHideIpfsFlow", () => {
    expect(src).toContain("handleHideIpfsFlow");
  });

  it("renders IPFS sub-view", () => {
    expect(src).toContain("if (showIpfsFlow)");
  });

  it("has 'Load from IPFS' button in secondary links", () => {
    expect(src).toContain("loadFromIpfs");
  });

  it("still has Scanner link", () => {
    expect(src).toContain("scannerBtn");
  });

  it("still has password unlock method", () => {
    expect(src).toContain("masterPassword");
  });

  it("still has biometric unlock", () => {
    expect(src).toContain("handleBiometricUnlock");
  });

  it("still has NFC unlock", () => {
    expect(src).toContain("handleNfcConnect");
  });

  it("still has Settings navigation", () => {
    expect(src).toContain("Settings");
  });

  it("still has BackButton import", () => {
    expect(src).toContain("BackButton");
  });
});