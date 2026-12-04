import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}


describe("LockLanding structure", () => {
  const src = readFile("./LockLanding.tsx");

  it("renders app name from branding", () => {
    expect(src).toContain("APP_NAME");
  });

  it("renders app slogan from branding", () => {
    expect(src).toContain("APP_SLOGAN");
  });

  it("has Create vault CTA", () => {
    expect(src).toContain("landingCreateBtn");
  });

  it("has Unlock vault CTA", () => {
    expect(src).toContain("landingUnlockBtn");
  });

  it("has Device Sync recovery link", () => {
    expect(src).toContain("landingDeviceSync");
  });

  it("has Fragmented Recovery link", () => {
    expect(src).toContain("FragmentedRecovery");
  });

  it("exposes the 'Load from IPFS' entry", () => {
    expect(src).toContain("sync.loadFromIpfs");
  });

  it("has EN/FR language toggle", () => {
    expect(src).toContain("setLocale(\"en\")");
    expect(src).toContain("setLocale(\"fr\")");
  });

  it("has Settings gear navigation", () => {
    expect(src).toContain("navigate(\"Settings\")");
  });
});


describe("LockUnlock structure", () => {
  const src = readFile("./LockUnlock.tsx");

  it("has password unlock method", () => {
    expect(src).toContain("handleUnlock");
    expect(src).toContain("secureTextEntry");
  });

  it("has biometric unlock method", () => {
    expect(src).toContain("handleBiometricUnlock");
  });

  it("has NFC unlock method", () => {
    expect(src).toContain("handleNfcConnect");
  });

  it("has QR Scanner link", () => {
    expect(src).toContain("scannerBtn");
  });

  it("has BackButton", () => {
    expect(src).toContain("BackButton");
  });

  it("has Settings gear navigation", () => {
    expect(src).toContain("navigate(\"Settings\")");
  });

  it("hosts the full IPFS load flow", () => {
    expect(src).toContain("useLoadFromIpfs");
    expect(src).toContain("showIpfsFlow");
    expect(src).toContain("ipfsPassword");
    expect(src).toContain("handleLoadFromIpfsPress");
    expect(src).toContain("handleShowIpfsFlow");
    expect(src).toContain("handleHideIpfsFlow");
  });

  it("renders IPFS sub-view when showIpfsFlow is true", () => {
    expect(src).toMatch(/if\s*\(\s*showIpfsFlow\s*\)/);
  });

  it("imports the useLoadFromIpfs hook", () => {
    expect(src).toContain("import { useLoadFromIpfs }");
  });

  it("shows the join-by-code card on the main unlock screen", () => {
    const mainScreen = src.slice(src.indexOf("const insets = useSafeAreaInsets()"));
    expect(mainScreen).toContain("keyJoin.joinTitle");
    expect(mainScreen).toContain("keyJoin.joinIntro");
    expect(mainScreen).toContain("collapsible");
  });

  it("ranks the join-by-code card above the master password method", () => {
    const mainScreen = src.slice(src.indexOf("const insets = useSafeAreaInsets()"));
    const joinPos = mainScreen.indexOf("keyJoin.joinTitle");
    const passwordPos = mainScreen.indexOf("common.masterPassword");
    expect(joinPos).toBeGreaterThan(-1);
    expect(passwordPos).toBeGreaterThan(-1);
    expect(joinPos).toBeLessThan(passwordPos);
  });

  it("shares one join form between the main screen and the IPFS flow", () => {
    const formDef = src.indexOf("const joinForm = joinDone");
    expect(formDef).toBeGreaterThan(-1);
    expect(src).toContain("{joinForm}");
    expect((src.match(/\{joinForm\}/g) || []).length).toBe(2);
  });

  it("has bio enrollment modal", () => {
    expect(src).toContain("showBioEnroll");
    expect(src).toContain("bioEnrollPwd");
  });

  it("has passkey/unlock label", () => {
    expect(src).toContain("passkeyUnlock");
  });
});


describe("useLoadFromIpfs hook (background sync)", () => {
  it("hook file still exists for autosave/poller use", () => {
    expect(() => readFile("../../hooks/useLoadFromIpfs.ts")).not.toThrow();
  });

  it("ipfsSync module still exists for background sync", () => {
    expect(() => readFile("../../sync/ipfsSync.ts")).not.toThrow();
  });

  it("IpfsAutosave still uses loadFromIpfs", () => {
    const autosave = readFile("../../sync/IpfsAutosave.tsx");
    expect(autosave).toContain("loadFromIpfs");
  });

  it("CidPoller still uses loadFromIpfs", () => {
    const poller = readFile("../../sync/CidPoller.tsx");
    expect(poller).toContain("loadFromIpfs");
  });
});


const landingSrc = readFile("./LockLanding.tsx");

describe("Lockscreen platform compatibility", () => {
  it("LockLanding has no Platform.OS checks", () => {
    expect(landingSrc).not.toContain("Platform.OS");
  });

  it("LockUnlock limits Platform.OS usage to known benign cases", () => {
    const lockSrc = readFile("./LockUnlock.tsx");
    const usages = lockSrc.match(/Platform\.OS/g) || [];
    expect(usages.length).toBeGreaterThan(0);
    expect(usages.length).toBeLessThanOrEqual(4);
    expect(lockSrc).toContain('behavior={Platform.OS === "ios" ? "padding" : undefined}');
  });
});